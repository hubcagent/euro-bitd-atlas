"""Connexion base de données PostgreSQL/PostGIS avec fallback automatique SQLite."""

from __future__ import annotations

import logging
import os
from pathlib import Path
from typing import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

logger = logging.getLogger("euro_bitd_atlas.database")

BACKEND_DIR = Path(__file__).resolve().parent.parent
SQLITE_PATH = BACKEND_DIR / "euro_bitd_atlas.db"
DEFAULT_SQLITE_URL = f"sqlite:///{SQLITE_PATH.as_posix()}"


class Base(DeclarativeBase):
    """Classe de base ORM SQLAlchemy."""


def _init_engine() -> tuple[Engine, bool]:
    """
    Initialise le moteur SQLAlchemy.
    Si DATABASE_URL pointe vers PostgreSQL/PostGIS et que le serveur répond, utilise PostGIS.
    Sinon bascule automatiquement sur SQLite local pour un démarrage immédiat sans Docker.
    """
    configured_url = os.getenv("DATABASE_URL", "").strip()

    if configured_url.startswith("postgresql"):
        try:
            pg_engine = create_engine(
                configured_url,
                pool_pre_ping=True,
                connect_args={"connect_timeout": 3},
            )
            with pg_engine.connect() as conn:
                conn.execute(text("SELECT 1"))
                # Activation de l'extension PostGIS si disponible
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS postgis"))
                conn.commit()
            logger.info("Connexion PostgreSQL + PostGIS établie avec succès.")
            return pg_engine, True
        except Exception as exc:
            logger.warning(
                "PostgreSQL/PostGIS indisponible (%s). Bascule automatique sur SQLite local (%s).",
                exc,
                SQLITE_PATH,
            )

    sqlite_url = configured_url if configured_url.startswith("sqlite") else DEFAULT_SQLITE_URL
    sqlite_engine = create_engine(
        sqlite_url,
        connect_args={"check_same_thread": False},
    )
    logger.info("Mode fallback SQLite actif : %s", sqlite_url)
    return sqlite_engine, False


engine, IS_POSTGIS = _init_engine()

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)


def get_db() -> Generator[Session, None, None]:
    """Dépendance FastAPI fournissant une session SQLAlchemy."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

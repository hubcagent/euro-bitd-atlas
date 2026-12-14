"""Modèles SQLAlchemy pour les sites BITD, réglementations EUR-Lex et bassins énergétiques."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import Float, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base, IS_POSTGIS

if IS_POSTGIS:
    from geoalchemy2 import Geometry


class Facility(Base):
    """Implantation industrielle de la Base Industrielle et Technologique de Défense (BITD)."""

    __tablename__ = "facilities"

    facility_id: Mapped[str] = mapped_column(
        String(36),
        primary_key=True,
        default=lambda: str(uuid.uuid4()),
    )
    company_parent: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    company_local: Mapped[str] = mapped_column(String(160), nullable=False)
    country_iso2: Mapped[str] = mapped_column(String(2), index=True, nullable=False)
    facility_name: Mapped[str] = mapped_column(String(180), nullable=False)
    address: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    facility_role: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    estimated_headcount: Mapped[int | None] = mapped_column(Integer, nullable=True)
    productions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    source_url: Mapped[str] = mapped_column(String(500), nullable=False)
    confidence_score: Mapped[float] = mapped_column(Float, nullable=False, default=0.9)

    if IS_POSTGIS:
        geom: Mapped[Any] = mapped_column(
            Geometry(geometry_type="POINT", srid=4326),
            nullable=True,
        )


class RegulationIndustry(Base):
    """Filière industrielle énergétique poussée par un texte réglementaire européen (EUR-Lex)."""

    __tablename__ = "regulation_industries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    celex_id: Mapped[str] = mapped_column(String(32), index=True, nullable=False)
    regulation_code: Mapped[str] = mapped_column(String(24), index=True, nullable=False)
    regulation_short_name: Mapped[str] = mapped_column(String(180), nullable=False)
    article_ref: Mapped[str] = mapped_column(String(120), nullable=False)
    pushed_industry: Mapped[str] = mapped_column(String(255), nullable=False)
    regulatory_mechanism: Mapped[str] = mapped_column(Text, nullable=False)
    infrastructure_needs: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    eurlex_url: Mapped[str] = mapped_column(String(500), nullable=False, default="")


class EnergyBasin(Base):
    """Bassin industriel énergétique européen superposable sur la carte et croisable avec la BITD."""

    __tablename__ = "energy_basins"

    basin_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    country_iso2: Mapped[str] = mapped_column(String(2), index=True, nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    radius_km: Mapped[float] = mapped_column(Float, nullable=False, default=50.0)
    regulation_codes: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    industries: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    infrastructure_focus: Mapped[str] = mapped_column(Text, nullable=False, default="")

    if IS_POSTGIS:
        geom: Mapped[Any] = mapped_column(
            Geometry(geometry_type="POINT", srid=4326),
            nullable=True,
        )

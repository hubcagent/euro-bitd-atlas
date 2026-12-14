"""Pipeline de normalisation OSINT et de validation des implantations BITD (8 pays cibles)."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from pipelines.geocoder import geocode_address

logger = logging.getLogger("euro_bitd_atlas.bitd_scraper")

TARGET_COUNTRIES = {"FR", "GB", "ES", "IT", "DE", "PL", "SE", "NO"}
VALID_ROLES = {
    "R&D",
    "Sous-ensemble critique",
    "Assemblage final",
    "MRO / Maintenance",
    "Munitions / Énergétique",
}

COMPANY_ALIASES: dict[str, str] = {
    "airbus": "Airbus Defence & Space",
    "airbus defence": "Airbus Defence & Space",
    "nexter": "KNDS",
    "kmw": "KNDS",
    "krauss-maffei wegmann": "KNDS",
    "pgz": "PGZ (Polska Grupa Zbrojeniowa)",
    "polska grupa zbrojeniowa": "PGZ (Polska Grupa Zbrojeniowa)",
    "kongsberg gruppen": "Kongsberg",
}


def normalize_company_name(name: str) -> str:
    """Normalise le nom de l'entreprise mère BITD."""
    cleaned = name.strip()
    return COMPANY_ALIASES.get(cleaned.lower(), cleaned)


async def normalize_and_validate_facilities(
    raw_records: list[dict[str, Any]],
    geocode_missing: bool = False,
) -> list[dict[str, Any]]:
    """
    Valide et normalise une liste brute de sites BITD :
    - Filtre strictement sur les 8 pays européens cibles.
    - Normalise les noms d'entreprises mères et les rôles.
    - Géocode automatiquement les sites dépourvus de coordonnées si `geocode_missing=True`.
    """
    normalized: list[dict[str, Any]] = []
    for item in raw_records:
        country = str(item.get("country_iso2", "")).strip().upper()
        if country not in TARGET_COUNTRIES:
            logger.debug("Site ignoré hors périmètre 8 pays (%s) : %s", country, item.get("facility_name"))
            continue

        lat = item.get("latitude")
        lon = item.get("longitude")
        confidence = float(item.get("confidence_score", 0.85))

        if (lat is None or lon is None) and geocode_missing:
            geo = await geocode_address(str(item.get("address", "")), country)
            if geo is None:
                logger.warning("Géocodage impossible pour %s", item.get("facility_name"))
                continue
            lat, lon, confidence = geo.latitude, geo.longitude, geo.confidence_score

        if lat is None or lon is None:
            continue

        role = str(item.get("facility_role", "Sous-ensemble critique")).strip()
        if role not in VALID_ROLES:
            role = "Sous-ensemble critique"

        normalized.append(
            {
                **item,
                "company_parent": normalize_company_name(str(item.get("company_parent", ""))),
                "country_iso2": country,
                "facility_role": role,
                "latitude": float(lat),
                "longitude": float(lon),
                "confidence_score": round(min(max(confidence, 0.0), 1.0), 2),
            }
        )

    return normalized


def load_seed_payload(seed_path: Path) -> dict[str, Any]:
    """Charge le fichier JSON initial vérifié."""
    with seed_path.open("r", encoding="utf-8") as fh:
        return json.load(fh)

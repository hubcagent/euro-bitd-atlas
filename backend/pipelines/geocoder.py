"""Géocodage hybride (API BAN pour la France / Nominatim OSM pour l'Europe) avec score de confiance."""

from __future__ import annotations

import logging
from dataclasses import dataclass

import httpx

logger = logging.getLogger("euro_bitd_atlas.geocoder")

BAN_ENDPOINT = "https://api-adresse.data.gouv.fr/search/"
NOMINATIM_ENDPOINT = "https://nominatim.openstreetmap.org/search"
USER_AGENT = "Euro-BITD-Energy-Atlas/1.0 (OSINT research)"


@dataclass(frozen=True)
class GeocodeResult:
    """Résultat normalisé d'un géocodage d'adresse industrielle."""

    latitude: float
    longitude: float
    confidence_score: float
    provider: str
    matched_label: str


async def geocode_address(
    address: str,
    country_iso2: str,
    timeout_s: float = 8.0,
) -> GeocodeResult | None:
    """
    Géocode une adresse industrielle européenne.
    - Utilise l'API Base Adresse Nationale (BAN) pour la France (`FR`).
    - Utilise Nominatim (OpenStreetMap) pour les autres pays européens (`GB`, `ES`, `IT`, `DE`, `PL`, `SE`, `NO`).
    """
    country = country_iso2.strip().upper()
    query = address.strip()
    if not query:
        return None

    async with httpx.AsyncClient(
        timeout=timeout_s,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    ) as client:
        if country == "FR":
            ban_result = await _geocode_ban(client, query)
            if ban_result is not None:
                return ban_result
            logger.info("Fallback Nominatim pour l'adresse française : %s", query)

        return await _geocode_nominatim(client, query, country)


async def _geocode_ban(client: httpx.AsyncClient, query: str) -> GeocodeResult | None:
    """Interroge l'API BAN (gratuite, sans clé API) pour la France."""
    try:
        response = await client.get(BAN_ENDPOINT, params={"q": query, "limit": 1})
        response.raise_for_status()
        payload = response.json()
        features = payload.get("features", [])
        if not features:
            return None

        best = features[0]
        lon, lat = best["geometry"]["coordinates"]
        props = best.get("properties", {})
        score = float(props.get("score", 0.75))
        return GeocodeResult(
            latitude=round(float(lat), 6),
            longitude=round(float(lon), 6),
            confidence_score=round(min(max(score, 0.0), 1.0), 2),
            provider="API_BAN",
            matched_label=str(props.get("label", query)),
        )
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        logger.warning("Échec géocodage API BAN pour '%s' : %s", query, exc)
        return None


async def _geocode_nominatim(
    client: httpx.AsyncClient,
    query: str,
    country_iso2: str,
) -> GeocodeResult | None:
    """Interroge Nominatim OpenStreetMap avec restriction par code pays ISO2."""
    try:
        response = await client.get(
            NOMINATIM_ENDPOINT,
            params={
                "q": query,
                "countrycodes": country_iso2.lower(),
                "format": "jsonv2",
                "limit": 1,
            },
        )
        response.raise_for_status()
        items = response.json()
        if not items:
            return None

        best = items[0]
        importance = float(best.get("importance", 0.5))
        # Normalisation du score de confiance Nominatim entre 0.55 et 0.95
        confidence = min(0.95, max(0.55, 0.5 + importance * 0.5))
        return GeocodeResult(
            latitude=round(float(best["lat"]), 6),
            longitude=round(float(best["lon"]), 6),
            confidence_score=round(confidence, 2),
            provider="Nominatim_OSM",
            matched_label=str(best.get("display_name", query)),
        )
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        logger.warning("Échec géocodage Nominatim pour '%s' (%s) : %s", query, country_iso2, exc)
        return None

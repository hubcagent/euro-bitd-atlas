"""Extraction réglementaire automatisée via le point d'accès SPARQL d'EUR-Lex (Cellar)."""

from __future__ import annotations

import logging
from typing import Any

import httpx

logger = logging.getLogger("euro_bitd_atlas.eurlex")

EURLEX_SPARQL_ENDPOINTS = (
    "https://publications.europa.eu/webapi/rdf/sparql",
    "http://publications.europa.eu/webapi/rdf/sparql",
)

# Textes structurants de la transition énergétique et industrielle de l'UE
TARGET_CELEX_IDS: dict[str, str] = {
    "32024R1735": "NZIA",
    "32023L2413": "RED III",
    "32023L1791": "EED",
    "32024R1252": "CRMA",
}


def build_sparql_query(celex_ids: list[str]) -> str:
    """Construit la requête SPARQL Cellar/EUR-Lex pour récupérer les métadonnées officielles."""
    values_clause = " ".join(f'"{cid}"^^xsd:string' for cid in celex_ids)
    return f"""
    PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>
    PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>

    SELECT DISTINCT ?celex ?title ?date ?eli
    WHERE {{
      VALUES ?celex {{ {values_clause} }}
      ?work cdm:resource_legal_id_celex ?celex .
      OPTIONAL {{
        ?expr cdm:expression_belongs_to_work ?work ;
              cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/FRA> ;
              cdm:expression_title ?title .
      }}
      OPTIONAL {{ ?work cdm:work_date_document ?date . }}
      OPTIONAL {{ ?work cdm:resource_legal_eli ?eli . }}
    }}
    LIMIT 25
    """


async def fetch_eurlex_metadata(
    celex_ids: list[str] | None = None,
    timeout_s: float = 12.0,
) -> list[dict[str, Any]]:
    """
    Interroge l'endpoint SPARQL officiel d'EUR-Lex (Publications Office Cellar).
    Gère proprement les erreurs réseau ou indisponibilités temporaires.
    """
    ids = celex_ids or list(TARGET_CELEX_IDS.keys())
    query = build_sparql_query(ids)

    async with httpx.AsyncClient(
        timeout=timeout_s,
        headers={
            "Accept": "application/sparql-results+json",
            "User-Agent": "Euro-BITD-Energy-Atlas/1.0",
        },
        follow_redirects=True,
    ) as client:
        last_error: Exception | None = None
        for endpoint in EURLEX_SPARQL_ENDPOINTS:
            try:
                response = await client.get(endpoint, params={"query": query})
                response.raise_for_status()
                data = response.json()
                bindings = data.get("results", {}).get("bindings", [])
                records: list[dict[str, Any]] = []
                for row in bindings:
                    celex = row.get("celex", {}).get("value", "")
                    if not celex:
                        continue
                    records.append(
                        {
                            "celex_id": celex,
                            "regulation_code": TARGET_CELEX_IDS.get(celex, "UE"),
                            "official_title_fr": row.get("title", {}).get("value", ""),
                            "document_date": row.get("date", {}).get("value", ""),
                            "eli_url": row.get("eli", {}).get(
                                "value",
                                f"https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:{celex}",
                            ),
                        }
                    )
                logger.info(
                    "Requête SPARQL EUR-Lex réussie (%s) : %d enregistrement(s).",
                    endpoint,
                    len(records),
                )
                return records
            except (httpx.HTTPError, ValueError) as exc:
                last_error = exc
                logger.warning("Erreur SPARQL EUR-Lex sur %s : %s", endpoint, exc)

        if last_error:
            logger.error("Impossible de joindre EUR-Lex SPARQL : %s", last_error)
        return []

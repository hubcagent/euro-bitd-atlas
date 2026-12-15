"""API FastAPI principale — Euro-BITD & Energy Atlas."""

from __future__ import annotations

import csv
import io
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncGenerator

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import Base, IS_POSTGIS, SessionLocal, engine, get_db
from app.models import EnergyBasin, Facility, RegulationIndustry
from app.schemas import (
    AtlasMetadata,
    CompanyMeta,
    CountryMatrixRow,
    DashboardSummary,
    EnergyBasinFeature,
    EnergyBasinFeatureCollection,
    EnergyBasinProperties,
    EurlexRefreshResult,
    FacilityFeature,
    FacilityFeatureCollection,
    FacilityProperties,
    FundingProgramStat,
    GeoJSONLineString,
    GeoJSONPoint,
    GridLineFeature,
    GridLineFeatureCollection,
    GridLineProperties,
    ProductionItem,
    RegulationIndustryOut,
    StrategicAssetFeature,
    StrategicAssetFeatureCollection,
    StrategicAssetProperties,
    SynergyMatch,
    TimelineMilestone,
)
from pipelines.bitd_scraper import load_seed_payload
from pipelines.eurlex_extractor import fetch_eurlex_metadata
from pipelines.synergy_matcher import compute_spatial_synergies

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("euro_bitd_atlas.api")

SEED_FILE = Path(__file__).resolve().parent.parent / "seed" / "initial_bitd_data.json"
GRID_SEED_FILE = Path(__file__).resolve().parent.parent / "seed" / "initial_grid_data.json"
ASSETS_SEED_FILE = Path(__file__).resolve().parent.parent / "seed" / "initial_strategic_assets.json"

# Palette de couleurs distincte et contrastée par maître d'œuvre BITD
COMPANY_COLORS: dict[str, str] = {
    "Airbus Defence & Space": "#1d4ed8",
    "Thales": "#0284c7",
    "Safran": "#7c3aed",
    "Naval Group": "#0f766e",
    "KNDS": "#b45309",
    "MBDA": "#dc2626",
    "BAE Systems": "#be123c",
    "Leonardo": "#ea580c",
    "Rheinmetall": "#374151",
    "Indra": "#0891b2",
    "PGZ (Polska Grupa Zbrojeniowa)": "#15803d",
    "Saab": "#2563eb",
    "Kongsberg": "#4338ca",
}

TARGET_COUNTRIES_ORDER = ["FR", "GB", "ES", "IT", "DE", "PL", "SE", "NO"]
ROLES_ORDER = [
    "Assemblage final",
    "Sous-ensemble critique",
    "R&D",
    "Munitions / Énergétique",
    "MRO / Maintenance",
]


def _seed_database_if_empty() -> None:
    """Peuple automatiquement la base depuis initial_bitd_data.json au premier démarrage."""
    Base.metadata.create_all(bind=engine)
    if not SEED_FILE.exists():
        logger.warning("Fichier de seed introuvable : %s", SEED_FILE)
        return

    with SessionLocal() as db:
        payload = load_seed_payload(SEED_FILE)

        facilities_count = db.scalar(select(func.count()).select_from(Facility)) or 0
        if facilities_count == 0:
            for item in payload.get("facilities", []):
                kwargs = {
                    "facility_id": item["facility_id"],
                    "company_parent": item["company_parent"],
                    "company_local": item["company_local"],
                    "country_iso2": item["country_iso2"],
                    "facility_name": item["facility_name"],
                    "address": item.get("address", ""),
                    "latitude": float(item["latitude"]),
                    "longitude": float(item["longitude"]),
                    "facility_role": item["facility_role"],
                    "estimated_headcount": item.get("estimated_headcount"),
                    "productions": item.get("productions", []),
                    "source_url": item["source_url"],
                    "confidence_score": float(item.get("confidence_score", 0.9)),
                }
                if IS_POSTGIS:
                    kwargs["geom"] = f"SRID=4326;POINT({kwargs['longitude']} {kwargs['latitude']})"
                db.add(Facility(**kwargs))
            db.commit()
            logger.info("Seed BITD inséré : %d sites industriels.", len(payload.get("facilities", [])))

        regs_count = db.scalar(select(func.count()).select_from(RegulationIndustry)) or 0
        if regs_count == 0:
            for reg in payload.get("regulations", []):
                db.add(
                    RegulationIndustry(
                        celex_id=reg["celex_id"],
                        regulation_code=reg.get("regulation_code", "UE"),
                        regulation_short_name=reg["regulation_short_name"],
                        article_ref=reg["article_ref"],
                        pushed_industry=reg["pushed_industry"],
                        regulatory_mechanism=reg["regulatory_mechanism"],
                        infrastructure_needs=reg.get("infrastructure_needs", []),
                        eurlex_url=reg.get("eurlex_url", ""),
                    )
                )
            db.commit()
            logger.info("Seed EUR-Lex inséré : %d filières énergétiques.", len(payload.get("regulations", [])))

        basins_count = db.scalar(select(func.count()).select_from(EnergyBasin)) or 0
        if basins_count == 0:
            for basin in payload.get("energy_basins", []):
                kwargs = {
                    "basin_id": basin["basin_id"],
                    "name": basin["name"],
                    "country_iso2": basin["country_iso2"],
                    "latitude": float(basin["latitude"]),
                    "longitude": float(basin["longitude"]),
                    "radius_km": float(basin.get("radius_km", 50.0)),
                    "regulation_codes": basin.get("regulation_codes", []),
                    "industries": basin.get("industries", []),
                    "infrastructure_focus": basin.get("infrastructure_focus", ""),
                }
                if IS_POSTGIS:
                    kwargs["geom"] = f"SRID=4326;POINT({kwargs['longitude']} {kwargs['latitude']})"
                db.add(EnergyBasin(**kwargs))
            db.commit()
            logger.info("Seed bassins énergétiques inséré : %d bassins.", len(payload.get("energy_basins", [])))


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """Cycle de vie FastAPI : initialise les tables et charge le jeu de données initial."""
    _seed_database_if_empty()
    yield


app = FastAPI(
    title="Euro-BITD & Energy Atlas API",
    description="API géospatiale de la BITD européenne (8 pays) et veille réglementaire énergétique EUR-Lex.",
    version="1.0.0",
    lifespan=lifespan,
)

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _split_multi_param(values: list[str] | None) -> list[str]:
    """Accepte à la fois `?companies=A&companies=B` et `?companies=A,B`."""
    if not values:
        return []
    result: list[str] = []
    for raw in values:
        for part in raw.split(","):
            cleaned = part.strip()
            if cleaned:
                result.append(cleaned)
    return result


def _facility_to_feature(facility: Facility) -> FacilityFeature:
    """Convertit un enregistrement ORM Facility en Feature GeoJSON strict."""
    return FacilityFeature(
        geometry=GeoJSONPoint(coordinates=(facility.longitude, facility.latitude)),
        properties=FacilityProperties(
            facility_id=facility.facility_id,
            company_parent=facility.company_parent,
            company_local=facility.company_local,
            country_iso2=facility.country_iso2,
            facility_name=facility.facility_name,
            address=facility.address,
            facility_role=facility.facility_role,
            estimated_headcount=facility.estimated_headcount,
            productions=[ProductionItem(**prod) for prod in facility.productions],
            source_url=facility.source_url,
            confidence_score=facility.confidence_score,
        ),
    )


def _query_filtered_facilities(
    db: Session,
    companies: list[str] | None = None,
    countries: list[str] | None = None,
    roles: list[str] | None = None,
    search: str | None = None,
) -> list[Facility]:
    """Applique les filtres multi-entreprises, multi-pays, rôles et recherche plein texte."""
    stmt = select(Facility)

    company_list = _split_multi_param(companies)
    if company_list:
        stmt = stmt.where(Facility.company_parent.in_(company_list))

    country_list = [c.upper() for c in _split_multi_param(countries)]
    if country_list:
        stmt = stmt.where(Facility.country_iso2.in_(country_list))

    role_list = _split_multi_param(roles)
    if role_list:
        stmt = stmt.where(Facility.facility_role.in_(role_list))

    facilities = list(db.scalars(stmt.order_by(Facility.company_parent, Facility.facility_name)).all())

    if search and search.strip():
        needle = search.strip().lower()
        facilities = [
            f
            for f in facilities
            if needle in f.facility_name.lower()
            or needle in f.company_parent.lower()
            or needle in f.company_local.lower()
            or needle in f.address.lower()
            or any(
                needle in str(p.get("program_name", "")).lower()
                or needle in str(p.get("category", "")).lower()
                or needle in str(p.get("technical_description", "")).lower()
                for p in f.productions
            )
        ]

    return facilities


@app.get("/api/v1/health")
def health_check() -> dict[str, str]:
    """Vérifie l'état de l'API et le moteur de base de données actif."""
    return {
        "status": "ok",
        "database_engine": "postgis" if IS_POSTGIS else "sqlite",
    }


@app.get("/api/v1/metadata", response_model=AtlasMetadata)
def get_metadata(db: Session = Depends(get_db)) -> AtlasMetadata:
    """Retourne les listes de filtres, couleurs par entreprise et compteurs globaux."""
    facilities = list(db.scalars(select(Facility)).all())
    regulations = list(db.scalars(select(RegulationIndustry)).all())

    counts_by_company: dict[str, int] = {}
    for fac in facilities:
        counts_by_company[fac.company_parent] = counts_by_company.get(fac.company_parent, 0) + 1

    company_metas = [
        CompanyMeta(
            name=name,
            color=COMPANY_COLORS.get(name, "#475569"),
            facility_count=count,
        )
        for name, count in sorted(counts_by_company.items(), key=lambda x: (-x[1], x[0]))
    ]

    reg_codes = sorted({r.regulation_code for r in regulations})

    return AtlasMetadata(
        companies=company_metas,
        countries=TARGET_COUNTRIES_ORDER,
        roles=ROLES_ORDER,
        regulation_codes=reg_codes,
        total_facilities=len(facilities),
        total_regulations=len(regulations),
        database_engine="postgis" if IS_POSTGIS else "sqlite",
    )


@app.get("/api/v1/facilities/geojson", response_model=FacilityFeatureCollection)
def get_facilities_geojson(
    companies: list[str] | None = Query(default=None),
    countries: list[str] | None = Query(default=None),
    roles: list[str] | None = Query(default=None),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> FacilityFeatureCollection:
    """Expose les sites industriels BITD filtrés au format GeoJSON FeatureCollection."""
    facilities = _query_filtered_facilities(db, companies, countries, roles, search)
    return FacilityFeatureCollection(
        features=[_facility_to_feature(fac) for fac in facilities],
    )


@app.get("/api/v1/facilities/export/csv")
def export_facilities_csv(
    companies: list[str] | None = Query(default=None),
    countries: list[str] | None = Query(default=None),
    roles: list[str] | None = Query(default=None),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """Exporte la sélection courante de sites BITD en CSV (compatible Excel UTF-8 BOM)."""
    facilities = _query_filtered_facilities(db, companies, countries, roles, search)

    output = io.StringIO()
    output.write("\ufeff")
    writer = csv.writer(output, delimiter=";")
    writer.writerow(
        [
            "facility_id",
            "company_parent",
            "company_local",
            "country_iso2",
            "facility_name",
            "address",
            "facility_role",
            "estimated_headcount",
            "latitude",
            "longitude",
            "programs",
            "productions_summary",
            "source_url",
            "confidence_score",
        ]
    )
    for fac in facilities:
        programs = " | ".join(str(p.get("program_name", "")) for p in fac.productions)
        summary = " | ".join(
            f"{p.get('category', '')}: {p.get('technical_description', '')}"
            for p in fac.productions
        )
        writer.writerow(
            [
                fac.facility_id,
                fac.company_parent,
                fac.company_local,
                fac.country_iso2,
                fac.facility_name,
                fac.address,
                fac.facility_role,
                fac.estimated_headcount or "",
                fac.latitude,
                fac.longitude,
                programs,
                summary,
                fac.source_url,
                fac.confidence_score,
            ]
        )

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="euro_bitd_facilities.csv"'},
    )


@app.get("/api/v1/facilities/{facility_id}", response_model=FacilityFeature)
def get_facility_detail(facility_id: str, db: Session = Depends(get_db)) -> FacilityFeature:
    """Retourne le détail complet d'une usine BITD par son identifiant."""
    facility = db.get(Facility, facility_id)
    if facility is None:
        raise HTTPException(status_code=404, detail="Site industriel introuvable.")
    return _facility_to_feature(facility)


@app.get("/api/v1/regulations/industries", response_model=list[RegulationIndustryOut])
def get_regulation_industries(
    regulation: str | None = Query(default=None, description="Filtre par code texte UE (NZIA, RED III, EED, CRMA)"),
    search: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[RegulationIndustryOut]:
    """Expose les nouvelles filières énergétiques UE et leurs besoins d'infrastructures."""
    stmt = select(RegulationIndustry)
    if regulation and regulation.strip().upper() != "ALL":
        stmt = stmt.where(RegulationIndustry.regulation_code == regulation.strip())

    rows = list(db.scalars(stmt.order_by(RegulationIndustry.id)).all())

    if search and search.strip():
        needle = search.strip().lower()
        rows = [
            r
            for r in rows
            if needle in r.pushed_industry.lower()
            or needle in r.regulation_short_name.lower()
            or needle in r.celex_id.lower()
            or needle in r.regulatory_mechanism.lower()
            or any(needle in infra.lower() for infra in r.infrastructure_needs)
        ]

    return [RegulationIndustryOut.model_validate(r) for r in rows]


@app.get("/api/v1/regulations/basins/geojson", response_model=EnergyBasinFeatureCollection)
def get_energy_basins_geojson(
    regulation: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> EnergyBasinFeatureCollection:
    """Expose les bassins industriels énergétiques UE superposables sur la carte."""
    basins = list(db.scalars(select(EnergyBasin)).all())
    if regulation and regulation.strip().upper() != "ALL":
        code = regulation.strip()
        basins = [b for b in basins if code in b.regulation_codes]

    features = [
        EnergyBasinFeature(
            geometry=GeoJSONPoint(coordinates=(b.longitude, b.latitude)),
            properties=EnergyBasinProperties(
                basin_id=b.basin_id,
                name=b.name,
                country_iso2=b.country_iso2,
                radius_km=b.radius_km,
                regulation_codes=list(b.regulation_codes),
                industries=list(b.industries),
                infrastructure_focus=b.infrastructure_focus,
            ),
        )
        for b in basins
    ]
    return EnergyBasinFeatureCollection(features=features)


@app.post("/api/v1/regulations/refresh", response_model=EurlexRefreshResult)
async def refresh_eurlex_regulations(db: Session = Depends(get_db)) -> EurlexRefreshResult:
    """Interroge le point d'accès SPARQL d'EUR-Lex pour rafraîchir les liens ELI officiels."""
    sparql_records = await fetch_eurlex_metadata()
    regs = list(db.scalars(select(RegulationIndustry)).all())

    if not sparql_records:
        return EurlexRefreshResult(
            status="fallback",
            sparql_records_fetched=0,
            regulations_count=len(regs),
            message=(
                "Point d'accès SPARQL EUR-Lex temporairement injoignable : "
                "les données réglementaires vérifiées en base locale restent actives."
            ),
        )

    eli_by_celex = {rec["celex_id"]: rec["eli_url"] for rec in sparql_records if rec.get("eli_url")}
    updated = 0
    for reg in regs:
        if reg.celex_id in eli_by_celex:
            reg.eurlex_url = eli_by_celex[reg.celex_id]
            updated += 1
    db.commit()

    return EurlexRefreshResult(
        status="ok",
        sparql_records_fetched=len(sparql_records),
        regulations_count=len(regs),
        message=f"Synchronisation EUR-Lex SPARQL réussie ({len(sparql_records)} textes vérifiés, {updated} entrées enrichies).",
    )


@app.get("/api/v1/synergies", response_model=list[SynergyMatch])
def get_spatial_synergies(
    max_distance_km: float = Query(default=150.0, ge=10.0, le=500.0),
    regulation: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[SynergyMatch]:
    """Croise spatialement les sites BITD avec les bassins industriels énergétiques UE."""
    reg_filter = None if not regulation or regulation.upper() == "ALL" else regulation.strip()
    return compute_spatial_synergies(db, max_distance_km=max_distance_km, regulation_code=reg_filter)


def _load_grid_lines_filtered(
    sponsor_type: str | None = None,
    voltage_level: str | None = None,
    status: str | None = None,
    country: str | None = None,
    search: str | None = None,
) -> list[dict]:
    """Charge et filtre les lignes/projets THT & HT européens depuis initial_grid_data.json."""
    if not GRID_SEED_FILE.exists():
        return []
    payload = load_seed_payload(GRID_SEED_FILE)
    lines = list(payload.get("grid_lines", []))

    if sponsor_type and sponsor_type.upper() != "ALL":
        lines = [l for l in lines if l["sponsor_type"] == sponsor_type]
    if voltage_level and voltage_level.upper() != "ALL":
        lines = [l for l in lines if l["voltage_level"] == voltage_level]
    if status and status.upper() != "ALL":
        lines = [l for l in lines if l["status"] == status]
    if country and country.upper() != "ALL":
        c = country.upper()
        lines = [l for l in lines if c in l.get("countries", [])]
    if search and search.strip():
        q = search.strip().lower()
        lines = [
            l
            for l in lines
            if q in l["name"].lower()
            or q in l["description"].lower()
            or q in l["sponsor_label"].lower()
            or any(q in op.lower() for op in l.get("operators", []))
        ]
    return lines


@app.get("/api/v1/grid/lines/geojson", response_model=GridLineFeatureCollection)
def get_grid_lines_geojson(
    sponsor_type: str | None = Query(default=None, description="UE_PCI ou NATIONAL"),
    voltage_level: str | None = Query(default=None, description="THT ou HT"),
    status: str | None = Query(default=None),
    country: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> GridLineFeatureCollection:
    """Expose les lignes et projets THT/HT européens au format GeoJSON LineString."""
    lines = _load_grid_lines_filtered(sponsor_type, voltage_level, status, country, search)
    features = [
        GridLineFeature(
            geometry=GeoJSONLineString(
                coordinates=[(float(lon), float(lat)) for lon, lat in item["coordinates"]]
            ),
            properties=GridLineProperties(
                line_id=item["line_id"],
                name=item["name"],
                voltage_level=item["voltage_level"],
                voltage_kv=item["voltage_kv"],
                technology=item["technology"],
                capacity_mw=int(item["capacity_mw"]),
                status=item["status"],
                sponsor_type=item["sponsor_type"],
                sponsor_label=item["sponsor_label"],
                countries=list(item["countries"]),
                operators=list(item["operators"]),
                commissioning_year=str(item["commissioning_year"]),
                estimated_budget_eur_m=item.get("estimated_budget_eur_m"),
                description=item["description"],
                source_url=item["source_url"],
            ),
        )
        for item in lines
    ]
    return GridLineFeatureCollection(features=features)


def _load_strategic_assets_filtered(
    category: str | None = None,
    country: str | None = None,
    search: str | None = None,
) -> list[dict]:
    """Charge et filtre les actifs critiques (Gigafactories, H2, SMR, Data Centers IA, CRMA/ASAP)."""
    if not ASSETS_SEED_FILE.exists():
        return []
    payload = load_seed_payload(ASSETS_SEED_FILE)
    assets = list(payload.get("strategic_assets", []))

    if category and category.upper() != "ALL":
        assets = [a for a in assets if a["category"] == category]
    if country and country.upper() != "ALL":
        c = country.upper()
        assets = [a for a in assets if a["country_iso2"] == c]
    if search and search.strip():
        q = search.strip().lower()
        assets = [
            a
            for a in assets
            if q in a["name"].lower()
            or q in a["operator"].lower()
            or q in a["description"].lower()
            or q in a["eu_funding_program"].lower()
        ]
    return assets


@app.get("/api/v1/assets/geojson", response_model=StrategicAssetFeatureCollection)
def get_strategic_assets_geojson(
    category: str | None = Query(default=None),
    country: str | None = Query(default=None),
    search: str | None = Query(default=None),
) -> StrategicAssetFeatureCollection:
    """Expose les actifs industriels critiques et projets stratégiques CRMA/ASAP en GeoJSON."""
    assets = _load_strategic_assets_filtered(category, country, search)
    features = [
        StrategicAssetFeature(
            geometry=GeoJSONPoint(coordinates=(float(a["longitude"]), float(a["latitude"]))),
            properties=StrategicAssetProperties(
                asset_id=a["asset_id"],
                name=a["name"],
                category=a["category"],
                country_iso2=a["country_iso2"],
                operator=a["operator"],
                capacity_label=a["capacity_label"],
                power_demand_mw=int(a.get("power_demand_mw", 0)),
                status=a["status"],
                commissioning_year=str(a["commissioning_year"]),
                eu_funding_program=a["eu_funding_program"],
                eu_funding_eur_m=a.get("eu_funding_eur_m"),
                description=a["description"],
                source_url=a["source_url"],
            ),
        )
        for a in assets
    ]
    return StrategicAssetFeatureCollection(features=features)


def _extract_year(raw: str) -> int | None:
    """Extrait l'année (ex. '2028' ou '2032+') pour la chronologie 2026–2035."""
    digits = "".join(ch for ch in raw if ch.isdigit())
    if len(digits) >= 4:
        return int(digits[:4])
    return None


@app.get("/api/v1/dashboard/summary", response_model=DashboardSummary)
def get_dashboard_summary(db: Session = Depends(get_db)) -> DashboardSummary:
    """Agrège les KPIs, financements UE, timeline 2026–2035 et matrice pays."""
    facilities = list(db.scalars(select(Facility)).all())
    grid_lines = _load_grid_lines_filtered()
    assets = _load_strategic_assets_filtered()

    total_grid_mw = sum(int(g.get("capacity_mw", 0)) for g in grid_lines)
    total_grid_budget_m = sum(int(g.get("estimated_budget_eur_m") or 0) for g in grid_lines)
    total_asset_mw = sum(int(a.get("power_demand_mw", 0)) for a in assets)

    # Agrégation des programmes de financement européens
    program_buckets: dict[str, dict] = {
        "CEF Energy & PCI / PMI (Réseaux UE)": {
            "count": 0,
            "budget": 0,
            "focus": "Interconnexions HVDC / 400 kV transfrontalières et îles énergétiques",
        },
        "Plans Nationaux GRT (THT / HVDC)": {
            "count": 0,
            "budget": 0,
            "focus": "Dorsales nationales (SuedLink, EGL, Tyrrhenian, NordSyd, RTE)",
        },
        "IPCEI & Innovation Fund (H2 / Batteries)": {
            "count": 0,
            "budget": 0,
            "focus": "Gigafactories, électrolyseurs > 200 MW et acier bas-carbone",
        },
        "CRMA & BEI (Métaux Critiques)": {
            "count": 0,
            "budget": 0,
            "focus": "Extraction, raffinage lithium & séparation terres rares",
        },
        "UE ASAP / EDIP (Munitions & Chimie BITD)": {
            "count": 0,
            "budget": 0,
            "focus": "Relocalisation poudres propulsives, TNT et montée en cadence 155 mm",
        },
    }

    for g in grid_lines:
        budget = int(g.get("estimated_budget_eur_m") or 0)
        key = (
            "CEF Energy & PCI / PMI (Réseaux UE)"
            if g.get("sponsor_type") == "UE_PCI"
            else "Plans Nationaux GRT (THT / HVDC)"
        )
        program_buckets[key]["count"] += 1
        program_buckets[key]["budget"] += budget

    for a in assets:
        prog = str(a.get("eu_funding_program", "")).upper()
        budget = int(a.get("eu_funding_eur_m") or 0)
        if "ASAP" in prog:
            key = "UE ASAP / EDIP (Munitions & Chimie BITD)"
        elif "CRMA" in prog:
            key = "CRMA & BEI (Métaux Critiques)"
        else:
            key = "IPCEI & Innovation Fund (H2 / Batteries)"
        program_buckets[key]["count"] += 1
        program_buckets[key]["budget"] += budget

    funding_programs = [
        FundingProgramStat(
            program=name,
            projects_count=data["count"],
            total_budget_eur_m=data["budget"],
            focus=data["focus"],
        )
        for name, data in program_buckets.items()
    ]

    # Chronologie 2026–2035
    timeline: list[TimelineMilestone] = []
    for g in grid_lines:
        yr = _extract_year(str(g.get("commissioning_year", "")))
        if yr and 2026 <= yr <= 2035:
            timeline.append(
                TimelineMilestone(
                    id=g["line_id"],
                    year=yr,
                    year_label=str(g["commissioning_year"]),
                    name=g["name"],
                    kind="Réseau THT / HVDC",
                    category=g["voltage_kv"],
                    countries=list(g["countries"]),
                    capacity_label=f"{int(g['capacity_mw']):,} MW".replace(",", " "),
                    budget_eur_m=g.get("estimated_budget_eur_m"),
                    funding_program=g["sponsor_label"],
                    source_url=g["source_url"],
                )
            )
    for a in assets:
        yr = _extract_year(str(a.get("commissioning_year", "")))
        if yr and 2026 <= yr <= 2035:
            timeline.append(
                TimelineMilestone(
                    id=a["asset_id"],
                    year=yr,
                    year_label=str(a["commissioning_year"]),
                    name=a["name"],
                    kind="Actif Critique / CRMA",
                    category=a["category"],
                    countries=[a["country_iso2"]],
                    capacity_label=a["capacity_label"],
                    budget_eur_m=a.get("eu_funding_eur_m"),
                    funding_program=a["eu_funding_program"],
                    source_url=a["source_url"],
                )
            )
    timeline.sort(key=lambda m: (m.year, -(m.budget_eur_m or 0)))

    # Matrice par pays européen
    country_stats: dict[str, dict[str, int]] = {}

    def _ensure(iso: str) -> dict[str, int]:
        if iso not in country_stats:
            country_stats[iso] = {
                "bitd_sites": 0,
                "grid_projects": 0,
                "grid_capacity_mw": 0,
                "strategic_assets": 0,
                "power_demand_mw": 0,
            }
        return country_stats[iso]

    for fac in facilities:
        _ensure(fac.country_iso2)["bitd_sites"] += 1
    for g in grid_lines:
        for iso in g.get("countries", []):
            row = _ensure(iso)
            row["grid_projects"] += 1
            row["grid_capacity_mw"] += int(g.get("capacity_mw", 0))
    for a in assets:
        row = _ensure(a["country_iso2"])
        row["strategic_assets"] += 1
        row["power_demand_mw"] += int(a.get("power_demand_mw", 0))

    country_matrix = [
        CountryMatrixRow(country_iso2=iso, **vals)
        for iso, vals in sorted(
            country_stats.items(),
            key=lambda kv: (
                -(kv[1]["bitd_sites"] + kv[1]["grid_projects"] + kv[1]["strategic_assets"]),
                kv[0],
            ),
        )
    ]

    return DashboardSummary(
        total_bitd_sites=len(facilities),
        total_grid_projects=len(grid_lines),
        total_grid_capacity_gw=round(total_grid_mw / 1000.0, 1),
        total_grid_budget_eur_b=round(total_grid_budget_m / 1000.0, 1),
        total_strategic_assets=len(assets),
        total_asset_power_demand_gw=round(total_asset_mw / 1000.0, 2),
        funding_programs=funding_programs,
        timeline=timeline,
        country_matrix=country_matrix,
    )



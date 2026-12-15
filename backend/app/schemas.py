"""Schémas Pydantic stricts alignés sur le contrat GeoJSON et le pipeline EUR-Lex."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ProductionItem(BaseModel):
    """Description détaillée d'une production industrielle sur un site BITD."""

    category: str = Field(..., description="Catégorie d'équipement militaire ou dual")
    program_name: str = Field(..., description="Programme militaire associé (ex. Rafale, FDI)")
    technical_description: str = Field(..., description="Description technique précise")


class FacilityProperties(BaseModel):
    """Propriétés GeoJSON d'un site industriel BITD (contrat section 4.1)."""

    facility_id: str
    company_parent: str
    company_local: str
    country_iso2: str = Field(..., min_length=2, max_length=2)
    facility_name: str
    address: str = ""
    facility_role: str
    estimated_headcount: int | None = None
    productions: list[ProductionItem]
    source_url: str
    confidence_score: float = Field(..., ge=0.0, le=1.0)


class GeoJSONPoint(BaseModel):
    """Géométrie GeoJSON Point [longitude, latitude]."""

    type: Literal["Point"] = "Point"
    coordinates: tuple[float, float]


class FacilityFeature(BaseModel):
    """Feature GeoJSON représentant une usine BITD."""

    type: Literal["Feature"] = "Feature"
    geometry: GeoJSONPoint
    properties: FacilityProperties


class FacilityFeatureCollection(BaseModel):
    """FeatureCollection GeoJSON renvoyée par GET /api/v1/facilities/geojson."""

    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[FacilityFeature]


class RegulationIndustryOut(BaseModel):
    """Contrat de sortie du pipeline EUR-Lex (section 4.2)."""

    model_config = ConfigDict(from_attributes=True)

    celex_id: str
    regulation_code: str
    regulation_short_name: str
    article_ref: str
    pushed_industry: str
    regulatory_mechanism: str
    infrastructure_needs: list[str]
    eurlex_url: str = ""


class EnergyBasinProperties(BaseModel):
    """Propriétés GeoJSON d'un bassin industriel énergétique européen."""

    basin_id: str
    name: str
    country_iso2: str
    radius_km: float
    regulation_codes: list[str]
    industries: list[str]
    infrastructure_focus: str


class EnergyBasinFeature(BaseModel):
    """Feature GeoJSON d'un bassin énergétique européen."""

    type: Literal["Feature"] = "Feature"
    geometry: GeoJSONPoint
    properties: EnergyBasinProperties


class EnergyBasinFeatureCollection(BaseModel):
    """FeatureCollection GeoJSON des bassins énergétiques européens."""

    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[EnergyBasinFeature]


class SynergyMatch(BaseModel):
    """Croisement spatial entre un site BITD et un bassin énergétique UE."""

    facility_id: str
    facility_name: str
    company_parent: str
    country_iso2: str
    basin_id: str
    basin_name: str
    distance_km: float
    regulation_codes: list[str]
    shared_infrastructure_focus: str


class CompanyMeta(BaseModel):
    """Métadonnée d'un maître d'œuvre BITD pour le filtrage et la légende."""

    name: str
    color: str
    facility_count: int


class AtlasMetadata(BaseModel):
    """Métadonnées globales pour initialiser l'interface utilisateur."""

    companies: list[CompanyMeta]
    countries: list[str]
    roles: list[str]
    regulation_codes: list[str]
    total_facilities: int
    total_regulations: int
    database_engine: Literal["postgis", "sqlite"]


class EurlexRefreshResult(BaseModel):
    """Résultat d'un rafraîchissement SPARQL EUR-Lex."""

    status: Literal["ok", "fallback"]
    sparql_records_fetched: int
    regulations_count: int
    message: str


class GeoJSONLineString(BaseModel):
    """Géométrie GeoJSON LineString [[lon, lat], ...]."""

    type: Literal["LineString"] = "LineString"
    coordinates: list[tuple[float, float]]


class GridLineProperties(BaseModel):
    """Propriétés d'une ligne ou d'un projet électrique THT / HT en Europe."""

    line_id: str
    name: str
    voltage_level: Literal["THT", "HT"]
    voltage_kv: str
    technology: Literal["AC", "HVDC"]
    capacity_mw: int
    status: Literal["En service", "En construction", "En projet"]
    sponsor_type: Literal["UE_PCI", "NATIONAL"]
    sponsor_label: str
    countries: list[str]
    operators: list[str]
    commissioning_year: str
    estimated_budget_eur_m: int | None = None
    description: str
    source_url: str


class GridLineFeature(BaseModel):
    """Feature GeoJSON représentant un corridor électrique THT/HT."""

    type: Literal["Feature"] = "Feature"
    geometry: GeoJSONLineString
    properties: GridLineProperties


class GridLineFeatureCollection(BaseModel):
    """FeatureCollection GeoJSON des lignes THT/HT européennes."""

    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[GridLineFeature]


class StrategicAssetProperties(BaseModel):
    """Actif industriel critique ou projet stratégique CRMA / ASAP."""

    asset_id: str
    name: str
    category: Literal[
        "Gigafactory Batteries",
        "Électrolyseur H2",
        "Nucléaire / SMR",
        "Data Center IA",
        "CRMA / Chimie ASAP",
    ]
    country_iso2: str
    operator: str
    capacity_label: str
    power_demand_mw: int
    status: str
    commissioning_year: str
    eu_funding_program: str
    eu_funding_eur_m: int | None = None
    description: str
    source_url: str


class StrategicAssetFeature(BaseModel):
    """Feature GeoJSON d'un actif industriel critique européen."""

    type: Literal["Feature"] = "Feature"
    geometry: GeoJSONPoint
    properties: StrategicAssetProperties


class StrategicAssetFeatureCollection(BaseModel):
    """FeatureCollection GeoJSON des actifs critiques et projets CRMA/ASAP."""

    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[StrategicAssetFeature]


class FundingProgramStat(BaseModel):
    """Agrégat de financement par grand programme européen."""

    program: str
    projects_count: int
    total_budget_eur_m: int
    focus: str


class TimelineMilestone(BaseModel):
    """Jalon de mise en service 2026–2035 (réseau THT/HVDC ou actif critique)."""

    id: str
    year: int
    year_label: str
    name: str
    kind: Literal["Réseau THT / HVDC", "Actif Critique / CRMA"]
    category: str
    countries: list[str]
    capacity_label: str
    budget_eur_m: int | None = None
    funding_program: str
    source_url: str


class CountryMatrixRow(BaseModel):
    """Ligne de synthèse multi-sectorielle par pays européen."""

    country_iso2: str
    bitd_sites: int
    grid_projects: int
    grid_capacity_mw: int
    strategic_assets: int
    power_demand_mw: int


class DashboardSummary(BaseModel):
    """Synthèse globale pour le tableau de bord analytique."""

    total_bitd_sites: int
    total_grid_projects: int
    total_grid_capacity_gw: float
    total_grid_budget_eur_b: float
    total_strategic_assets: int
    total_asset_power_demand_gw: float
    funding_programs: list[FundingProgramStat]
    timeline: list[TimelineMilestone]
    country_matrix: list[CountryMatrixRow]



/**
 * Interfaces TypeScript strictes alignées sur les contrats GeoJSON et EUR-Lex du backend FastAPI.
 */

export interface ProductionItem {
  category: string;
  program_name: string;
  technical_description: string;
}

export interface FacilityProperties {
  facility_id: string;
  company_parent: string;
  company_local: string;
  country_iso2: string;
  facility_name: string;
  address: string;
  facility_role: string;
  estimated_headcount: number | null;
  productions: ProductionItem[];
  source_url: string;
  confidence_score: number;
}

export interface GeoJSONPoint {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

export interface FacilityFeature {
  type: 'Feature';
  geometry: GeoJSONPoint;
  properties: FacilityProperties;
}

export interface FacilityFeatureCollection {
  type: 'FeatureCollection';
  features: FacilityFeature[];
}

export interface RegulationIndustry {
  celex_id: string;
  regulation_code: string;
  regulation_short_name: string;
  article_ref: string;
  pushed_industry: string;
  regulatory_mechanism: string;
  infrastructure_needs: string[];
  eurlex_url: string;
}

export interface EnergyBasinProperties {
  basin_id: string;
  name: string;
  country_iso2: string;
  radius_km: number;
  regulation_codes: string[];
  industries: string[];
  infrastructure_focus: string;
}

export interface EnergyBasinFeature {
  type: 'Feature';
  geometry: GeoJSONPoint;
  properties: EnergyBasinProperties;
}

export interface EnergyBasinFeatureCollection {
  type: 'FeatureCollection';
  features: EnergyBasinFeature[];
}

export interface SynergyMatch {
  facility_id: string;
  facility_name: string;
  company_parent: string;
  country_iso2: string;
  basin_id: string;
  basin_name: string;
  distance_km: number;
  regulation_codes: string[];
  shared_infrastructure_focus: string;
}

export interface CompanyMeta {
  name: string;
  color: string;
  facility_count: number;
}

export interface AtlasMetadata {
  companies: CompanyMeta[];
  countries: string[];
  roles: string[];
  regulation_codes: string[];
  total_facilities: number;
  total_regulations: number;
  database_engine: 'postgis' | 'sqlite';
}

export interface EurlexRefreshResult {
  status: 'ok' | 'fallback';
  sparql_records_fetched: number;
  regulations_count: number;
  message: string;
}

export interface GeoJSONLineString {
  type: 'LineString';
  coordinates: [number, number][];
}

export interface GridLineProperties {
  line_id: string;
  name: string;
  voltage_level: 'THT' | 'HT';
  voltage_kv: string;
  technology: 'AC' | 'HVDC';
  capacity_mw: number;
  status: 'En service' | 'En construction' | 'En projet';
  sponsor_type: 'UE_PCI' | 'NATIONAL';
  sponsor_label: string;
  countries: string[];
  operators: string[];
  commissioning_year: string;
  estimated_budget_eur_m: number | null;
  description: string;
  source_url: string;
}

export interface GridLineFeature {
  type: 'Feature';
  geometry: GeoJSONLineString;
  properties: GridLineProperties;
}

export interface GridLineFeatureCollection {
  type: 'FeatureCollection';
  features: GridLineFeature[];
}

export type StrategicAssetCategory =
  | 'Gigafactory Batteries'
  | 'Électrolyseur H2'
  | 'Nucléaire / SMR'
  | 'Data Center IA'
  | 'CRMA / Chimie ASAP';

export interface StrategicAssetProperties {
  asset_id: string;
  name: string;
  category: StrategicAssetCategory;
  country_iso2: string;
  operator: string;
  capacity_label: string;
  power_demand_mw: number;
  status: string;
  commissioning_year: string;
  eu_funding_program: string;
  eu_funding_eur_m: number | null;
  description: string;
  source_url: string;
}

export interface StrategicAssetFeature {
  type: 'Feature';
  geometry: GeoJSONPoint;
  properties: StrategicAssetProperties;
}

export interface StrategicAssetFeatureCollection {
  type: 'FeatureCollection';
  features: StrategicAssetFeature[];
}

export interface FundingProgramStat {
  program: string;
  projects_count: number;
  total_budget_eur_m: number;
  focus: string;
}

export interface TimelineMilestone {
  id: string;
  year: number;
  year_label: string;
  name: string;
  kind: 'Réseau THT / HVDC' | 'Actif Critique / CRMA';
  category: string;
  countries: string[];
  capacity_label: string;
  budget_eur_m: number | null;
  funding_program: string;
  source_url: string;
}

export interface CountryMatrixRow {
  country_iso2: string;
  bitd_sites: number;
  grid_projects: number;
  grid_capacity_mw: number;
  strategic_assets: number;
  power_demand_mw: number;
}

export interface DashboardSummary {
  total_bitd_sites: number;
  total_grid_projects: number;
  total_grid_capacity_gw: number;
  total_grid_budget_eur_b: number;
  total_strategic_assets: number;
  total_asset_power_demand_gw: number;
  funding_programs: FundingProgramStat[];
  timeline: TimelineMilestone[];
  country_matrix: CountryMatrixRow[];
}

export const ASSET_CATEGORY_COLORS: Record<StrategicAssetCategory, string> = {
  'Gigafactory Batteries': '#16a34a',
  'Électrolyseur H2': '#06b6d4',
  'Nucléaire / SMR': '#eab308',
  'Data Center IA': '#9333ea',
  'CRMA / Chimie ASAP': '#e11d48',
};

export const COUNTRY_LABELS: Record<string, string> = {
  FR: 'France',
  GB: 'Royaume-Uni',
  ES: 'Espagne',
  IT: 'Italie',
  DE: 'Allemagne',
  PL: 'Pologne',
  SE: 'Suède',
  NO: 'Norvège',
};

export const EUROPEAN_COUNTRY_LABELS: Record<string, string> = {
  AT: 'Autriche',
  BE: 'Belgique',
  BG: 'Bulgarie',
  CH: 'Suisse',
  CY: 'Chypre',
  CZ: 'Tchéquie',
  DE: 'Allemagne',
  DK: 'Danemark',
  EE: 'Estonie',
  ES: 'Espagne',
  FI: 'Finlande',
  FR: 'France',
  GB: 'Royaume-Uni',
  GR: 'Grèce',
  HR: 'Croatie',
  HU: 'Hongrie',
  IE: 'Irlande',
  IT: 'Italie',
  LT: 'Lituanie',
  LU: 'Luxembourg',
  LV: 'Lettonie',
  NL: 'Pays-Bas',
  NO: 'Norvège',
  PL: 'Pologne',
  PT: 'Portugal',
  RO: 'Roumanie',
  SE: 'Suède',
  SI: 'Slovénie',
  SK: 'Slovaquie',
};

export const DEFAULT_COMPANY_COLORS: Record<string, string> = {
  'Airbus Defence & Space': '#1d4ed8',
  Thales: '#0284c7',
  Safran: '#7c3aed',
  'Naval Group': '#0f766e',
  KNDS: '#b45309',
  MBDA: '#dc2626',
  'BAE Systems': '#be123c',
  Leonardo: '#ea580c',
  Rheinmetall: '#374151',
  Indra: '#0891b2',
  'PGZ (Polska Grupa Zbrojeniowa)': '#15803d',
  Saab: '#2563eb',
  Kongsberg: '#4338ca',
};

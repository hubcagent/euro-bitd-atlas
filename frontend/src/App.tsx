import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Database,
  Globe2,
  Map as MapIcon,
  Shield,
  Zap,
} from 'lucide-react';
import { DashboardTab } from './components/DashboardTab';
import { EuRegulationTab } from './components/EuRegulationTab';
import { FacilityDrawer } from './components/FacilityDrawer';
import { FilterSidebar } from './components/FilterSidebar';
import { MapCanvas } from './components/MapCanvas';
import { PowerGridTab } from './components/PowerGridTab';
import {
  AtlasMetadata,
  DEFAULT_COMPANY_COLORS,
  DashboardSummary,
  EnergyBasinFeatureCollection,
  EurlexRefreshResult,
  FacilityFeature,
  FacilityFeatureCollection,
  GridLineFeatureCollection,
  RegulationIndustry,
  StrategicAssetFeatureCollection,
  SynergyMatch,
} from './types/atlas';

type ActiveTab = 'map' | 'regulations' | 'grid' | 'dashboard';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

function downloadBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('map');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [metadata, setMetadata] = useState<AtlasMetadata | null>(null);
  const [allFacilities, setAllFacilities] = useState<FacilityFeatureCollection>({
    type: 'FeatureCollection',
    features: [],
  });
  const [allBasins, setAllBasins] = useState<EnergyBasinFeatureCollection>({
    type: 'FeatureCollection',
    features: [],
  });
  const [regulations, setRegulations] = useState<RegulationIndustry[]>([]);
  const [synergies, setSynergies] = useState<SynergyMatch[]>([]);
  const [gridLines, setGridLines] = useState<GridLineFeatureCollection>({
    type: 'FeatureCollection',
    features: [],
  });
  const [strategicAssets, setStrategicAssets] = useState<StrategicAssetFeatureCollection>({
    type: 'FeatureCollection',
    features: [],
  });
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummary | null>(null);

  // État des filtres BITD (filtrage client instantané <10ms pour réactivité carte <100ms)
  const [selectedCompanies, setSelectedCompanies] = useState<Set<string>>(new Set());
  const [selectedCountries, setSelectedCountries] = useState<Set<string>>(new Set());
  const [selectedRoles, setSelectedRoles] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Calques stratégiques multi-couches sur la carte unifiée
  const [showEnergyBasins, setShowEnergyBasins] = useState<boolean>(false);
  const [showPowerGrid, setShowPowerGrid] = useState<boolean>(false);
  const [showSubstations, setShowSubstations] = useState<boolean>(false);
  const [showGridProjects, setShowGridProjects] = useState<boolean>(false);
  const [showStrategicAssets, setShowStrategicAssets] = useState<boolean>(false);
  const [basinRegFilter, setBasinRegFilter] = useState<string>('ALL');
  const [selectedFacility, setSelectedFacility] = useState<FacilityFeature | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadAtlasData() {
      setLoading(true);
      setError(null);
      try {
        const [metaRes, facRes, regRes, basinRes, synRes, gridRes, assetsRes, dashRes] =
          await Promise.all([
            fetch(`${API_BASE}/api/v1/metadata`),
            fetch(`${API_BASE}/api/v1/facilities/geojson`),
            fetch(`${API_BASE}/api/v1/regulations/industries`),
            fetch(`${API_BASE}/api/v1/regulations/basins/geojson`),
            fetch(`${API_BASE}/api/v1/synergies?max_distance_km=150`),
            fetch(`${API_BASE}/api/v1/grid/lines/geojson`),
            fetch(`${API_BASE}/api/v1/assets/geojson`),
            fetch(`${API_BASE}/api/v1/dashboard/summary`),
          ]);

        if (!metaRes.ok || !facRes.ok || !regRes.ok || !basinRes.ok) {
          throw new Error(
            "Impossible de charger les données de l'API backend (vérifiez que FastAPI tourne sur le port 8000)."
          );
        }

        const [
          metaData,
          facData,
          regData,
          basinData,
          synData,
          gridData,
          assetsData,
          dashData,
        ]: [
          AtlasMetadata,
          FacilityFeatureCollection,
          RegulationIndustry[],
          EnergyBasinFeatureCollection,
          SynergyMatch[],
          GridLineFeatureCollection,
          StrategicAssetFeatureCollection,
          DashboardSummary | null,
        ] = await Promise.all([
          metaRes.json(),
          facRes.json(),
          regRes.json(),
          basinRes.json(),
          synRes.ok ? synRes.json() : Promise.resolve([]),
          gridRes.ok
            ? gridRes.json()
            : Promise.resolve({ type: 'FeatureCollection', features: [] }),
          assetsRes.ok
            ? assetsRes.json()
            : Promise.resolve({ type: 'FeatureCollection', features: [] }),
          dashRes.ok ? dashRes.json() : Promise.resolve(null),
        ]);

        if (cancelled) return;

        setMetadata(metaData);
        setAllFacilities(facData);
        setRegulations(regData);
        setAllBasins(basinData);
        setSynergies(synData);
        setGridLines(gridData);
        setStrategicAssets(assetsData);
        setDashboardSummary(dashData);

        setSelectedCompanies(new Set(metaData.companies.map((c) => c.name)));
        setSelectedCountries(new Set(metaData.countries));
        setSelectedRoles(new Set(metaData.roles));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erreur de chargement inconnue.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadAtlasData();
    return () => {
      cancelled = true;
    };
  }, []);

  const companyColors = useMemo(() => {
    const map: Record<string, string> = { ...DEFAULT_COMPANY_COLORS };
    for (const c of metadata?.companies ?? []) {
      map[c.name] = c.color;
    }
    return map;
  }, [metadata]);

  const filteredFacilities = useMemo<FacilityFeatureCollection>(() => {
    const q = searchQuery.trim().toLowerCase();
    const features = allFacilities.features.filter((feature) => {
      const p = feature.properties;
      if (!selectedCompanies.has(p.company_parent)) return false;
      if (!selectedCountries.has(p.country_iso2)) return false;
      if (!selectedRoles.has(p.facility_role)) return false;

      if (!q) return true;
      return (
        p.facility_name.toLowerCase().includes(q) ||
        p.company_parent.toLowerCase().includes(q) ||
        p.company_local.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        p.productions.some(
          (prod) =>
            prod.program_name.toLowerCase().includes(q) ||
            prod.category.toLowerCase().includes(q) ||
            prod.technical_description.toLowerCase().includes(q)
        )
      );
    });

    return {
      type: 'FeatureCollection',
      features,
    };
  }, [allFacilities, selectedCompanies, selectedCountries, selectedRoles, searchQuery]);

  const filteredBasins = useMemo<EnergyBasinFeatureCollection>(() => {
    if (basinRegFilter === 'ALL') return allBasins;
    return {
      type: 'FeatureCollection',
      features: allBasins.features.filter((f) =>
        f.properties.regulation_codes.includes(basinRegFilter)
      ),
    };
  }, [allBasins, basinRegFilter]);

  const handleToggleCompany = useCallback((company: string) => {
    setSelectedCompanies((prev) => {
      const next = new Set(prev);
      if (next.has(company)) next.delete(company);
      else next.add(company);
      return next;
    });
  }, []);

  const handleToggleCountry = useCallback((country: string) => {
    setSelectedCountries((prev) => {
      const next = new Set(prev);
      if (next.has(country)) next.delete(country);
      else next.add(country);
      return next;
    });
  }, []);

  const handleToggleRole = useCallback((role: string) => {
    setSelectedRoles((prev) => {
      const next = new Set(prev);
      if (next.has(role)) next.delete(role);
      else next.add(role);
      return next;
    });
  }, []);

  const handleResetFilters = useCallback(() => {
    if (!metadata) return;
    setSelectedCompanies(new Set(metadata.companies.map((c) => c.name)));
    setSelectedCountries(new Set(metadata.countries));
    setSelectedRoles(new Set(metadata.roles));
    setSearchQuery('');
    setBasinRegFilter('ALL');
  }, [metadata]);

  const handleExportGeoJSON = useCallback(() => {
    downloadBlob(
      JSON.stringify(filteredFacilities, null, 2),
      'euro_bitd_selection.geojson',
      'application/geo+json;charset=utf-8'
    );
  }, [filteredFacilities]);

  const handleExportCSV = useCallback(() => {
    const header = [
      'facility_id',
      'company_parent',
      'company_local',
      'country_iso2',
      'facility_name',
      'address',
      'facility_role',
      'estimated_headcount',
      'latitude',
      'longitude',
      'programs',
      'source_url',
      'confidence_score',
    ];
    const escapeCell = (val: string | number | null) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;

    const rows = filteredFacilities.features.map((f) => {
      const p = f.properties;
      const [lon, lat] = f.geometry.coordinates;
      const programs = p.productions.map((pr) => pr.program_name).join(' | ');
      return [
        p.facility_id,
        p.company_parent,
        p.company_local,
        p.country_iso2,
        p.facility_name,
        p.address,
        p.facility_role,
        p.estimated_headcount ?? '',
        lat,
        lon,
        programs,
        p.source_url,
        p.confidence_score,
      ]
        .map(escapeCell)
        .join(';');
    });

    const csv = `\ufeff${header.join(';')}\n${rows.join('\n')}`;
    downloadBlob(csv, 'euro_bitd_selection.csv', 'text/csv;charset=utf-8');
  }, [filteredFacilities]);

  const handleRefreshEurlex = useCallback(async (): Promise<EurlexRefreshResult> => {
    const res = await fetch(`${API_BASE}/api/v1/regulations/refresh`, {
      method: 'POST',
    });
    const data: EurlexRefreshResult = await res.json();
    const updatedRegs = await fetch(`${API_BASE}/api/v1/regulations/industries`);
    if (updatedRegs.ok) {
      setRegulations(await updatedRegs.json());
    }
    return data;
  }, []);

  const handleOpenBasinsOnMap = useCallback((regCode: string) => {
    setBasinRegFilter(regCode);
    setShowEnergyBasins(true);
    setActiveTab('map');
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-100">
      {/* Barre de navigation supérieure */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-slate-950 px-5 text-white shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 shadow-inner">
            <Shield className="h-4 w-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight">
              Euro-BITD &amp; Energy Atlas
            </div>
            <div className="text-[11px] text-slate-400">
              Cartographie Défense (8 pays) &amp; Filières Énergétiques UE
            </div>
          </div>
        </div>

        {/* Sélecteur d'onglets principal */}
        <nav className="flex items-center gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'map'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Carte BITD
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('regulations')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'regulations'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Réglementations UE ({regulations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('grid')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'grid'
                ? 'bg-amber-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            Réseaux THT / HT ({gridLines.features.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'dashboard'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Dashboard &amp; UE
          </button>
        </nav>

        {/* Indicateur statut backend */}
        <div className="hidden items-center gap-3 text-xs text-slate-300 md:flex">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 ring-1 ring-slate-800">
            <Globe2 className="h-3.5 w-3.5 text-blue-400" />
            8 pays UE/OTAN
          </span>
          {metadata && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-2.5 py-1 font-mono text-[11px] uppercase ring-1 ring-slate-800">
              <Database className="h-3 w-3 text-emerald-400" />
              {metadata.database_engine}
            </span>
          )}
        </div>
      </header>

      {/* Corps principal */}
      <main className="relative flex flex-1 overflow-hidden">
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-slate-600">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
            <p className="text-sm font-medium">Chargement des données BITD et EUR-Lex...</p>
          </div>
        ) : error ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <div className="max-w-lg rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
              <h2 className="text-base font-bold text-rose-700">Connexion API impossible</h2>
              <p className="mt-2 text-xs text-slate-600">{error}</p>
            </div>
          </div>
        ) : activeTab === 'map' ? (
          <>
            <FilterSidebar
              companies={metadata?.companies ?? []}
              selectedCompanies={selectedCompanies}
              onToggleCompany={handleToggleCompany}
              onSelectAllCompanies={() =>
                setSelectedCompanies(new Set((metadata?.companies ?? []).map((c) => c.name)))
              }
              onClearCompanies={() => setSelectedCompanies(new Set())}
              countries={metadata?.countries ?? []}
              selectedCountries={selectedCountries}
              onToggleCountry={handleToggleCountry}
              roles={metadata?.roles ?? []}
              selectedRoles={selectedRoles}
              onToggleRole={handleToggleRole}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              showEnergyBasins={showEnergyBasins}
              onToggleEnergyBasins={() => setShowEnergyBasins((v) => !v)}
              showPowerGrid={showPowerGrid}
              onTogglePowerGrid={() => setShowPowerGrid((v) => !v)}
              showSubstations={showSubstations}
              onToggleSubstations={() => setShowSubstations((v) => !v)}
              showGridProjects={showGridProjects}
              onToggleGridProjects={() => setShowGridProjects((v) => !v)}
              showStrategicAssets={showStrategicAssets}
              onToggleStrategicAssets={() => setShowStrategicAssets((v) => !v)}
              displayedCount={filteredFacilities.features.length}
              totalCount={allFacilities.features.length}
              onResetFilters={handleResetFilters}
              onExportGeoJSON={handleExportGeoJSON}
              onExportCSV={handleExportCSV}
            />

            <div className="relative flex flex-1">
              <MapCanvas
                facilities={filteredFacilities}
                energyBasins={filteredBasins}
                gridProjects={gridLines}
                strategicAssets={strategicAssets}
                showEnergyBasins={showEnergyBasins}
                showPowerGrid={showPowerGrid}
                showSubstations={showSubstations}
                showGridProjects={showGridProjects}
                showStrategicAssets={showStrategicAssets}
                companyColors={companyColors}
                selectedFacilityId={selectedFacility?.properties.facility_id ?? null}
                onSelectFacility={(fac) => setSelectedFacility(fac)}
              />

              <FacilityDrawer
                facility={selectedFacility}
                companyColor={
                  selectedFacility
                    ? companyColors[selectedFacility.properties.company_parent]
                    : undefined
                }
                synergies={synergies}
                onClose={() => setSelectedFacility(null)}
              />
            </div>
          </>
        ) : activeTab === 'regulations' ? (
          <EuRegulationTab
            regulations={regulations}
            synergies={synergies}
            onRefreshEurlex={handleRefreshEurlex}
            onOpenBasinsOnMap={handleOpenBasinsOnMap}
          />
        ) : activeTab === 'grid' ? (
          <PowerGridTab gridLines={gridLines} />
        ) : (
          <DashboardTab summary={dashboardSummary} />
        )}
      </main>
    </div>
  );
};

export default App;

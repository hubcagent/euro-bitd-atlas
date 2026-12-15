import React from 'react';
import {
  Download,
  FileJson,
  Filter,
  Layers,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  COUNTRY_LABELS,
  CompanyMeta,
} from '../types/atlas';

interface FilterSidebarProps {
  companies: CompanyMeta[];
  selectedCompanies: Set<string>;
  onToggleCompany: (company: string) => void;
  onSelectAllCompanies: () => void;
  onClearCompanies: () => void;
  countries: string[];
  selectedCountries: Set<string>;
  onToggleCountry: (country: string) => void;
  roles: string[];
  selectedRoles: Set<string>;
  onToggleRole: (role: string) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  showEnergyBasins: boolean;
  onToggleEnergyBasins: () => void;
  showPowerGrid: boolean;
  onTogglePowerGrid: () => void;
  showSubstations: boolean;
  onToggleSubstations: () => void;
  showGridProjects: boolean;
  onToggleGridProjects: () => void;
  showStrategicAssets: boolean;
  onToggleStrategicAssets: () => void;
  displayedCount: number;
  totalCount: number;
  onResetFilters: () => void;
  onExportGeoJSON: () => void;
  onExportCSV: () => void;
}

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  companies,
  selectedCompanies,
  onToggleCompany,
  onSelectAllCompanies,
  onClearCompanies,
  countries,
  selectedCountries,
  onToggleCountry,
  roles,
  selectedRoles,
  onToggleRole,
  searchQuery,
  onSearchChange,
  showEnergyBasins,
  onToggleEnergyBasins,
  showPowerGrid,
  onTogglePowerGrid,
  showSubstations,
  onToggleSubstations,
  showGridProjects,
  onToggleGridProjects,
  showStrategicAssets,
  onToggleStrategicAssets,
  displayedCount,
  totalCount,
  onResetFilters,
  onExportGeoJSON,
  onExportCSV,
}) => {
  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-r border-slate-200 bg-white shadow-sm">
      {/* En-tête compteur temps réel */}
      <div className="border-b border-slate-200 bg-slate-50/80 p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Filter className="h-4 w-4 text-blue-700" />
            <span>Filtres BITD</span>
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900"
            title="Réinitialiser tous les filtres"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Réinitialiser
          </button>
        </div>

        <div className="mt-3 flex items-baseline justify-between rounded-lg border border-blue-100 bg-blue-50/70 px-3 py-2">
          <span className="text-xs font-medium text-blue-900">Sites affichés</span>
          <div className="text-right">
            <span className="text-lg font-bold text-blue-700">{displayedCount}</span>
            <span className="text-xs text-blue-600/80"> / {totalCount}</span>
          </div>
        </div>

        {/* Recherche texte */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Site, programme (Rafale, FDI, Gripen)..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
      </div>

      {/* Corps scrollable des filtres */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {/* Superposition multi-couches stratégiques */}
        <section className="rounded-xl border border-slate-200 bg-slate-50/90 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
            <Layers className="h-3.5 w-3.5 text-emerald-700" />
            <span>Calques multi-couches</span>
          </div>
          <div className="space-y-1.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white">
              <input
                type="checkbox"
                checked={showEnergyBasins}
                onChange={onToggleEnergyBasins}
                className="h-3.5 w-3.5 rounded border-emerald-400 text-emerald-600"
              />
              <span className="h-2.5 w-2.5 rounded-full border border-emerald-600 bg-emerald-400/50" />
              <span className="font-medium text-slate-800">Bassins énergétiques UE</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white">
              <input
                type="checkbox"
                checked={showPowerGrid}
                onChange={onTogglePowerGrid}
                className="h-3.5 w-3.5 rounded border-red-400 text-red-600"
              />
              <span className="h-0.5 w-3.5 bg-red-600" />
              <span className="font-medium text-slate-800">Réseau THT/HT (OpenInfraMap)</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white">
              <input
                type="checkbox"
                checked={showSubstations}
                onChange={onToggleSubstations}
                className="h-3.5 w-3.5 rounded border-amber-400 text-amber-600"
              />
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
              <span className="font-medium text-slate-800">Sous-stations THT (Postes)</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white">
              <input
                type="checkbox"
                checked={showGridProjects}
                onChange={onToggleGridProjects}
                className="h-3.5 w-3.5 rounded border-blue-400 text-blue-600"
              />
              <span className="w-3.5 border-t-2 border-dashed border-blue-600" />
              <span className="font-medium text-slate-800">Projets THT/HVDC (36)</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-white">
              <input
                type="checkbox"
                checked={showStrategicAssets}
                onChange={onToggleStrategicAssets}
                className="h-3.5 w-3.5 rounded border-purple-400 text-purple-600"
              />
              <span className="h-2.5 w-2.5 rotate-45 bg-purple-600" />
              <span className="font-medium text-slate-800">Actifs Critiques &amp; CRMA/ASAP</span>
            </label>
          </div>
        </section>

        {/* Multi-sélection Entreprises BITD */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Maîtres d&apos;œuvre ({selectedCompanies.size}/{companies.length})
            </h3>
            <div className="flex gap-2 text-[11px] font-medium">
              <button
                type="button"
                onClick={onSelectAllCompanies}
                className="text-blue-700 hover:underline"
              >
                Tous
              </button>
              <span className="text-slate-300">|</span>
              <button
                type="button"
                onClick={onClearCompanies}
                className="text-slate-500 hover:text-slate-800 hover:underline"
              >
                Aucun
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {companies.map((company) => {
              const checked = selectedCompanies.has(company.name);
              return (
                <label
                  key={company.name}
                  className={`flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-xs transition ${
                    checked
                      ? 'bg-slate-100/90 text-slate-900'
                      : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleCompany(company.name)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
                      style={{ backgroundColor: company.color }}
                    />
                    <span className="truncate font-medium">{company.name}</span>
                  </div>
                  <span className="ml-2 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200">
                    {company.facility_count}
                  </span>
                </label>
              );
            })}
          </div>
        </section>

        {/* Multi-sélection Pays (8 pays européens) */}
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Pays ({selectedCountries.size}/{countries.length})
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            {countries.map((iso2) => {
              const active = selectedCountries.has(iso2);
              return (
                <button
                  key={iso2}
                  type="button"
                  onClick={() => onToggleCountry(iso2)}
                  className={`flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <span className="truncate">{COUNTRY_LABELS[iso2] ?? iso2}</span>
                  <span className="ml-1 text-[10px] font-bold opacity-75">{iso2}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Rôles des sites */}
        <section>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Rôle industriel
          </h3>
          <div className="space-y-1">
            {roles.map((role) => {
              const checked = selectedRoles.has(role);
              return (
                <label
                  key={role}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleRole(role)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>{role}</span>
                </label>
              );
            })}
          </div>
        </section>
      </div>

      {/* Pied de panneau : Export GeoJSON / CSV */}
      <div className="border-t border-slate-200 bg-slate-50 p-3">
        <p className="mb-2 text-[11px] font-medium text-slate-500">
          Exporter la sélection courante ({displayedCount} sites)
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onExportGeoJSON}
            disabled={displayedCount === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileJson className="h-3.5 w-3.5 text-blue-600" />
            GeoJSON
          </button>
          <button
            type="button"
            onClick={onExportCSV}
            disabled={displayedCount === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
        </div>
      </div>
    </aside>
  );
};

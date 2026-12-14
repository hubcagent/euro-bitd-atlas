import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  Layers,
  RefreshCw,
  Search,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  EurlexRefreshResult,
  RegulationIndustry,
  SynergyMatch,
} from '../types/atlas';

interface EuRegulationTabProps {
  regulations: RegulationIndustry[];
  synergies: SynergyMatch[];
  onRefreshEurlex: () => Promise<EurlexRefreshResult>;
  onOpenBasinsOnMap: (regulationCode: string) => void;
}

const REG_BADGE_STYLES: Record<string, string> = {
  NZIA: 'bg-emerald-100 text-emerald-900 ring-emerald-300',
  'RED III': 'bg-amber-100 text-amber-900 ring-amber-300',
  EED: 'bg-sky-100 text-sky-900 ring-sky-300',
  CRMA: 'bg-violet-100 text-violet-900 ring-violet-300',
};

export const EuRegulationTab: React.FC<EuRegulationTabProps> = ({
  regulations,
  synergies,
  onRefreshEurlex,
  onOpenBasinsOnMap,
}) => {
  const [selectedReg, setSelectedReg] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [refreshBanner, setRefreshBanner] = useState<EurlexRefreshResult | null>(null);

  const regulationCodes = useMemo(() => {
    const unique = Array.from(new Set(regulations.map((r) => r.regulation_code)));
    return ['ALL', ...unique];
  }, [regulations]);

  const filteredRegulations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return regulations.filter((item) => {
      if (selectedReg !== 'ALL' && item.regulation_code !== selectedReg) {
        return false;
      }
      if (!q) return true;
      return (
        item.pushed_industry.toLowerCase().includes(q) ||
        item.regulation_short_name.toLowerCase().includes(q) ||
        item.celex_id.toLowerCase().includes(q) ||
        item.regulatory_mechanism.toLowerCase().includes(q) ||
        item.infrastructure_needs.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [regulations, selectedReg, searchQuery]);

  const filteredSynergies = useMemo(() => {
    if (selectedReg === 'ALL') return synergies.slice(0, 12);
    return synergies
      .filter((s) => s.regulation_codes.includes(selectedReg))
      .slice(0, 12);
  }, [synergies, selectedReg]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const result = await onRefreshEurlex();
      setRefreshBanner(result);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-slate-50 px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* En-tête du module EUR-Lex */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
              <BookOpen className="h-3.5 w-3.5" />
              Veille Réglementaire EUR-Lex (SPARQL Cellar)
            </div>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Filières Énergétiques Poussées par l&apos;UE &amp; Besoins d&apos;Infrastructures
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              Analyse structurée des textes européens majeurs (NZIA, RED III, EED, CRMA) traduits en
              opportunités d&apos;infrastructures physiques : génie civil lourd, postes HTB/HVDC,
              refroidissement et sécurisation industrielle.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenBasinsOnMap(selectedReg)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <Layers className="h-4 w-4" />
              Superposer les bassins sur la carte
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-100 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Interrogation EUR-Lex...' : 'Synchroniser SPARQL'}
            </button>
          </div>
        </div>

        {/* Bannière de retour SPARQL */}
        {refreshBanner && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium ${
              refreshBanner.status === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            {refreshBanner.message}
          </div>
        )}

        {/* Barre de filtres par texte européen + recherche */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {regulationCodes.map((code) => {
              const active = selectedReg === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedReg(code)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {code === 'ALL' ? `Tous les textes (${regulations.length})` : code}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer filière, CELEX, infrastructure..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </div>

        {/* Grille des filières énergétiques UE */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredRegulations.map((item, index) => {
            const badgeStyle =
              REG_BADGE_STYLES[item.regulation_code] ??
              'bg-slate-100 text-slate-800 ring-slate-300';
            return (
              <article
                key={`${item.celex_id}-${index}`}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow-md"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${badgeStyle}`}
                      >
                        {item.regulation_code}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        CELEX {item.celex_id}
                      </span>
                    </div>

                    {item.eurlex_url && (
                      <a
                        href={item.eurlex_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                      >
                        EUR-Lex
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <h2 className="mt-3 text-base font-bold text-slate-900">
                    {item.pushed_industry}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    {item.regulation_short_name} &bull; {item.article_ref}
                  </p>

                  <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-700">
                    <span className="font-semibold text-slate-900">
                      Mécanisme d&apos;accélération :{' '}
                    </span>
                    {item.regulatory_mechanism}
                  </div>
                </div>

                {/* Besoins en infrastructures physiques */}
                <div className="mt-4 border-t border-slate-100 pt-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <Wrench className="h-3.5 w-3.5 text-emerald-600" />
                    Besoins en infrastructures physiques
                  </div>
                  <ul className="space-y-1.5">
                    {item.infrastructure_needs.map((need, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs text-slate-700"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                        <span>{need}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>

        {/* Section Croisement spatial BITD <-> Bassins Énergie UE */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Zap className="h-4 w-4 text-emerald-600" />
                Croisement Spatial : Sites BITD à proximité des Bassins Énergétiques UE (&le; 150 km)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Mutualisation potentielle des infrastructures HTB, génie civil lourd, décarbonation
                industrielle et chaînes d&apos;approvisionnement critiques.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              {filteredSynergies.length} synergies affichées
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-4">Site BITD</th>
                  <th className="py-2 pr-4">Groupe</th>
                  <th className="py-2 pr-4">Bassin énergétique UE</th>
                  <th className="py-2 pr-4">Distance</th>
                  <th className="py-2">Focus infrastructures</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSynergies.map((syn) => (
                  <tr key={`${syn.facility_id}-${syn.basin_id}`} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">
                      {syn.facility_name}{' '}
                      <span className="text-[11px] font-normal text-slate-500">
                        ({syn.country_iso2})
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">{syn.company_parent}</td>
                    <td className="py-2.5 pr-4 font-medium text-emerald-900">{syn.basin_name}</td>
                    <td className="py-2.5 pr-4">
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-800 ring-1 ring-emerald-200">
                        {syn.distance_km} km
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-600">{syn.shared_infrastructure_focus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};

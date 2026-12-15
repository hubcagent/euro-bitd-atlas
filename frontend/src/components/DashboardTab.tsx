import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Cpu,
  Download,
  Euro,
  ExternalLink,
  Shield,
  Zap,
} from 'lucide-react';
import {
  DashboardSummary,
  EUROPEAN_COUNTRY_LABELS,
} from '../types/atlas';

interface DashboardTabProps {
  summary: DashboardSummary | null;
}

export const DashboardTab: React.FC<DashboardTabProps> = ({ summary }) => {
  const [timelineKind, setTimelineKind] = useState<'ALL' | 'Réseau THT / HVDC' | 'Actif Critique / CRMA'>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');

  const years = useMemo(() => {
    if (!summary) return [];
    return Array.from(new Set(summary.timeline.map((t) => t.year))).sort((a, b) => a - b);
  }, [summary]);

  const filteredTimeline = useMemo(() => {
    if (!summary) return [];
    return summary.timeline.filter((item) => {
      if (timelineKind !== 'ALL' && item.kind !== timelineKind) return false;
      if (selectedYear !== 'ALL' && String(item.year) !== selectedYear) return false;
      return true;
    });
  }, [summary, timelineKind, selectedYear]);

  const maxBudget = useMemo(() => {
    if (!summary || summary.funding_programs.length === 0) return 1;
    return Math.max(...summary.funding_programs.map((f) => f.total_budget_eur_m), 1);
  }, [summary]);

  const handleExportReportCsv = () => {
    if (!summary) return;
    const header = [
      'Pays_ISO2',
      'Pays',
      'Sites_BITD',
      'Projets_THT_HVDC',
      'Capacite_Reseau_MW',
      'Actifs_Critiques_CRMA',
      'Demande_Electrique_Actifs_MW',
    ];
    const rows = summary.country_matrix.map((r) =>
      [
        r.country_iso2,
        EUROPEAN_COUNTRY_LABELS[r.country_iso2] ?? r.country_iso2,
        r.bitd_sites,
        r.grid_projects,
        r.grid_capacity_mw,
        r.strategic_assets,
        r.power_demand_mw,
      ].join(';')
    );
    const csv = `\ufeff${header.join(';')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'euro_bitd_energy_dashboard_report.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (!summary) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
        Chargement du tableau de bord analytique...
      </div>
    );
  }

  return (
    <div className="h-full w-full overflow-y-auto bg-slate-50 px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* En-tête */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-800 ring-1 ring-indigo-200">
              <BarChart3 className="h-3.5 w-3.5" />
              Synthèse Stratégique Européenne (2026 – 2035)
            </div>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Dashboard KPIs, Financements UE &amp; Chronologie
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Consolidation des actifs BITD, corridors THT/HVDC, gigafactories, projets CRMA/ASAP
              et enveloppes financières européennes.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportReportCsv}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            Exporter rapport CSV (Excel)
          </button>
        </div>

        {/* Cartes KPIs */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Sites BITD suivis</span>
              <Shield className="h-4 w-4 text-blue-600" />
            </div>
            <div className="mt-2 text-3xl font-extrabold text-slate-900">
              {summary.total_bitd_sites}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">13 maîtres d&apos;œuvre &bull; 8 pays</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Projets THT / HVDC</span>
              <Zap className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 text-3xl font-extrabold text-slate-900">
              {summary.total_grid_projects}
            </div>
            <p className="mt-1 text-[11px] font-semibold text-amber-700">
              {summary.total_grid_capacity_gw} GW cumulés
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>CAPEX Réseaux THT suivis</span>
              <Euro className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 text-3xl font-extrabold text-slate-900">
              {summary.total_grid_budget_eur_b} Md€
            </div>
            <p className="mt-1 text-[11px] text-slate-500">PCI / PMI UE + Plans GRT</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Actifs Critiques &amp; CRMA</span>
              <Cpu className="h-4 w-4 text-purple-600" />
            </div>
            <div className="mt-2 text-3xl font-extrabold text-slate-900">
              {summary.total_strategic_assets}
            </div>
            <p className="mt-1 text-[11px] font-semibold text-purple-700">
              +{summary.total_asset_power_demand_gw} GW demande électrique
            </p>
          </div>
        </div>

        {/* Répartition des financements européens */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Répartition des enveloppes &amp; programmes de financement (UE / Nationaux)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Montants agrégés des projets référencés par grand mécanisme européen (CEF Energy, GRT,
            IPCEI/Innovation Fund, CRMA, ASAP).
          </p>

          <div className="mt-4 space-y-4">
            {summary.funding_programs.map((fp) => {
              const widthPct = Math.max(4, Math.round((fp.total_budget_eur_m / maxBudget) * 100));
              const budgetLabel =
                fp.total_budget_eur_m >= 1000
                  ? `${(fp.total_budget_eur_m / 1000).toFixed(1)} Md€`
                  : `${fp.total_budget_eur_m} M€`;
              return (
                <div key={fp.program}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-900">{fp.program}</span>
                      <span className="ml-2 text-slate-500">({fp.projects_count} projets)</span>
                    </div>
                    <span className="font-bold text-indigo-700">{budgetLabel}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">{fp.focus}</p>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 to-indigo-600"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Timeline 2026 – 2035 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Calendar className="h-4 w-4 text-blue-600" />
                Chronologie des mises en service (2026 – 2035)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {filteredTimeline.length} jalons industriels et énergétiques planifiés en Europe.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                value={timelineKind}
                onChange={(e) =>
                  setTimelineKind(
                    e.target.value as 'ALL' | 'Réseau THT / HVDC' | 'Actif Critique / CRMA'
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="ALL">Tous types</option>
                <option value="Réseau THT / HVDC">Réseaux THT / HVDC</option>
                <option value="Actif Critique / CRMA">Actifs Critiques &amp; CRMA</option>
              </select>

              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="ALL">Toutes années (2026–2035)</option>
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1">
            {filteredTimeline.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <span className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-white">
                    {m.year_label}
                  </span>
                  <div>
                    <div className="font-bold text-slate-900">{m.name}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span
                        className={`rounded px-1.5 py-0.5 font-semibold ${
                          m.kind === 'Réseau THT / HVDC'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-purple-100 text-purple-900'
                        }`}
                      >
                        {m.category}
                      </span>
                      <span className="font-semibold text-slate-700">
                        {m.countries.join(' ↔ ')}
                      </span>
                      <span>&bull; {m.capacity_label}</span>
                      <span>&bull; {m.funding_program}</span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  {m.budget_eur_m && (
                    <span className="font-bold text-slate-800">
                      {m.budget_eur_m >= 1000
                        ? `${(m.budget_eur_m / 1000).toFixed(1)} Md€`
                        : `${m.budget_eur_m} M€`}
                    </span>
                  )}
                  <a
                    href={m.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                  >
                    Source
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Matrice multi-sectorielle par pays */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Matrice consolidée par pays européen ({summary.country_matrix.length} pays)
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-4">Pays</th>
                  <th className="py-2 pr-4">Sites BITD</th>
                  <th className="py-2 pr-4">Projets THT/HVDC</th>
                  <th className="py-2 pr-4">Capacité Réseau (MW)</th>
                  <th className="py-2 pr-4">Actifs Critiques &amp; CRMA</th>
                  <th className="py-2">Demande Électrique (MW)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {summary.country_matrix.map((row) => (
                  <tr key={row.country_iso2} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-bold text-slate-900">
                      {EUROPEAN_COUNTRY_LABELS[row.country_iso2] ?? row.country_iso2}{' '}
                      <span className="font-mono text-[11px] font-normal text-slate-400">
                        ({row.country_iso2})
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-blue-700">{row.bitd_sites}</td>
                    <td className="py-2.5 pr-4 font-semibold text-amber-700">
                      {row.grid_projects}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-700">
                      {row.grid_capacity_mw.toLocaleString('fr-FR')} MW
                    </td>
                    <td className="py-2.5 pr-4 font-semibold text-purple-700">
                      {row.strategic_assets}
                    </td>
                    <td className="py-2.5 text-slate-700">
                      {row.power_demand_mw.toLocaleString('fr-FR')} MW
                    </td>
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

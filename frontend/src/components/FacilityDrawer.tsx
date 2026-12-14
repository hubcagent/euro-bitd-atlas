import React from 'react';
import {
  Building2,
  ExternalLink,
  Factory,
  MapPin,
  ShieldCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  COUNTRY_LABELS,
  DEFAULT_COMPANY_COLORS,
  FacilityFeature,
  SynergyMatch,
} from '../types/atlas';

interface FacilityDrawerProps {
  facility: FacilityFeature | null;
  companyColor?: string;
  synergies: SynergyMatch[];
  onClose: () => void;
}

export const FacilityDrawer: React.FC<FacilityDrawerProps> = ({
  facility,
  companyColor,
  synergies,
  onClose,
}) => {
  if (!facility) return null;

  const { properties, geometry } = facility;
  const [longitude, latitude] = geometry.coordinates;
  const badgeColor =
    companyColor ?? DEFAULT_COMPANY_COLORS[properties.company_parent] ?? '#334155';
  const confidencePct = Math.round(properties.confidence_score * 100);

  const facilitySynergies = synergies.filter(
    (s) => s.facility_id === properties.facility_id
  );

  return (
    <aside className="absolute right-0 top-0 z-20 flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl">
      {/* En-tête du tiroir */}
      <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                style={{ backgroundColor: badgeColor }}
              >
                {properties.company_parent}
              </span>
              <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {COUNTRY_LABELS[properties.country_iso2] ?? properties.country_iso2} (
                {properties.country_iso2})
              </span>
            </div>

            <h2 className="mt-2 text-lg font-bold leading-snug text-slate-900">
              {properties.facility_name}
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>{properties.company_local}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
            aria-label="Fermer la fiche usine"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Contenu détaillé scrollable */}
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {/* Métadonnées clés */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
              <Factory className="h-3.5 w-3.5 text-blue-600" />
              Rôle industriel
            </div>
            <div className="mt-1 text-xs font-semibold text-slate-900">
              {properties.facility_role}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
              <Users className="h-3.5 w-3.5 text-blue-600" />
              Effectif estimé
            </div>
            <div className="mt-1 text-xs font-semibold text-slate-900">
              {properties.estimated_headcount
                ? `~ ${properties.estimated_headcount.toLocaleString('fr-FR')} pers.`
                : 'Non communiqué'}
            </div>
          </div>
        </div>

        {/* Localisation & Coordonnées GPS */}
        <div className="rounded-lg border border-slate-200 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <MapPin className="h-4 w-4 text-rose-600" />
            Localisation &amp; Coordonnées GPS
          </div>
          {properties.address && (
            <p className="mt-1.5 text-xs text-slate-600">{properties.address}</p>
          )}
          <div className="mt-2 inline-flex items-center gap-2 rounded bg-slate-100 px-2 py-1 font-mono text-[11px] text-slate-700">
            <span>Lat: {latitude.toFixed(4)}</span>
            <span className="text-slate-300">|</span>
            <span>Lon: {longitude.toFixed(4)}</span>
          </div>
        </div>

        {/* Productions et programmes militaires */}
        <section>
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500">
            Productions &amp; Programmes ({properties.productions.length})
          </h3>
          <div className="space-y-3">
            {properties.productions.map((prod, idx) => (
              <div
                key={`${prod.program_name}-${idx}`}
                className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    {prod.category}
                  </span>
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 ring-1 ring-blue-200">
                    {prod.program_name}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {prod.technical_description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Synergies éventuelles avec des bassins énergétiques UE */}
        {facilitySynergies.length > 0 && (
          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
              <Zap className="h-3.5 w-3.5" />
              Synergies Bassins Énergie UE (&le; 150 km)
            </h3>
            <div className="space-y-2">
              {facilitySynergies.map((syn) => (
                <div
                  key={syn.basin_id}
                  className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-emerald-950">
                      {syn.basin_name}
                    </span>
                    <span className="shrink-0 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {syn.distance_km} km
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-emerald-900/80">
                    {syn.shared_infrastructure_focus}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Fiabilité & Source */}
        <section className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-700">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Indice de fiabilité OSINT
            </span>
            <span className="font-bold text-slate-900">{confidencePct} %</span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${confidencePct}%` }}
            />
          </div>

          <a
            href={properties.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 hover:underline"
          >
            <span>Consulter la source officielle</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </section>
      </div>
    </aside>
  );
};

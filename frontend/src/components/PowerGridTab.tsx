import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import {
  Activity,
  Building2,
  Calendar,
  ExternalLink,
  Flag,
  Globe,
  Search,
  Zap,
} from 'lucide-react';
import {
  COUNTRY_LABELS,
  GridLineFeature,
  GridLineFeatureCollection,
} from '../types/atlas';

interface PowerGridTabProps {
  gridLines: GridLineFeatureCollection;
}

const OPENFREEMAP_POSITRON_STYLE = 'https://tiles.openfreemap.org/styles/positron';

const STATUS_BADGES: Record<string, string> = {
  'En service': 'bg-emerald-100 text-emerald-900 ring-emerald-300',
  'En construction': 'bg-amber-100 text-amber-900 ring-amber-300',
  'En projet': 'bg-sky-100 text-sky-900 ring-sky-300',
};

export const PowerGridTab: React.FC<PowerGridTabProps> = ({ gridLines }) => {
  const [sponsorFilter, setSponsorFilter] = useState<'ALL' | 'UE_PCI' | 'NATIONAL'>('ALL');
  const [voltageFilter, setVoltageFilter] = useState<'ALL' | 'THT' | 'HT'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLoadedRef = useRef<boolean>(false);

  const filteredLines = useMemo<GridLineFeatureCollection>(() => {
    const q = searchQuery.trim().toLowerCase();
    const features = gridLines.features.filter((f) => {
      const p = f.properties;
      if (sponsorFilter !== 'ALL' && p.sponsor_type !== sponsorFilter) return false;
      if (voltageFilter !== 'ALL' && p.voltage_level !== voltageFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (countryFilter !== 'ALL' && !p.countries.includes(countryFilter)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.sponsor_label.toLowerCase().includes(q) ||
        p.voltage_kv.toLowerCase().includes(q) ||
        p.operators.some((op) => op.toLowerCase().includes(q))
      );
    });
    return { type: 'FeatureCollection', features };
  }, [gridLines, sponsorFilter, voltageFilter, statusFilter, countryFilter, searchQuery]);

  const totalCapacityGW = useMemo(() => {
    const mw = filteredLines.features.reduce((sum, f) => sum + f.properties.capacity_mw, 0);
    return (mw / 1000).toFixed(1);
  }, [filteredLines]);

  const latestFilteredRef = useRef(filteredLines);
  latestFilteredRef.current = filteredLines;

  // Initialisation de la carte MapLibre GL JS dédiée aux réseaux THT/HT
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: OPENFREEMAP_POSITRON_STYLE,
      center: [6.0, 49.5],
      zoom: 4.0,
      minZoom: 3,
      maxZoom: 14,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

    const hoverPopup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 10,
    });

    map.on('load', () => {
      mapLoadedRef.current = true;

      map.addSource('power-grid-lines', {
        type: 'geojson',
        data: latestFilteredRef.current as unknown as GeoJSON.FeatureCollection,
      });

      // Halo de sélection
      map.addLayer({
        id: 'grid-line-selected',
        type: 'line',
        source: 'power-grid-lines',
        filter: ['==', ['get', 'line_id'], ''],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#facc15',
          'line-width': 10,
          'line-opacity': 0.7,
        },
      });

      // Lignes en service (trait plein)
      map.addLayer({
        id: 'grid-lines-active',
        type: 'line',
        source: 'power-grid-lines',
        filter: ['==', ['get', 'status'], 'En service'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'voltage_level'], 'HT'],
            '#0284c7',
            ['==', ['get', 'technology'], 'HVDC'],
            '#7c3aed',
            '#dc2626',
          ],
          'line-width': ['case', ['==', ['get', 'voltage_level'], 'THT'], 4, 2.8],
          'line-opacity': 0.9,
        },
      });

      // Lignes en construction ou en projet (trait pointillé)
      map.addLayer({
        id: 'grid-lines-planned',
        type: 'line',
        source: 'power-grid-lines',
        filter: ['!=', ['get', 'status'], 'En service'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'voltage_level'], 'HT'],
            '#0284c7',
            ['==', ['get', 'technology'], 'HVDC'],
            '#7c3aed',
            '#ea580c',
          ],
          'line-width': ['case', ['==', ['get', 'voltage_level'], 'THT'], 4, 3],
          'line-dasharray': [2.2, 1.8],
          'line-opacity': 0.92,
        },
      });

      const interactiveLayers = ['grid-lines-active', 'grid-lines-planned'];
      for (const layerId of interactiveLayers) {
        map.on('mouseenter', layerId, (e) => {
          map.getCanvas().style.cursor = 'pointer';
          const feat = e.features?.[0];
          const props = feat?.properties;
          if (!props) return;
          hoverPopup
            .setLngLat(e.lngLat)
            .setHTML(
              `<div class="max-w-[240px] text-xs">
                <div class="font-bold text-slate-900">${props.name ?? ''}</div>
                <div class="mt-0.5 text-[11px] font-semibold text-violet-700">${props.voltage_kv ?? ''} &bull; ${props.capacity_mw ?? ''} MW</div>
                <div class="text-[11px] text-slate-600">${props.status ?? ''} &bull; ${props.sponsor_label ?? ''}</div>
              </div>`
            )
            .addTo(map);
        });

        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
          hoverPopup.remove();
        });

        map.on('click', layerId, (e) => {
          const id = e.features?.[0]?.properties?.line_id as string | undefined;
          if (id) setSelectedLineId(id);
        });
      }
    });

    mapRef.current = map;

    return () => {
      hoverPopup.remove();
      map.remove();
      mapRef.current = null;
      mapLoadedRef.current = false;
    };
  }, []);

  // Mise à jour dynamique des tracés filtrés
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const source = map.getSource('power-grid-lines') as GeoJSONSource | undefined;
    if (source) {
      source.setData(filteredLines as unknown as GeoJSON.FeatureCollection);
    }
  }, [filteredLines]);

  // Surlignage du corridor sélectionné
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (map.getLayer('grid-line-selected')) {
      map.setFilter('grid-line-selected', [
        '==',
        ['get', 'line_id'],
        selectedLineId ?? '',
      ]);
    }
  }, [selectedLineId]);

  const handleFocusLine = (feature: GridLineFeature) => {
    setSelectedLineId(feature.properties.line_id);
    const map = mapRef.current;
    if (!map || feature.geometry.coordinates.length === 0) return;

    const bounds = new maplibregl.LngLatBounds();
    for (const coord of feature.geometry.coordinates) {
      bounds.extend(coord);
    }
    map.fitBounds(bounds, { padding: 80, maxZoom: 7.5, duration: 700 });
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-50">
      {/* Panneau latéral : Filtres + Liste des projets THT/HT */}
      <aside className="flex h-full w-full max-w-[440px] shrink-0 flex-col border-r border-slate-200 bg-white shadow-sm">
        <div className="space-y-3 border-b border-slate-200 bg-slate-50/90 p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-white">
                <Zap className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Réseaux THT / HT &amp; Projets Europe
                </h2>
                <p className="text-[11px] text-slate-500">
                  Corridors UE (PCI/PMI) et plans nationaux (GRT)
                </p>
              </div>
            </div>
          </div>

          {/* KPIs */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                Lignes / Projets
              </div>
              <div className="text-base font-bold text-slate-900">
                {filteredLines.features.length}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                Capacité cumulée
              </div>
              <div className="text-base font-bold text-amber-900">{totalCapacityGW} GW</div>
            </div>
          </div>

          {/* Filtre Porteur : UE vs National */}
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-1 text-[11px] font-semibold">
            {(
              [
                ['ALL', 'Tous'],
                ['UE_PCI', 'UE (PCI / PMI)'],
                ['NATIONAL', 'Nationaux'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setSponsorFilter(val)}
                className={`rounded-md py-1.5 transition ${
                  sponsorFilter === val
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Filtres secondaires : Tension, Statut, Pays */}
          <div className="grid grid-cols-3 gap-2">
            <select
              value={voltageFilter}
              onChange={(e) => setVoltageFilter(e.target.value as 'ALL' | 'THT' | 'HT')}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">THT + HT</option>
              <option value="THT">THT (380–525 kV)</option>
              <option value="HT">HT (132–225 kV)</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">Tous statuts</option>
              <option value="En construction">En construction</option>
              <option value="En projet">En projet</option>
              <option value="En service">En service</option>
            </select>

            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">8 pays</option>
              {Object.entries(COUNTRY_LABELS).map(([iso, label]) => (
                <option key={iso} value={iso}>
                  {iso} — {label}
                </option>
              ))}
            </select>
          </div>

          {/* Recherche */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher SuedLink, RTE, HVDC, Fos..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Liste scrollable des corridors et projets */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
          {filteredLines.features.map((feature) => {
            const p = feature.properties;
            const isSelected = selectedLineId === p.line_id;
            const statusClass =
              STATUS_BADGES[p.status] ?? 'bg-slate-100 text-slate-800 ring-slate-300';

            return (
              <article
                key={p.line_id}
                onClick={() => handleFocusLine(feature)}
                className={`cursor-pointer rounded-xl border p-3.5 transition ${
                  isSelected
                    ? 'border-amber-500 bg-amber-50/40 ring-2 ring-amber-400/40'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      p.sponsor_type === 'UE_PCI'
                        ? 'bg-blue-100 text-blue-900'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {p.sponsor_type === 'UE_PCI' ? (
                      <Globe className="h-3 w-3" />
                    ) : (
                      <Flag className="h-3 w-3" />
                    )}
                    {p.sponsor_label}
                  </span>

                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusClass}`}
                  >
                    {p.status}
                  </span>
                </div>

                <h3 className="mt-2 text-xs font-bold text-slate-900">{p.name}</h3>

                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <span
                    className={`rounded px-1.5 py-0.5 ${
                      p.technology === 'HVDC'
                        ? 'bg-violet-100 text-violet-900'
                        : p.voltage_level === 'THT'
                          ? 'bg-rose-100 text-rose-900'
                          : 'bg-sky-100 text-sky-900'
                    }`}
                  >
                    {p.voltage_level} &bull; {p.voltage_kv}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-700">
                    <Activity className="h-3 w-3 text-amber-600" />
                    {p.capacity_mw.toLocaleString('fr-FR')} MW
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Calendar className="h-3 w-3" />
                    {p.commissioning_year}
                  </span>
                </div>

                <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
                  {p.description}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <Building2 className="h-3 w-3 text-slate-400" />
                    {p.operators.join(' / ')}
                  </span>
                  <div className="flex items-center gap-2">
                    {p.estimated_budget_eur_m && (
                      <span className="font-semibold text-slate-700">
                        {p.estimated_budget_eur_m >= 1000
                          ? `${(p.estimated_budget_eur_m / 1000).toFixed(1)} Md€`
                          : `${p.estimated_budget_eur_m} M€`}
                      </span>
                    )}
                    <a
                      href={p.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-0.5 font-semibold text-blue-700 hover:underline"
                    >
                      Source
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </aside>

      {/* Carte interactive MapLibre des corridors THT / HT */}
      <div className="relative flex-1">
        <div ref={mapContainerRef} className="h-full w-full" />

        {/* Légende cartographique THT/HT */}
        <div className="pointer-events-auto absolute left-4 top-4 rounded-xl border border-slate-200/90 bg-white/95 p-3 text-[11px] shadow-sm backdrop-blur">
          <div className="mb-1.5 font-bold text-slate-900">Légende Réseau Électrique</div>
          <div className="space-y-1 text-slate-700">
            <div className="flex items-center gap-2">
              <span className="h-1 w-6 rounded bg-violet-600" />
              <span>THT HVDC (±300 à ±525 kV)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1 w-6 rounded bg-red-600" />
              <span>THT AC (380 – 420 kV)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1 w-6 rounded bg-sky-600" />
              <span>HT (132 – 225 kV)</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2 border-t border-slate-100 pt-1.5 text-[10px] text-slate-500">
              <span className="w-6 border-t-2 border-dashed border-slate-600" />
              <span>Pointillés = En construction / En projet</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

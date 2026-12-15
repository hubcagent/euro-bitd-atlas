import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import {
  Activity,
  Building2,
  Calendar,
  ExternalLink,
  Flag,
  Globe,
  Layers,
  Search,
  Zap,
} from 'lucide-react';
import {
  EUROPEAN_COUNTRY_LABELS,
  GridLineFeature,
  GridLineFeatureCollection,
} from '../types/atlas';

interface PowerGridTabProps {
  gridLines: GridLineFeatureCollection;
}

const OPENFREEMAP_POSITRON_STYLE = 'https://tiles.openfreemap.org/styles/positron';
// Source vectorielle temps réel OpenInfrastructureMap (données OSM / ENTSO-E sur toute l'Europe)
const OPENINFRAMAP_TILEJSON = 'https://openinframap.org/map.json';

type InServiceTier = 'tht' | 'ht' | 'regional';

const STATUS_BADGES: Record<string, string> = {
  'En construction': 'bg-amber-100 text-amber-900 ring-amber-300',
  'En projet': 'bg-sky-100 text-sky-900 ring-sky-300',
  'En service': 'bg-emerald-100 text-emerald-900 ring-emerald-300',
};

export const PowerGridTab: React.FC<PowerGridTabProps> = ({ gridLines }) => {
  // 3 options simplifiées pour les lignes électriques déjà en service (toute l'Europe via OpenInfraMap)
  const [inServiceTiers, setInServiceTiers] = useState<Record<InServiceTier, boolean>>({
    tht: true,      // ≥ 380 kV & HVDC
    ht: true,       // 220 – 330 kV
    regional: false, // 110 – 199 kV
  });
  const [showSubstations, setShowSubstations] = useState<boolean>(false);
  const [showPlannedOverlay, setShowPlannedOverlay] = useState<boolean>(true);

  // Filtres pour le catalogue des grands projets en cours (UE PCI/PMI & Nationaux)
  const [sponsorFilter, setSponsorFilter] = useState<'ALL' | 'UE_PCI' | 'NATIONAL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedLineId, setSelectedLineId] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLoadedRef = useRef<boolean>(false);

  const availableCountries = useMemo(() => {
    const codes = new Set<string>();
    for (const f of gridLines.features) {
      for (const c of f.properties.countries) {
        codes.add(c);
      }
    }
    return Array.from(codes).sort();
  }, [gridLines]);

  const filteredProjects = useMemo<GridLineFeatureCollection>(() => {
    const q = searchQuery.trim().toLowerCase();
    const features = gridLines.features.filter((f) => {
      const p = f.properties;
      if (sponsorFilter !== 'ALL' && p.sponsor_type !== sponsorFilter) return false;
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
  }, [gridLines, sponsorFilter, statusFilter, countryFilter, searchQuery]);

  const totalCapacityGW = useMemo(() => {
    const mw = filteredProjects.features.reduce((sum, f) => sum + f.properties.capacity_mw, 0);
    return (mw / 1000).toFixed(1);
  }, [filteredProjects]);

  const latestProjectsRef = useRef(filteredProjects);
  const latestTiersRef = useRef(inServiceTiers);
  const latestShowPlannedRef = useRef(showPlannedOverlay);
  latestProjectsRef.current = filteredProjects;
  latestTiersRef.current = inServiceTiers;
  latestShowPlannedRef.current = showPlannedOverlay;

  const toggleTier = (tier: InServiceTier) => {
    setInServiceTiers((prev) => ({ ...prev, [tier]: !prev[tier] }));
  };

  // Initialisation de la carte MapLibre GL JS (OpenFreeMap + OpenInfrastructureMap + Projets UE/Nationaux)
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: OPENFREEMAP_POSITRON_STYLE,
      center: [10.0, 50.5],
      zoom: 3.8,
      minZoom: 3,
      maxZoom: 15,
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

      // 1. Source vectorielle OpenInfrastructureMap (réseau électrique réel en service sur TOUTE l'Europe)
      map.addSource('openinframap', {
        type: 'vector',
        url: OPENINFRAMAP_TILEJSON,
      });

      const voltageExpr: maplibregl.ExpressionSpecification = [
        'coalesce',
        ['to-number', ['get', 'voltage']],
        0,
      ];

      // Niveau 3 : Haute Tension régionale (110 – 199 kV)
      map.addLayer({
        id: 'oim-power-regional',
        type: 'line',
        source: 'openinframap',
        'source-layer': 'power_line',
        filter: [
          'all',
          ['!=', ['get', 'construction'], true],
          ['!=', ['get', 'frequency'], '0'],
          ['!=', ['get', 'frequency'], 0],
          ['>=', voltageExpr, 100],
          ['<', voltageExpr, 200],
        ],
        layout: {
          visibility: latestTiersRef.current.regional ? 'visible' : 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#0284c7',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.7, 8, 1.5, 12, 2.2],
          'line-opacity': 0.75,
        },
      });

      // Niveau 2 : Haute Tension (220 – 330 kV)
      map.addLayer({
        id: 'oim-power-ht',
        type: 'line',
        source: 'openinframap',
        'source-layer': 'power_line',
        filter: [
          'all',
          ['!=', ['get', 'construction'], true],
          ['!=', ['get', 'frequency'], '0'],
          ['!=', ['get', 'frequency'], 0],
          ['>=', voltageExpr, 200],
          ['<', voltageExpr, 380],
        ],
        layout: {
          visibility: latestTiersRef.current.ht ? 'visible' : 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#ea580c',
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.1, 8, 2.1, 12, 3.0],
          'line-opacity': 0.85,
        },
      });

      // Niveau 1 : Très Haute Tension (≥ 380 kV & liaisons HVDC en service)
      map.addLayer({
        id: 'oim-power-tht',
        type: 'line',
        source: 'openinframap',
        'source-layer': 'power_line',
        filter: [
          'all',
          ['!=', ['get', 'construction'], true],
          [
            'any',
            ['>=', voltageExpr, 380],
            ['==', ['get', 'frequency'], '0'],
            ['==', ['get', 'frequency'], 0],
          ],
        ],
        layout: {
          visibility: latestTiersRef.current.tht ? 'visible' : 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': [
            'case',
            ['any', ['==', ['get', 'frequency'], '0'], ['==', ['get', 'frequency'], 0]],
            '#7c3aed',
            '#dc2626',
          ],
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.6, 8, 2.8, 12, 3.8],
          'line-opacity': 0.92,
        },
      });

      // Sous-stations THT / HT depuis OpenInfraMap (couche ponctuelle power_substation_point)
      map.addLayer({
        id: 'oim-power-substations',
        type: 'circle',
        source: 'openinframap',
        'source-layer': 'power_substation_point',
        filter: [
          'any',
          ['>=', voltageExpr, 200],
          ['==', ['get', 'substation'], 'transmission'],
          ['!', ['has', 'voltage']],
        ],
        layout: {
          visibility: 'none',
        },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 2.5, 6, 4, 10, 6, 13, 8],
          'circle-color': [
            'case',
            ['>=', voltageExpr, 380],
            '#d97706',
            '#f59e0b',
          ],
          'circle-stroke-color': '#78350f',
          'circle-stroke-width': 1.2,
          'circle-opacity': 0.9,
        },
      });

      // 2. Source GeoJSON des grands projets en construction / en projet (UE PCI/PMI & Nationaux)
      map.addSource('planned-grid-projects', {
        type: 'geojson',
        data: latestProjectsRef.current as unknown as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: 'planned-project-selected',
        type: 'line',
        source: 'planned-grid-projects',
        filter: ['==', ['get', 'line_id'], ''],
        layout: {
          visibility: latestShowPlannedRef.current ? 'visible' : 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#facc15',
          'line-width': 11,
          'line-opacity': 0.78,
        },
      });

      map.addLayer({
        id: 'planned-project-casing',
        type: 'line',
        source: 'planned-grid-projects',
        layout: {
          visibility: latestShowPlannedRef.current ? 'visible' : 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': '#ffffff',
          'line-width': 6.5,
          'line-opacity': 0.85,
        },
      });

      map.addLayer({
        id: 'planned-project-lines',
        type: 'line',
        source: 'planned-grid-projects',
        layout: {
          visibility: latestShowPlannedRef.current ? 'visible' : 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': [
            'case',
            ['==', ['get', 'sponsor_type'], 'UE_PCI'],
            '#2563eb',
            '#d97706',
          ],
          'line-width': 4,
          'line-dasharray': [2.2, 1.6],
          'line-opacity': 0.96,
        },
      });

      // Interactions sur les projets planifiés / en construction
      map.on('mouseenter', 'planned-project-lines', (e) => {
        map.getCanvas().style.cursor = 'pointer';
        const props = e.features?.[0]?.properties;
        if (!props) return;
        hoverPopup
          .setLngLat(e.lngLat)
          .setHTML(
            `<div class="max-w-[260px] text-xs">
              <div class="font-bold text-slate-900">${props.name ?? ''}</div>
              <div class="mt-0.5 text-[11px] font-semibold text-blue-700">${props.voltage_kv ?? ''} &bull; ${props.capacity_mw ?? ''} MW</div>
              <div class="text-[11px] text-slate-600">${props.status ?? ''} (${props.commissioning_year ?? ''})</div>
              <div class="text-[10px] font-medium text-slate-500">${props.sponsor_label ?? ''}</div>
            </div>`
          )
          .addTo(map);
      });

      map.on('mouseleave', 'planned-project-lines', () => {
        map.getCanvas().style.cursor = '';
        hoverPopup.remove();
      });

      map.on('click', 'planned-project-lines', (e) => {
        const id = e.features?.[0]?.properties?.line_id as string | undefined;
        if (id) setSelectedLineId(id);
      });

      // Infobulle au survol des sous-stations THT
      map.on('mouseenter', 'oim-power-substations', (e) => {
        map.getCanvas().style.cursor = 'pointer';
        const props = e.features?.[0]?.properties ?? {};
        const name = props.name || 'Sous-station THT / HT';
        const voltage = props.voltage ? `${props.voltage} kV` : 'Poste de transformation';
        const operator = props.operator ? ` &bull; ${props.operator}` : '';
        hoverPopup
          .setLngLat(e.lngLat)
          .setHTML(
            `<div class="max-w-[230px] text-xs">
              <div class="font-bold text-amber-900">${name}</div>
              <div class="mt-0.5 text-[11px] font-semibold text-amber-700">${voltage}${operator}</div>
              <div class="text-[10px] text-slate-400">OpenInfrastructureMap</div>
            </div>`
          )
          .addTo(map);
      });

      map.on('mouseleave', 'oim-power-substations', () => {
        map.getCanvas().style.cursor = '';
        hoverPopup.remove();
      });

      // Popup au clic sur n'importe quelle ligne réelle en service (OpenInfraMap)
      const oimLayers = ['oim-power-tht', 'oim-power-ht', 'oim-power-regional'];
      for (const layerId of oimLayers) {
        map.on('mouseenter', layerId, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
        });
        map.on('click', layerId, (e) => {
          const projectHits = map.queryRenderedFeatures(e.point, {
            layers: ['planned-project-lines'],
          });
          if (projectHits.length > 0) return;

          const props = e.features?.[0]?.properties ?? {};
          const voltage = props.voltage ? `${props.voltage} kV` : 'Tension non renseignée';
          const isDc = props.frequency === 0 || props.frequency === '0';
          const operator = props.operator || 'GRT européen';
          const name = props.name || 'Ligne de transport électrique';

          new maplibregl.Popup({ offset: 8 })
            .setLngLat(e.lngLat)
            .setHTML(
              `<div class="max-w-[240px] text-xs">
                <div class="font-bold text-slate-900">${name}</div>
                <div class="mt-0.5 font-semibold text-red-700">${voltage} ${isDc ? '(HVDC)' : '(AC)'}</div>
                <div class="text-[11px] text-slate-600">Opérateur : ${operator}</div>
                <div class="mt-1 text-[10px] text-slate-400">Source : OpenInfrastructureMap / OSM</div>
              </div>`
            )
            .addTo(map);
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

  // Synchronisation des 3 niveaux de lignes en service (OpenInfraMap)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (map.getLayer('oim-power-tht')) {
      map.setLayoutProperty('oim-power-tht', 'visibility', inServiceTiers.tht ? 'visible' : 'none');
    }
    if (map.getLayer('oim-power-ht')) {
      map.setLayoutProperty('oim-power-ht', 'visibility', inServiceTiers.ht ? 'visible' : 'none');
    }
    if (map.getLayer('oim-power-regional')) {
      map.setLayoutProperty(
        'oim-power-regional',
        'visibility',
        inServiceTiers.regional ? 'visible' : 'none'
      );
    }
    if (map.getLayer('oim-power-substations')) {
      map.setLayoutProperty(
        'oim-power-substations',
        'visibility',
        showSubstations ? 'visible' : 'none'
      );
    }
  }, [inServiceTiers, showSubstations]);

  // Synchronisation du calque Projets en cours
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const source = map.getSource('planned-grid-projects') as GeoJSONSource | undefined;
    if (source) {
      source.setData(filteredProjects as unknown as GeoJSON.FeatureCollection);
    }
    const vis = showPlannedOverlay ? 'visible' : 'none';
    for (const id of [
      'planned-project-lines',
      'planned-project-casing',
      'planned-project-selected',
    ]) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
    }
  }, [filteredProjects, showPlannedOverlay]);

  // Surlignage du projet sélectionné
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (map.getLayer('planned-project-selected')) {
      map.setFilter('planned-project-selected', [
        '==',
        ['get', 'line_id'],
        selectedLineId ?? '',
      ]);
    }
  }, [selectedLineId]);

  const handleFocusLine = (feature: GridLineFeature) => {
    setSelectedLineId(feature.properties.line_id);
    setShowPlannedOverlay(true);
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
      {/* Panneau latéral : 3 filtres réseau en service + catalogue projets en cours */}
      <aside className="flex h-full w-full max-w-[440px] shrink-0 flex-col border-r border-slate-200 bg-white shadow-sm">
        <div className="space-y-3 border-b border-slate-200 bg-slate-50/90 p-4">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-white">
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Réseau Électrique Européen &amp; Projets
              </h2>
              <p className="text-[11px] text-slate-500">
                Réseau live OpenInfraMap (toute l&apos;Europe) + {gridLines.features.length} projets majeurs
              </p>
            </div>
          </div>

          {/* 3 options simplifiées pour les lignes déjà en service */}
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <Layers className="h-3.5 w-3.5 text-red-600" />
                Lignes en service (Toute l&apos;Europe)
              </span>
              <label className="flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-amber-800">
                <input
                  type="checkbox"
                  checked={showSubstations}
                  onChange={() => setShowSubstations((v) => !v)}
                  className="h-3 w-3 rounded border-amber-400 text-amber-600"
                />
                Sous-stations THT
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => toggleTier('tht')}
                className={`rounded-lg border px-2 py-2 text-left transition ${
                  inServiceTiers.tht
                    ? 'border-red-500 bg-red-50 text-red-950'
                    : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className="h-2 w-2 rounded-full bg-red-600" />
                  THT
                </div>
                <div className="mt-0.5 text-[10px] opacity-80">&ge; 380 kV / HVDC</div>
              </button>

              <button
                type="button"
                onClick={() => toggleTier('ht')}
                className={`rounded-lg border px-2 py-2 text-left transition ${
                  inServiceTiers.ht
                    ? 'border-orange-500 bg-orange-50 text-orange-950'
                    : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className="h-2 w-2 rounded-full bg-orange-500" />
                  HT
                </div>
                <div className="mt-0.5 text-[10px] opacity-80">220 – 330 kV</div>
              </button>

              <button
                type="button"
                onClick={() => toggleTier('regional')}
                className={`rounded-lg border px-2 py-2 text-left transition ${
                  inServiceTiers.regional
                    ? 'border-sky-500 bg-sky-50 text-sky-950'
                    : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span className="h-2 w-2 rounded-full bg-sky-600" />
                  Régional
                </div>
                <div className="mt-0.5 text-[10px] opacity-80">110 – 199 kV</div>
              </button>
            </div>
          </div>

          {/* Section Projets en cours & Interconnexions */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Projets &amp; Interconnexions ({filteredProjects.features.length} &bull; {totalCapacityGW} GW)
            </span>
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600">
              <input
                type="checkbox"
                checked={showPlannedOverlay}
                onChange={() => setShowPlannedOverlay((v) => !v)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
              />
              Afficher sur carte
            </label>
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

          {/* Filtres Statut & Pays (tous pays européens) */}
          <div className="grid grid-cols-2 gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">Tous statuts</option>
              <option value="En construction">En construction</option>
              <option value="En projet">En projet</option>
            </select>

            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
            >
              <option value="ALL">Toute l&apos;Europe ({availableCountries.length} pays)</option>
              {availableCountries.map((iso) => (
                <option key={iso} value={iso}>
                  {iso} — {EUROPEAN_COUNTRY_LABELS[iso] ?? iso}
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
              placeholder="Rechercher SuedLink, Great Sea, LionLink, RTE..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Liste scrollable des grands projets en cours */}
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
          {filteredProjects.features.map((feature) => {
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
                    ? 'border-blue-500 bg-blue-50/40 ring-2 ring-blue-400/40'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      p.sponsor_type === 'UE_PCI'
                        ? 'bg-blue-100 text-blue-900'
                        : 'bg-amber-100 text-amber-950'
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
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-800">
                    {p.countries.join(' ↔ ')}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 ${
                      p.technology === 'HVDC'
                        ? 'bg-violet-100 text-violet-900'
                        : 'bg-rose-100 text-rose-900'
                    }`}
                  >
                    {p.voltage_kv}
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

      {/* Carte interactive MapLibre : Réseau live OpenInfraMap + Projets en pointillés */}
      <div className="relative flex-1">
        <div ref={mapContainerRef} className="h-full w-full" />

        {/* Légende cartographique */}
        <div className="pointer-events-auto absolute left-4 top-4 rounded-xl border border-slate-200/90 bg-white/95 p-3 text-[11px] shadow-sm backdrop-blur">
          <div className="mb-1.5 font-bold text-slate-900">
            Réseau en service (OpenInfraMap)
          </div>
          <div className="space-y-1 text-slate-700">
            <div className="flex items-center gap-2">
              <span className="h-1 w-6 rounded bg-red-600" />
              <span>THT AC (&ge; 380 kV)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1 w-6 rounded bg-violet-600" />
              <span>THT HVDC (câbles sous-marins / DC)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1 w-6 rounded bg-orange-500" />
              <span>HT (220 – 330 kV)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-1 w-6 rounded bg-sky-600" />
              <span>HT régionale (110 – 199 kV)</span>
            </div>
          </div>

          <div className="mt-2 border-t border-slate-200 pt-2">
            <div className="mb-1 font-bold text-slate-900">Projets en cours</div>
            <div className="space-y-1 text-slate-700">
              <div className="flex items-center gap-2">
                <span className="w-6 border-t-[3px] border-dashed border-blue-600" />
                <span>Interconnexion UE (PCI / PMI)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 border-t-[3px] border-dashed border-amber-600" />
                <span>Grand projet national (GRT)</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

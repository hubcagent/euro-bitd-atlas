import React, { useEffect, useRef } from 'react';
import maplibregl, { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { Camera } from 'lucide-react';
import {
  ASSET_CATEGORY_COLORS,
  DEFAULT_COMPANY_COLORS,
  EnergyBasinFeatureCollection,
  FacilityFeature,
  FacilityFeatureCollection,
  GridLineFeatureCollection,
  StrategicAssetFeatureCollection,
} from '../types/atlas';

interface MapCanvasProps {
  facilities: FacilityFeatureCollection;
  energyBasins: EnergyBasinFeatureCollection;
  gridProjects: GridLineFeatureCollection;
  strategicAssets: StrategicAssetFeatureCollection;
  showEnergyBasins: boolean;
  showPowerGrid: boolean;
  showSubstations: boolean;
  showGridProjects: boolean;
  showStrategicAssets: boolean;
  companyColors: Record<string, string>;
  selectedFacilityId: string | null;
  onSelectFacility: (facility: FacilityFeature) => void;
}

const OPENFREEMAP_POSITRON_STYLE = 'https://tiles.openfreemap.org/styles/positron';
const OPENINFRAMAP_TILEJSON = 'https://openinframap.org/map.json';

function buildColorExpression(
  colors: Record<string, string>
): maplibregl.ExpressionSpecification {
  const merged = { ...DEFAULT_COMPANY_COLORS, ...colors };
  const expr: (string | string[])[] = ['match', ['get', 'company_parent']];
  for (const [company, color] of Object.entries(merged)) {
    expr.push(company, color);
  }
  expr.push('#475569');
  return expr as unknown as maplibregl.ExpressionSpecification;
}

function buildAssetColorExpression(): maplibregl.ExpressionSpecification {
  const expr: (string | string[])[] = ['match', ['get', 'category']];
  for (const [category, color] of Object.entries(ASSET_CATEGORY_COLORS)) {
    expr.push(category, color);
  }
  expr.push('#9333ea');
  return expr as unknown as maplibregl.ExpressionSpecification;
}

export const MapCanvas: React.FC<MapCanvasProps> = ({
  facilities,
  energyBasins,
  gridProjects,
  strategicAssets,
  showEnergyBasins,
  showPowerGrid,
  showSubstations,
  showGridProjects,
  showStrategicAssets,
  companyColors,
  selectedFacilityId,
  onSelectFacility,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLoadedRef = useRef<boolean>(false);

  const facilitiesMapRef = useRef<Map<string, FacilityFeature>>(new Map());
  const onSelectFacilityRef = useRef(onSelectFacility);
  const latestFacilitiesRef = useRef(facilities);
  const latestBasinsRef = useRef(energyBasins);
  const latestGridProjectsRef = useRef(gridProjects);
  const latestAssetsRef = useRef(strategicAssets);
  const latestTogglesRef = useRef({
    showEnergyBasins,
    showPowerGrid,
    showSubstations,
    showGridProjects,
    showStrategicAssets,
  });

  onSelectFacilityRef.current = onSelectFacility;
  latestFacilitiesRef.current = facilities;
  latestBasinsRef.current = energyBasins;
  latestGridProjectsRef.current = gridProjects;
  latestAssetsRef.current = strategicAssets;
  latestTogglesRef.current = {
    showEnergyBasins,
    showPowerGrid,
    showSubstations,
    showGridProjects,
    showStrategicAssets,
  };

  useEffect(() => {
    const lookup = new Map<string, FacilityFeature>();
    for (const feature of facilities.features) {
      lookup.set(feature.properties.facility_id, feature);
    }
    facilitiesMapRef.current = lookup;
  }, [facilities]);

  // Initialisation unique de la carte MapLibre GL JS multi-couches
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: OPENFREEMAP_POSITRON_STYLE,
      center: [6.5, 50.2],
      zoom: 4.1,
      minZoom: 3,
      maxZoom: 15,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

    const hoverPopup = new maplibregl.Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 12,
    });

    map.on('load', () => {
      mapLoadedRef.current = true;
      const t = latestTogglesRef.current;

      // 1. Source OpenInfrastructureMap (réseau THT/HT + sous-stations)
      map.addSource('openinframap-unified', {
        type: 'vector',
        url: OPENINFRAMAP_TILEJSON,
      });

      const voltageExpr: maplibregl.ExpressionSpecification = [
        'coalesce',
        ['to-number', ['get', 'voltage']],
        0,
      ];

      map.addLayer({
        id: 'unified-oim-grid',
        type: 'line',
        source: 'openinframap-unified',
        'source-layer': 'power_line',
        filter: [
          'all',
          ['!=', ['get', 'construction'], true],
          [
            'any',
            ['>=', voltageExpr, 200],
            ['==', ['get', 'frequency'], '0'],
            ['==', ['get', 'frequency'], 0],
          ],
        ],
        layout: {
          visibility: t.showPowerGrid ? 'visible' : 'none',
          'line-cap': 'round',
          'line-join': 'round',
        },
        paint: {
          'line-color': [
            'case',
            ['any', ['==', ['get', 'frequency'], '0'], ['==', ['get', 'frequency'], 0]],
            '#7c3aed',
            ['>=', voltageExpr, 380],
            '#dc2626',
            '#ea580c',
          ],
          'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.1, 8, 2.2, 12, 3.2],
          'line-opacity': 0.78,
        },
      });

      map.addLayer({
        id: 'unified-oim-substations',
        type: 'circle',
        source: 'openinframap-unified',
        'source-layer': 'power_substation_point',
        filter: [
          'any',
          ['>=', voltageExpr, 200],
          ['==', ['get', 'substation'], 'transmission'],
          ['!', ['has', 'voltage']],
        ],
        layout: {
          visibility: t.showSubstations ? 'visible' : 'none',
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

      // 2. Projets d'interconnexion THT/HVDC en cours (36 projets)
      map.addSource('unified-grid-projects', {
        type: 'geojson',
        data: latestGridProjectsRef.current as unknown as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: 'unified-grid-projects-lines',
        type: 'line',
        source: 'unified-grid-projects',
        layout: {
          visibility: t.showGridProjects ? 'visible' : 'none',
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
          'line-width': 3.2,
          'line-dasharray': [2.2, 1.6],
          'line-opacity': 0.9,
        },
      });

      // 3. Bassins énergétiques UE
      map.addSource('energy-basins', {
        type: 'geojson',
        data: latestBasinsRef.current as unknown as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: 'energy-basins-halo',
        type: 'circle',
        source: 'energy-basins',
        layout: { visibility: t.showEnergyBasins ? 'visible' : 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 16, 6, 34, 10, 68],
          'circle-color': '#10b981',
          'circle-opacity': 0.16,
          'circle-stroke-color': '#059669',
          'circle-stroke-width': 2,
          'circle-stroke-opacity': 0.75,
        },
      });

      map.addLayer({
        id: 'energy-basins-center',
        type: 'circle',
        source: 'energy-basins',
        layout: { visibility: t.showEnergyBasins ? 'visible' : 'none' },
        paint: {
          'circle-radius': 4,
          'circle-color': '#047857',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
        },
      });

      // 4. Actifs Critiques & Projets Stratégiques CRMA / ASAP
      map.addSource('strategic-assets', {
        type: 'geojson',
        data: latestAssetsRef.current as unknown as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: 'strategic-assets-points',
        type: 'circle',
        source: 'strategic-assets',
        layout: { visibility: t.showStrategicAssets ? 'visible' : 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 5.5, 7, 8, 12, 11],
          'circle-color': buildAssetColorExpression(),
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 1.8,
          'circle-opacity': 0.92,
        },
      });

      // 5. Sites BITD (couche prioritaire au sommet)
      map.addSource('bitd-facilities', {
        type: 'geojson',
        data: latestFacilitiesRef.current as unknown as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: 'bitd-facilities-points',
        type: 'circle',
        source: 'bitd-facilities',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 6, 7, 9, 12, 12],
          'circle-color': buildColorExpression(companyColors),
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-opacity': 0.95,
        },
      });

      map.addLayer({
        id: 'bitd-facilities-selected',
        type: 'circle',
        source: 'bitd-facilities',
        filter: ['==', ['get', 'facility_id'], ''],
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 3, 11, 7, 14, 12, 18],
          'circle-color': 'transparent',
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 3,
        },
      });

      // Interactions BITD
      map.on('mouseenter', 'bitd-facilities-points', (e) => {
        map.getCanvas().style.cursor = 'pointer';
        const feat = e.features?.[0];
        if (!feat || feat.geometry.type !== 'Point') return;
        const coords = feat.geometry.coordinates.slice() as [number, number];
        const props = feat.properties ?? {};
        hoverPopup
          .setLngLat(coords)
          .setHTML(
            `<div class="text-xs">
              <div class="font-semibold text-slate-900">${props.facility_name ?? ''}</div>
              <div class="text-slate-600">${props.company_parent ?? ''} &bull; ${props.country_iso2 ?? ''}</div>
              <div class="mt-0.5 text-[11px] font-medium text-blue-700">${props.facility_role ?? ''}</div>
            </div>`
          )
          .addTo(map);
      });

      map.on('mouseleave', 'bitd-facilities-points', () => {
        map.getCanvas().style.cursor = '';
        hoverPopup.remove();
      });

      map.on('click', 'bitd-facilities-points', (e) => {
        const facilityId = e.features?.[0]?.properties?.facility_id as string | undefined;
        if (!facilityId) return;
        const fullFeature = facilitiesMapRef.current.get(facilityId);
        if (fullFeature) onSelectFacilityRef.current(fullFeature);
      });

      // Infobulle au survol des projets de lignes électriques THT/HVDC (comme sur l'onglet Réseaux)
      map.on('mousemove', 'unified-grid-projects-lines', (e) => {
        const bitdHits = map.queryRenderedFeatures(e.point, {
          layers: ['bitd-facilities-points'],
        });
        if (bitdHits.length > 0) return;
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

      map.on('mouseleave', 'unified-grid-projects-lines', () => {
        map.getCanvas().style.cursor = '';
        hoverPopup.remove();
      });

      // Infobulle au survol des sous-stations THT (OpenInfraMap)
      map.on('mouseenter', 'unified-oim-substations', (e) => {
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

      map.on('mouseleave', 'unified-oim-substations', () => {
        map.getCanvas().style.cursor = '';
        hoverPopup.remove();
      });

      // Popup au clic sur un Actif Critique / CRMA
      map.on('mouseenter', 'strategic-assets-points', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'strategic-assets-points', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('click', 'strategic-assets-points', (e) => {
        const bitdHits = map.queryRenderedFeatures(e.point, {
          layers: ['bitd-facilities-points'],
        });
        if (bitdHits.length > 0) return;
        const feat = e.features?.[0];
        if (!feat || feat.geometry.type !== 'Point') return;
        const coords = feat.geometry.coordinates.slice() as [number, number];
        const p = feat.properties ?? {};
        new maplibregl.Popup({ offset: 10 })
          .setLngLat(coords)
          .setHTML(
            `<div class="max-w-[260px] text-xs">
              <div class="text-[10px] font-bold uppercase text-purple-700">${p.category ?? ''} &bull; ${p.country_iso2 ?? ''}</div>
              <div class="mt-0.5 font-bold text-slate-900">${p.name ?? ''}</div>
              <div class="mt-1 text-[11px] font-semibold text-slate-700">${p.capacity_label ?? ''} (${p.commissioning_year ?? ''})</div>
              <div class="mt-0.5 text-[11px] text-emerald-700">${p.eu_funding_program ?? ''}</div>
              <div class="mt-1 text-[11px] text-slate-600">${p.description ?? ''}</div>
            </div>`
          )
          .addTo(map);
      });

      // Popup au clic sur un bassin énergétique UE
      map.on('click', 'energy-basins-halo', (e) => {
        const topHits = map.queryRenderedFeatures(e.point, {
          layers: ['bitd-facilities-points', 'strategic-assets-points'],
        });
        if (topHits.length > 0) return;
        const feat = e.features?.[0];
        if (!feat || feat.geometry.type !== 'Point') return;
        const coords = feat.geometry.coordinates.slice() as [number, number];
        const props = feat.properties ?? {};
        new maplibregl.Popup({ offset: 10 })
          .setLngLat(coords)
          .setHTML(
            `<div class="max-w-[240px] text-xs">
              <div class="font-semibold text-emerald-900">${props.name ?? ''}</div>
              <div class="mt-1 text-[11px] text-slate-600">${props.infrastructure_focus ?? ''}</div>
            </div>`
          )
          .addTo(map);
      });
    });

    mapRef.current = map;

    return () => {
      hoverPopup.remove();
      map.remove();
      mapRef.current = null;
      mapLoadedRef.current = false;
    };
  }, []);

  // Synchronisation données
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('bitd-facilities') as GeoJSONSource | undefined)?.setData(
      facilities as unknown as GeoJSON.FeatureCollection
    );
  }, [facilities]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    (map.getSource('energy-basins') as GeoJSONSource | undefined)?.setData(
      energyBasins as unknown as GeoJSON.FeatureCollection
    );
    (map.getSource('unified-grid-projects') as GeoJSONSource | undefined)?.setData(
      gridProjects as unknown as GeoJSON.FeatureCollection
    );
    (map.getSource('strategic-assets') as GeoJSONSource | undefined)?.setData(
      strategicAssets as unknown as GeoJSON.FeatureCollection
    );
  }, [energyBasins, gridProjects, strategicAssets]);

  // Synchronisation visibilité de tous les calques multi-couches
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const setVis = (id: string, visible: boolean) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    };
    setVis('energy-basins-halo', showEnergyBasins);
    setVis('energy-basins-center', showEnergyBasins);
    setVis('unified-oim-grid', showPowerGrid);
    setVis('unified-oim-substations', showSubstations);
    setVis('unified-grid-projects-lines', showGridProjects);
    setVis('strategic-assets-points', showStrategicAssets);
  }, [
    showEnergyBasins,
    showPowerGrid,
    showSubstations,
    showGridProjects,
    showStrategicAssets,
  ]);

  // Sélection usine BITD
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    if (map.getLayer('bitd-facilities-selected')) {
      map.setFilter('bitd-facilities-selected', [
        '==',
        ['get', 'facility_id'],
        selectedFacilityId ?? '',
      ]);
    }
  }, [selectedFacilityId]);

  const handleExportPng = () => {
    const map = mapRef.current;
    if (!map) return;
    const dataUrl = map.getCanvas().toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = 'euro_bitd_energy_atlas_map.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="relative h-full w-full flex-1">
      <div ref={containerRef} className="h-full w-full" />

      {/* Barre flottante d'info + Export PNG */}
      <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto rounded-lg border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs text-slate-700 shadow-sm backdrop-blur">
          <span className="font-semibold text-slate-900">
            {facilities.features.length} usine{facilities.features.length > 1 ? 's' : ''} BITD
          </span>
          <span className="mx-1.5 text-slate-300">|</span>
          <span>Cliquez sur un marqueur pour les détails</span>
        </div>

        <button
          type="button"
          onClick={handleExportPng}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur transition hover:bg-slate-100"
          title="Télécharger une capture PNG de la carte courante"
        >
          <Camera className="h-3.5 w-3.5 text-blue-600" />
          Export PNG
        </button>

        {showStrategicAssets && (
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] shadow-sm backdrop-blur">
            {Object.entries(ASSET_CATEGORY_COLORS).map(([label, color]) => (
              <span key={label} className="inline-flex items-center gap-1 text-slate-700">
                <span
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-slate-900/40"
                  style={{ backgroundColor: color }}
                />
                {label}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useRef } from 'react';
import maplibregl, { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import {
  DEFAULT_COMPANY_COLORS,
  EnergyBasinFeatureCollection,
  FacilityFeature,
  FacilityFeatureCollection,
} from '../types/atlas';

interface MapCanvasProps {
  facilities: FacilityFeatureCollection;
  energyBasins: EnergyBasinFeatureCollection;
  showEnergyBasins: boolean;
  companyColors: Record<string, string>;
  selectedFacilityId: string | null;
  onSelectFacility: (facility: FacilityFeature) => void;
}

const CARTO_POSITRON_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    'carto-positron': {
      type: 'raster',
      tiles: [
        'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
        'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
        'https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}@2x.png',
      ],
      tileSize: 256,
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    },
  },
  layers: [
    {
      id: 'carto-positron-layer',
      type: 'raster',
      source: 'carto-positron',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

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

export const MapCanvas: React.FC<MapCanvasProps> = ({
  facilities,
  energyBasins,
  showEnergyBasins,
  companyColors,
  selectedFacilityId,
  onSelectFacility,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLoadedRef = useRef<boolean>(false);

  // Conservation des features typées complètes (MapLibre sérialise les tableaux en string dans e.features)
  const facilitiesMapRef = useRef<Map<string, FacilityFeature>>(new Map());
  const onSelectFacilityRef = useRef(onSelectFacility);
  const latestFacilitiesRef = useRef(facilities);
  const latestBasinsRef = useRef(energyBasins);
  const latestShowBasinsRef = useRef(showEnergyBasins);

  onSelectFacilityRef.current = onSelectFacility;
  latestFacilitiesRef.current = facilities;
  latestBasinsRef.current = energyBasins;
  latestShowBasinsRef.current = showEnergyBasins;

  useEffect(() => {
    const lookup = new Map<string, FacilityFeature>();
    for (const feature of facilities.features) {
      lookup.set(feature.properties.facility_id, feature);
    }
    facilitiesMapRef.current = lookup;
  }, [facilities]);

  // Initialisation unique de la carte MapLibre GL JS
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: CARTO_POSITRON_STYLE,
      center: [6.5, 50.2],
      zoom: 4.1,
      minZoom: 3,
      maxZoom: 15,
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

      // Source & calques des bassins énergétiques UE (en dessous des points BITD)
      map.addSource('energy-basins', {
        type: 'geojson',
        data: latestBasinsRef.current as unknown as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: 'energy-basins-halo',
        type: 'circle',
        source: 'energy-basins',
        layout: {
          visibility: latestShowBasinsRef.current ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            3,
            16,
            6,
            34,
            10,
            68,
          ],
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
        layout: {
          visibility: latestShowBasinsRef.current ? 'visible' : 'none',
        },
        paint: {
          'circle-radius': 4,
          'circle-color': '#047857',
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 1.5,
        },
      });

      // Source & calques des usines BITD
      map.addSource('bitd-facilities', {
        type: 'geojson',
        data: latestFacilitiesRef.current as unknown as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: 'bitd-facilities-points',
        type: 'circle',
        source: 'bitd-facilities',
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            3,
            6,
            7,
            9,
            12,
            12,
          ],
          'circle-color': buildColorExpression(companyColors),
          'circle-stroke-color': '#ffffff',
          'circle-stroke-width': 2,
          'circle-opacity': 0.94,
        },
      });

      map.addLayer({
        id: 'bitd-facilities-selected',
        type: 'circle',
        source: 'bitd-facilities',
        filter: ['==', ['get', 'facility_id'], ''],
        paint: {
          'circle-radius': [
            'interpolate',
            ['linear'],
            ['zoom'],
            3,
            11,
            7,
            14,
            12,
            18,
          ],
          'circle-color': 'transparent',
          'circle-stroke-color': '#0f172a',
          'circle-stroke-width': 3,
        },
      });

      // Interactions sur les usines BITD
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
        const feat = e.features?.[0];
        const facilityId = feat?.properties?.facility_id as string | undefined;
        if (!facilityId) return;
        const fullFeature = facilitiesMapRef.current.get(facilityId);
        if (fullFeature) {
          onSelectFacilityRef.current(fullFeature);
        }
      });

      // Popup au clic sur un bassin énergétique UE (si aucun site BITD sous le curseur)
      map.on('click', 'energy-basins-halo', (e) => {
        const bitdHits = map.queryRenderedFeatures(e.point, {
          layers: ['bitd-facilities-points'],
        });
        if (bitdHits.length > 0) return;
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

  // Mise à jour instantanée (<10ms) des points BITD lors d'un changement de filtre
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const source = map.getSource('bitd-facilities') as GeoJSONSource | undefined;
    if (source) {
      source.setData(facilities as unknown as GeoJSON.FeatureCollection);
    }
  }, [facilities]);

  // Mise à jour des bassins énergétiques UE & visibilité du calque
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoadedRef.current) return;
    const source = map.getSource('energy-basins') as GeoJSONSource | undefined;
    if (source) {
      source.setData(energyBasins as unknown as GeoJSON.FeatureCollection);
    }
    const vis = showEnergyBasins ? 'visible' : 'none';
    if (map.getLayer('energy-basins-halo')) {
      map.setLayoutProperty('energy-basins-halo', 'visibility', vis);
    }
    if (map.getLayer('energy-basins-center')) {
      map.setLayoutProperty('energy-basins-center', 'visibility', vis);
    }
  }, [energyBasins, showEnergyBasins]);

  // Anneau de sélection sur l'usine active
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

  return (
    <div className="relative h-full w-full flex-1">
      <div ref={containerRef} className="h-full w-full" />

      {/* Badge flottant d'aide & légende rapide */}
      <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto rounded-lg border border-slate-200/90 bg-white/95 px-3 py-1.5 text-xs text-slate-700 shadow-sm backdrop-blur">
          <span className="font-semibold text-slate-900">
            {facilities.features.length} usine{facilities.features.length > 1 ? 's' : ''} BITD
          </span>
          <span className="mx-1.5 text-slate-300">|</span>
          <span>Cliquez sur un marqueur pour voir les productions</span>
        </div>

        {showEnergyBasins && (
          <div className="pointer-events-auto inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/95 px-3 py-1.5 text-xs font-medium text-emerald-900 shadow-sm backdrop-blur">
            <span className="h-2.5 w-2.5 rounded-full border border-emerald-600 bg-emerald-400/50" />
            <span>{energyBasins.features.length} bassins énergétiques UE superposés</span>
          </div>
        )}
      </div>
    </div>
  );
};

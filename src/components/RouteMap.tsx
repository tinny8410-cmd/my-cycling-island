import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { LngLatBoundsLike, Map as MLMap, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { config } from '@/lib/config';

// MapLibre v6 預設從主程式同一資料夾載入 worker；打包後檔名會改變，因此明確指定 Vite 輸出的網址
maplibregl.setWorkerUrl(workerUrl);
export interface MapRoute {
  id: string;
  coords: [number, number][];
  color?: string;
  highlighted?: boolean;
}

interface Props {
  routes: MapRoute[];
  showEndpoints?: boolean;
  showDirection?: boolean;
  onRouteClick?: (id: string) => void;
  className?: string;
  /** 隱私遮罩：在起終點畫出半徑（公尺）以示意將被隱藏的範圍 */
  privacyRadiusM?: number;
  interactive?: boolean;
}

const FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#efe7d6' } }],
};

function arrowImage(): ImageData {
  const s = 24;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(8, 6);
  ctx.lineTo(16, 12);
  ctx.lineTo(8, 18);
  ctx.stroke();
  return ctx.getImageData(0, 0, s, s);
}

function circle(lon: number, lat: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    out.push([lon + ((r / 111320) * Math.cos(a)) / Math.cos((lat * Math.PI) / 180), lat + (r / 110540) * Math.sin(a)]);
  }
  return out;
}

function markerEl(kind: 'start' | 'end') {
  const el = document.createElement('div');
  el.style.cssText = `width:26px;height:26px;border-radius:999px;display:grid;place-items:center;font-size:13px;font-weight:800;color:#fff;border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3);background:${kind === 'start' ? '#6c9150' : '#bf6e50'}`;
  el.textContent = kind === 'start' ? 'S' : 'F';
  el.title = kind === 'start' ? '起點' : '終點';
  return el;
}

/** 真實 GPS 路線地圖（MapLibre GL JS + OpenFreeMap 圖磚） */
export function RouteMap({ routes, showEndpoints = true, showDirection = true, onRouteClick, className = 'h-80', privacyRadiusM = 0, interactive = true }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  /** 每次樣式載入完成（含改用備援底圖）都 +1，觸發重新繪製路線 */
  const [styleVersion, setStyleVersion] = useState(0);
  const [failed, setFailed] = useState(false);
  const bound = useRef(false);
  const clickRef = useRef(onRouteClick);
  clickRef.current = onRouteClick;

  useEffect(() => {
    if (!el.current) return;
    let usedFallback = false;
    const m = new maplibregl.Map({
      container: el.current,
      style: config.mapStyleUrl,
      center: [121.53, 25.05],
      zoom: 10,
      attributionControl: { compact: true },
      interactive,
      cooperativeGestures: interactive && window.matchMedia?.('(pointer: coarse)').matches,
    });
    map.current = m;
    if (interactive) m.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    const onLoad = () => {
      if (!m.hasImage('route-arrow')) m.addImage('route-arrow', arrowImage(), { pixelRatio: 2 });
      if (config.terrainTilesUrl && !usedFallback && !m.getSource('terrain-dem')) {
        try {
          m.addSource('terrain-dem', { type: 'raster-dem', tiles: [config.terrainTilesUrl], tileSize: 256, encoding: 'terrarium', maxzoom: 14, attribution: 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/">Mapzen/AWS Open Data</a>' });
          const firstSymbol = m.getStyle().layers?.find((l) => l.type === 'symbol')?.id;
          m.addLayer({ id: 'hillshade', type: 'hillshade', source: 'terrain-dem', paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': '#6b5d48', 'hillshade-highlight-color': '#fffaf0' } }, firstSymbol);
        } catch (e) {
          console.warn('hillshade unavailable', e);
        }
      }
      setStyleVersion((v) => v + 1);
    };
    m.on('style.load', onLoad);
    m.on('error', (e) => {
      // 樣式載入失敗時（離線或圖磚服務無法連線），改用簡易底圖，仍可顯示 GPS 路線
      const msg = String((e as unknown as { error?: { message?: string } }).error?.message ?? '');
      if (!usedFallback && !m.isStyleLoaded() && /style|fetch|Failed/i.test(msg)) {
        usedFallback = true;
        setFailed(true);
        m.setStyle(FALLBACK_STYLE, { diff: false });
      }
    });
    return () => {
      markers.current.forEach((mk) => mk.remove());
      m.remove();
      map.current = null;
      bound.current = false;
    };
  }, [interactive]);

  useEffect(() => {
    const m = map.current;
    if (!m || !styleVersion) return;
    // 清除舊圖層
    for (const id of ['routes-hit', 'routes-arrows', 'routes-line', 'routes-casing', 'privacy-fill', 'privacy-line']) if (m.getLayer(id)) m.removeLayer(id);
    for (const id of ['routes', 'privacy']) if (m.getSource(id)) m.removeSource(id);
    markers.current.forEach((mk) => mk.remove());
    markers.current = [];

    const valid = routes.filter((r) => r.coords.length >= 2);
    const fc: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: valid
        .sort((a, b) => Number(!!a.highlighted) - Number(!!b.highlighted))
        .map((r) => ({ type: 'Feature', properties: { id: r.id, color: r.color ?? '#d9663f', hl: r.highlighted ? 1 : 0, dim: valid.some((x) => x.highlighted) && !r.highlighted ? 1 : 0 }, geometry: { type: 'LineString', coordinates: r.coords } })),
    };
    m.addSource('routes', { type: 'geojson', data: fc });
    m.addLayer({ id: 'routes-casing', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['case', ['==', ['get', 'hl'], 1], 9, 6], 'line-opacity': ['case', ['==', ['get', 'dim'], 1], 0.35, 0.95] } });
    m.addLayer({ id: 'routes-line', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['==', ['get', 'hl'], 1], 5, 3], 'line-opacity': ['case', ['==', ['get', 'dim'], 1], 0.4, 1] } });
    if (showDirection) {
      m.addLayer({ id: 'routes-arrows', type: 'symbol', source: 'routes', filter: valid.length > 1 ? ['==', ['get', 'hl'], 1] : ['all'], layout: { 'symbol-placement': 'line', 'symbol-spacing': 70, 'icon-image': 'route-arrow', 'icon-size': 0.8, 'icon-allow-overlap': true, 'icon-rotation-alignment': 'map' } });
    }
    if (onRouteClick) {
      m.addLayer({ id: 'routes-hit', type: 'line', source: 'routes', paint: { 'line-color': '#000', 'line-opacity': 0, 'line-width': 16 } });
      if (!bound.current) {
        bound.current = true;
        m.on('click', 'routes-hit', (e) => { const id = e.features?.[0]?.properties?.id; if (id) clickRef.current?.(String(id)); });
        m.on('mouseenter', 'routes-hit', () => { m.getCanvas().style.cursor = 'pointer'; });
        m.on('mouseleave', 'routes-hit', () => { m.getCanvas().style.cursor = ''; });
      }
    }

    const focusList = valid.filter((r) => r.highlighted).length ? valid.filter((r) => r.highlighted) : valid;
    if (showEndpoints && focusList.length === 1) {
      const c = focusList[0].coords;
      markers.current.push(new maplibregl.Marker({ element: markerEl('start') }).setLngLat(c[0]).addTo(m));
      markers.current.push(new maplibregl.Marker({ element: markerEl('end') }).setLngLat(c[c.length - 1]).addTo(m));
      if (privacyRadiusM > 0) {
        m.addSource('privacy', { type: 'geojson', data: { type: 'FeatureCollection', features: [c[0], c[c.length - 1]].map((p) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [circle(p[0], p[1], privacyRadiusM)] } })) } });
        m.addLayer({ id: 'privacy-fill', type: 'fill', source: 'privacy', paint: { 'fill-color': '#bf6e50', 'fill-opacity': 0.15 } });
        m.addLayer({ id: 'privacy-line', type: 'line', source: 'privacy', paint: { 'line-color': '#bf6e50', 'line-width': 1.5, 'line-dasharray': [2, 2] } });
      }
    }

    if (focusList.length) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const r of focusList) for (const [x, y] of r.coords) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
      m.fitBounds([[minX, minY], [maxX, maxY]] as LngLatBoundsLike, { padding: 40, duration: 700, maxZoom: 15 });
    }
  }, [routes, styleVersion, showEndpoints, showDirection, privacyRadiusM, !!onRouteClick]);

  return (
    <div className={`relative overflow-hidden rounded-3xl border border-sand-200 bg-sand-100 ${className}`}>
      <div ref={el} className="h-full w-full" />
      {failed && <div className="absolute bottom-2 left-2 rounded-full bg-white/90 px-3 py-1 text-[11px] text-ink-500 shadow">底圖暫時無法載入，僅顯示路線</div>}
    </div>
  );
}

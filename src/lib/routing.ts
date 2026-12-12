/**
 * 起訖點自動算距離：
 * - 地點搜尋：先找內建的雙北景點 / 河濱地標，再查 OpenStreetMap Nominatim。
 * - 路線計算：OpenStreetMap（FOSSGIS）自行車路線服務；連不上時退回直線距離 × 1.25 估算。
 * 兩個都是免費公開服務，沒有 API key，只在使用者按下按鈕時才呼叫（不做自動完成）。
 */
import { haversine, bboxOf, simplify, routeFingerprint } from './geo';
import { SPOTS, MILESTONE_SITES, toWorld } from './taipei';
import type { RouteInput, TrackPoint } from './types';

export interface Place {
  name: string;
  lon: number;
  lat: number;
  /** 補充說明（地址、類別） */
  detail?: string;
}

/** 常用起訖點（內建，不需網路） */
/** 雙北河濱常用點（河濱公園、橋頭、自行車道入口） */
export const RIVERSIDE_PLACES: Place[] = [
  { name: '大稻埕碼頭', lon: 121.5083, lat: 25.0563, detail: '🌊 淡水河' },
  { name: '延平河濱公園', lon: 121.5085, lat: 25.0605, detail: '🌊 淡水河' },
  { name: '迪化河濱公園', lon: 121.5115, lat: 25.0750, detail: '🌊 淡水河' },
  { name: '社子島', lon: 121.4830, lat: 25.1050, detail: '🌊 淡水河／基隆河' },
  { name: '百齡橋', lon: 121.5195, lat: 25.0890, detail: '🌊 基隆河' },
  { name: '大佳河濱公園', lon: 121.5350, lat: 25.0730, detail: '🌊 基隆河' },
  { name: '美堤河濱公園', lon: 121.5555, lat: 25.0775, detail: '🌊 基隆河' },
  { name: '彩虹河濱公園', lon: 121.5780, lat: 25.0510, detail: '🌊 基隆河' },
  { name: '關渡宮', lon: 121.4655, lat: 25.1170, detail: '🌊 淡水河' },
  { name: '關渡自然公園', lon: 121.4710, lat: 25.1190, detail: '🌊 淡水河' },
  { name: '紅樹林', lon: 121.4598, lat: 25.1546, detail: '🌊 淡水河' },
  { name: '淡水金色水岸', lon: 121.4410, lat: 25.1680, detail: '🌊 淡水河' },
  { name: '八里左岸', lon: 121.4330, lat: 25.1590, detail: '🌊 淡水河' },
  { name: '十三行博物館', lon: 121.4145, lat: 25.1570, detail: '🌊 淡水河' },
  { name: '華江雁鴨公園', lon: 121.4900, lat: 25.0365, detail: '🌊 新店溪／大漢溪' },
  { name: '雙園河濱公園', lon: 121.4930, lat: 25.0280, detail: '🌊 新店溪' },
  { name: '華中河濱公園', lon: 121.4975, lat: 25.0215, detail: '🌊 新店溪' },
  { name: '馬場町紀念公園', lon: 121.5050, lat: 25.0200, detail: '🌊 新店溪' },
  { name: '古亭河濱公園', lon: 121.5220, lat: 25.0120, detail: '🌊 新店溪' },
  { name: '新店陽光運動公園', lon: 121.5430, lat: 24.9620, detail: '🌊 新店溪' },
  { name: '碧潭吊橋', lon: 121.5372, lat: 24.9573, detail: '🌊 新店溪' },
  { name: '新月橋', lon: 121.4585, lat: 25.0350, detail: '🌊 大漢溪' },
  { name: '新北大都會公園', lon: 121.4745, lat: 25.0695, detail: '🌊 二重疏洪道' },
  { name: '道南河濱公園', lon: 121.5770, lat: 24.9890, detail: '🌊 景美溪' },
];

const dedupe = (list: Place[]) => { const seen = new Set<string>(); return list.filter((p) => (seen.has(p.name) ? false : (seen.add(p.name), true))); };

export const PRESET_PLACES: Place[] = dedupe([
  ...RIVERSIDE_PLACES,
  ...SPOTS.map((s) => ({ name: s.name, lon: s.lon, lat: s.lat, detail: `${s.emoji} 雙北景點` })),
  ...Object.values(MILESTONE_SITES).map((m) => ({ name: m.place, lon: m.lon, lat: m.lat, detail: '河濱 / 地標' })),
  { name: '台北車站', lon: 121.5170, lat: 25.0478, detail: '🚉 車站' },
  { name: '淡水捷運站', lon: 121.4453, lat: 25.1677, detail: '🚉 車站' },
  { name: '淡水老街', lon: 121.4390, lat: 25.1700, detail: '老街' },
  { name: '鶯歌陶瓷老街', lon: 121.3530, lat: 24.9530, detail: '老街' },
  { name: '北投公園', lon: 121.5080, lat: 25.1360, detail: '公園' },
  { name: '陽明山前山公園', lon: 121.5440, lat: 25.1560, detail: '山區' },
  { name: '五分山', lon: 121.7810, lat: 25.0730, detail: '山區' },
  { name: '東湖捷運站', lon: 121.6160, lat: 25.0680, detail: '🚉 車站' },
  { name: '南港展覽館', lon: 121.6170, lat: 25.0550, detail: '🚉 車站' },
]);

const norm = (s: string) => s.replace(/\s+/g, '').replace(/臺/g, '台').toLowerCase();

export function searchPresets(q: string): Place[] {
  const k = norm(q);
  if (!k) return [];
  return PRESET_PLACES.filter((p) => norm(p.name).includes(k) || k.includes(norm(p.name))).slice(0, 6);
}

/** 地點搜尋：內建地點 + OpenStreetMap Nominatim（限台灣、偏好雙北） */
export async function searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]> {
  const local = searchPresets(q);
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({
    q, format: 'jsonv2', countrycodes: 'tw', 'accept-language': 'zh-TW', limit: '6',
    viewbox: '121.25,25.32,122.02,24.78', bounded: '0',
  }).toString();
  let remote: Place[] = [];
  try {
    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = (await res.json()) as { name?: string; display_name: string; lon: string; lat: string }[];
      remote = data.map((d) => {
        const parts = d.display_name.split(',').map((s) => s.trim());
        return { name: d.name || parts[0], lon: Number(d.lon), lat: Number(d.lat), detail: parts.slice(1, 4).join(', ') };
      });
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    if (!local.length) throw new Error('無法連線到地點搜尋服務，請檢查網路，或從常用地點中選擇');
  }
  const seen = new Set(local.map((p) => norm(p.name)));
  return [...local, ...remote.filter((p) => !seen.has(norm(p.name)))].slice(0, 8);
}

export interface PlannedRoute {
  /** 公里 */
  distance_km: number;
  /** [lon, lat] */
  coords: [number, number][];
  /** 'river' = BRouter 自行車道優先；'osm' = 一般自行車路網；'straight' = 連線失敗時的直線估算 */
  method: 'river' | 'osm' | 'straight';
  /** 累積爬升（公尺），只有 BRouter 會提供 */
  ascent_m?: number | null;
}

/**
 * 依序經過所有點的自行車路線。
 * riverside = true：先用 BRouter「trekking」設定檔，並開啟 consider_river（偏好靠近河川、湖泊的路）與 avoid_unsafe（避開沒有自行車標記的道路），雙北河濱車道會被優先選用；
 * 失敗或 riverside = false 時用 OSRM 自行車路線；都失敗才用直線估算。
 */
export async function planBikeRoute(points: Place[], signal?: AbortSignal, riverside = true): Promise<PlannedRoute> {
  if (points.length < 2) throw new Error('至少需要起點與終點');
  if (riverside) {
    try {
      return await brouter(points, signal);
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e;
    }
  }
  try {
    return await osrm(points, signal);
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    return straightLine(points);
  }
}

async function brouter(points: Place[], signal?: AbortSignal): Promise<PlannedRoute> {
  const lonlats = points.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join('|');
  const res = await fetch(`https://brouter.de/brouter?lonlats=${lonlats}&profile=trekking&alternativeidx=0&format=geojson&profile:consider_river=1&profile:avoid_unsafe=1`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { features?: { properties: Record<string, string>; geometry: { coordinates: number[][] } }[] };
  const f = data.features?.[0];
  const len = Number(f?.properties['track-length']);
  if (!f || !(len > 0)) throw new Error('no route');
  const asc = Number(f.properties['filtered ascend']);
  return { distance_km: len / 1000, coords: f.geometry.coordinates.map((c) => [c[0], c[1]]), method: 'river', ascent_m: Number.isFinite(asc) ? Math.round(asc) : null };
}

async function osrm(points: Place[], signal?: AbortSignal): Promise<PlannedRoute> {
  const path = points.map((p) => `${p.lon.toFixed(6)},${p.lat.toFixed(6)}`).join(';');
  const res = await fetch(`https://routing.openstreetmap.de/routed-bike/route/v1/bike/${path}?overview=full&geometries=geojson&steps=false`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { code: string; routes?: { distance: number; geometry: { coordinates: [number, number][] } }[] };
  const r = data.routes?.[0];
  if (data.code !== 'Ok' || !r) throw new Error(data.code);
  return { distance_km: r.distance / 1000, coords: r.geometry.coordinates, method: 'osm' };
}

/** 退回方案：直線距離 × 1.25（道路彎曲係數） */
export function straightLine(points: Place[]): PlannedRoute {
  let m = 0;
  for (let i = 1; i < points.length; i++) m += haversine(points[i - 1].lon, points[i - 1].lat, points[i].lon, points[i].lat);
  return { distance_km: (m / 1000) * 1.25, coords: points.map((p) => [p.lon, p.lat]), method: 'straight' };
}

/** 規劃路線 → 可存進資料庫的路線（島嶼與地圖會畫出來） */
export function plannedToRouteInput(p: PlannedRoute): RouteInput {
  const coords = p.coords.map(([x, y]) => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6] as [number, number]);
  const points: TrackPoint[] = coords.map(([x, y]) => [x, y, null, null]);
  return { points, preview: simplify(coords, 300), bbox: bboxOf(coords), fingerprint: `plan:${routeFingerprint(points)}`, gpx_filename: null, gpx_raw: null };
}

/** 路線經過的雙北行政區（依經過順序） */
export async function districtsAlong(coords: [number, number][]): Promise<string[]> {
  const { districtAt } = await import('@/island/geo');
  const out: string[] = [];
  const add = (lon: number, lat: number) => {
    const [x, z] = toWorld(lon, lat);
    const d = districtAt(x, z);
    if (d && !out.includes(d)) out.push(d);
  };
  for (let i = 0; i < coords.length; i++) {
    add(coords[i][0], coords[i][1]);
    if (i > 0) {
      // 長線段中間補點，避免直線估算時漏掉經過的區
      const [ax, ay] = coords[i - 1], [bx, by] = coords[i];
      const n = Math.floor(haversine(ax, ay, bx, by) / 400);
      for (let k = 1; k < n; k++) add(ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n);
    }
  }
  return out;
}

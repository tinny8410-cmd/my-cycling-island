import type { TrackPoint } from './types';
import { bboxOf, cumulativeDistance, haversine, routeFingerprint, simplify } from './geo';
import { round, toLocalDateTime } from './format';

export class GpxError extends Error {}

export interface GpxStats {
  distance_km: number;
  /** 總經過時間（第一點到最後一點） */
  duration_sec: number | null;
  moving_time_sec: number | null;
  avg_speed_kmh: number | null;
  max_speed_kmh: number | null;
  elevation_gain_m: number | null;
  elevation_loss_m: number | null;
  min_ele_m: number | null;
  max_ele_m: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  start: { lon: number; lat: number };
  end: { lon: number; lat: number };
  start_date: string | null;
  start_time: string | null;
  has_time: boolean;
  has_elevation: boolean;
  point_count: number;
}

export interface ParsedGpx {
  name: string | null;
  points: TrackPoint[];
  stats: GpxStats;
  preview: [number, number][];
  bbox: [number, number, number, number];
  fingerprint: string;
  warnings: string[];
}

export const MAX_GPX_BYTES = 30 * 1024 * 1024;

/** 解析 GPX 文字，失敗時丟出 GpxError（中文訊息） */
export function parseGpx(text: string): ParsedGpx {
  if (!text || !text.trim()) throw new GpxError('檔案是空的。');
  if (!/<gpx[\s>]/i.test(text.slice(0, 4000))) throw new GpxError('這不是有效的 GPX 檔案（找不到 <gpx> 標籤）。');

  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new GpxError('GPX 檔案格式損毀，無法解析 XML。');

  const warnings: string[] = [];
  const byLocal = (el: Element | Document, name: string) =>
    Array.from(el.getElementsByTagNameNS('*', name)).concat(
      el.getElementsByTagNameNS('*', name).length ? [] : Array.from(el.getElementsByTagName(name)),
    );

  let ptEls = byLocal(doc, 'trkpt');
  if (!ptEls.length) {
    ptEls = byLocal(doc, 'rtept');
    if (ptEls.length) warnings.push('此 GPX 只有規劃路線（rtept），沒有實際記錄的時間資料。');
  }
  if (!ptEls.length) throw new GpxError('GPX 中沒有任何軌跡點（trkpt / rtept）。');

  const points: TrackPoint[] = [];
  const hrs: number[] = [];
  let invalid = 0;
  for (const el of ptEls) {
    const lat = parseFloat(el.getAttribute('lat') ?? '');
    const lon = parseFloat(el.getAttribute('lon') ?? '');
    if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || (lat === 0 && lon === 0)) {
      invalid++;
      continue;
    }
    const eleText = childText(el, 'ele');
    const ele = eleText != null && isFinite(parseFloat(eleText)) ? parseFloat(eleText) : null;
    const timeText = childText(el, 'time');
    const t = timeText ? Date.parse(timeText) : NaN;
    const hrText = childText(el, 'hr');
    if (hrText && isFinite(parseFloat(hrText))) hrs.push(parseFloat(hrText));
    points.push([round6(lon), round6(lat), ele == null ? null : Math.round(ele * 10) / 10, isFinite(t) ? t : null]);
  }
  if (invalid) warnings.push(`略過 ${invalid} 個座標無效的點。`);
  if (points.length < 2) throw new GpxError('有效軌跡點少於 2 個，無法建立路線。');

  // 若時間有倒退，視為不可信的時間資料
  const timed = points.filter((p) => p[3] != null);
  if (timed.length && timed.length < points.length * 0.9) warnings.push('部分軌跡點缺少時間，時間相關數據可能不完整。');

  const nameEl = byLocal(doc, 'trk')[0] ?? byLocal(doc, 'metadata')[0] ?? byLocal(doc, 'rte')[0];
  const name = nameEl ? childText(nameEl, 'name') : null;

  const stats = computeTrackStats(points, hrs);
  if (!stats.has_time) warnings.push('GPX 沒有時間資料，請手動輸入騎乘時間。');
  if (!stats.has_elevation) warnings.push('GPX 沒有高度資料，請手動輸入爬升高度（選填）。');

  const coords = points.map((p) => [p[0], p[1]] as [number, number]);
  return {
    name: name?.trim() || null,
    points,
    stats,
    preview: simplify(coords, 300),
    bbox: bboxOf(coords),
    fingerprint: routeFingerprint(points),
    warnings,
  };
}

function childText(el: Element, name: string): string | null {
  for (const c of Array.from(el.getElementsByTagName('*'))) {
    if (c.localName === name) return c.textContent;
  }
  return null;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** 由軌跡點計算騎乘數據 */
export function computeTrackStats(points: TrackPoint[], hrs: number[] = []): GpxStats {
  const cum = cumulativeDistance(points);
  const distM = cum[cum.length - 1];

  // ---- 時間 / 移動時間 / 速度 ----
  const times = points.map((p) => p[3]);
  const hasTime = times.filter((t) => t != null).length >= 2;
  let duration: number | null = null;
  let moving = 0;
  let maxSpeed = 0;
  if (hasTime) {
    const tFirst = times.find((t) => t != null)!;
    const tLast = [...times].reverse().find((t) => t != null)!;
    duration = Math.max(0, (tLast - tFirst) / 1000);
    let prev = -1;
    for (let i = 0; i < points.length; i++) {
      if (times[i] == null) continue;
      if (prev >= 0) {
        const dt = (times[i]! - times[prev]!) / 1000;
        const dd = cum[i] - cum[prev];
        // 停留判斷：速度 < 2 km/h 或間隔 > 5 分鐘不計入移動時間
        if (dt > 0 && dt <= 300 && (dd / dt) * 3.6 >= 2) moving += dt;
      }
      prev = i;
    }
    // 最高速度：使用 ≥ 10 秒滑動視窗，避免 GPS 跳點造成極端值
    const idx = points.map((_, i) => i).filter((i) => times[i] != null);
    let k = 0;
    for (let n = 1; n < idx.length; n++) {
      const ti = times[idx[n]]!;
      while (k + 1 < n && (ti - times[idx[k + 1]]!) / 1000 >= 10) k++;
      const dt = (ti - times[idx[k]]!) / 1000;
      if (dt < 10 || dt > 60) continue;
      const v = ((cum[idx[n]] - cum[idx[k]]) / dt) * 3.6;
      if (v > maxSpeed && v < 120) maxSpeed = v;
    }
  }

  // ---- 高度：平滑後以門檻累積，降低 GPS 雜訊 ----
  const eles = points.map((p) => p[2]);
  const hasEle = eles.filter((e) => e != null).length >= 2;
  let gain: number | null = null, loss: number | null = null, minE: number | null = null, maxE: number | null = null;
  if (hasEle) {
    const filled = fillNulls(eles);
    const smooth = filled.map((_, i) => {
      let s = 0, n = 0;
      for (let k = Math.max(0, i - 2); k <= Math.min(filled.length - 1, i + 2); k++) { s += filled[k]; n++; }
      return s / n;
    });
    gain = 0; loss = 0;
    let ref = smooth[0];
    const TH = 3;
    for (const e of smooth) {
      if (e - ref >= TH) { gain += e - ref; ref = e; }
      else if (ref - e >= TH) { loss += ref - e; ref = e; }
    }
    minE = Math.min(...filled);
    maxE = Math.max(...filled);
  }

  const movingSec = hasTime ? Math.round(moving) : null;
  const avg = movingSec && movingSec > 0 ? (distM / 1000) / (movingSec / 3600) : duration && duration > 0 ? (distM / 1000) / (duration / 3600) : null;

  const start = points[0], end = points[points.length - 1];
  const firstTime = times.find((t) => t != null) ?? null;
  const dt = firstTime != null ? toLocalDateTime(firstTime) : null;

  return {
    distance_km: round(distM / 1000, 2),
    duration_sec: duration != null ? Math.round(duration) : null,
    moving_time_sec: movingSec,
    avg_speed_kmh: avg != null ? round(avg, 1) : null,
    max_speed_kmh: hasTime && maxSpeed > 0 ? round(maxSpeed, 1) : null,
    elevation_gain_m: gain != null ? Math.round(gain) : null,
    elevation_loss_m: loss != null ? Math.round(loss) : null,
    min_ele_m: minE != null ? Math.round(minE) : null,
    max_ele_m: maxE != null ? Math.round(maxE) : null,
    avg_hr: hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null,
    max_hr: hrs.length ? Math.round(Math.max(...hrs)) : null,
    start: { lon: start[0], lat: start[1] },
    end: { lon: end[0], lat: end[1] },
    start_date: dt?.date ?? null,
    start_time: dt?.time ?? null,
    has_time: hasTime,
    has_elevation: hasEle,
    point_count: points.length,
  };
}

function fillNulls(arr: (number | null)[]): number[] {
  const out: number[] = [];
  let last = arr.find((v) => v != null) ?? 0;
  for (const v of arr) { if (v != null) last = v; out.push(last); }
  return out;
}

/** 高度剖面資料（供圖表使用，最多 400 點） */
export function elevationProfile(points: TrackPoint[], max = 400): { km: number; ele: number }[] {
  if (!points.some((p) => p[2] != null)) return [];
  const cum = cumulativeDistance(points);
  const step = Math.max(1, Math.ceil(points.length / max));
  const out: { km: number; ele: number }[] = [];
  for (let i = 0; i < points.length; i += step) {
    if (points[i][2] != null) out.push({ km: round(cum[i] / 1000, 2), ele: Math.round(points[i][2]!) });
  }
  return out;
}

/** 判斷兩次匯入是否可能是同一趟騎乘 */
export function looksLikeSameRide(
  a: { start: { lon: number; lat: number }; distance_km: number; startMs: number | null },
  b: { start: [number, number]; distance_km: number; startMs: number | null },
): boolean {
  const near = haversine(a.start.lon, a.start.lat, b.start[0], b.start[1]) < 200;
  const distClose = Math.abs(a.distance_km - b.distance_km) <= Math.max(0.3, a.distance_km * 0.03);
  const timeClose = a.startMs != null && b.startMs != null ? Math.abs(a.startMs - b.startMs) < 5 * 60_000 : false;
  return near && distClose && timeClose;
}

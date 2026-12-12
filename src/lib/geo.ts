import type { TrackPoint } from './types';

const R = 6371008.8;
const toRad = (d: number) => (d * Math.PI) / 180;

/** 兩點大圓距離（公尺） */
export function haversine(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function bboxOf(coords: [number, number][]): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of coords) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

/** 累積距離（公尺），與點數相同長度 */
export function cumulativeDistance(pts: { 0: number; 1: number }[]): number[] {
  const out = [0];
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + haversine(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
  return out;
}

/** Douglas–Peucker 簡化（以近似平面公尺計算） */
export function simplify(coords: [number, number][], maxPoints = 300): [number, number][] {
  if (coords.length <= maxPoints) return coords.map(([x, y]) => [round6(x), round6(y)]);
  const lat0 = toRad(coords[0][1]);
  const proj = coords.map(([x, y]) => [toRad(x) * R * Math.cos(lat0), toRad(y) * R] as [number, number]);
  let tol = 2;
  let keep: boolean[] = [];
  for (let iter = 0; iter < 20; iter++) {
    keep = dp(proj, tol);
    const n = keep.filter(Boolean).length;
    if (n <= maxPoints) break;
    tol *= 1.6;
  }
  return coords.filter((_, i) => keep[i]).map(([x, y]) => [round6(x), round6(y)]);
}

function dp(p: [number, number][], tol: number): boolean[] {
  const keep = new Array(p.length).fill(false);
  keep[0] = keep[p.length - 1] = true;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let maxD = 0, idx = -1;
    const [ax, ay] = p[a], [bx, by] = p[b];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const t = Math.max(0, Math.min(1, ((p[i][0] - ax) * dx + (p[i][1] - ay) * dy) / len2));
      const d = Math.hypot(p[i][0] - (ax + t * dx), p[i][1] - (ay + t * dy));
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > tol && idx > 0) {
      keep[idx] = true;
      stack.push([a, idx], [idx, b]);
    }
  }
  return keep;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * 隱私保護：移除起點與終點附近 radius 公尺內的軌跡點。
 * 從起點往後裁到第一個「離起點超過 radius」的點；終點同理。
 */
export function trimEndpoints<T extends { 0: number; 1: number }>(pts: T[], radiusM: number): T[] {
  if (radiusM <= 0 || pts.length < 3) return pts.slice();
  const [sx, sy] = [pts[0][0], pts[0][1]];
  const [ex, ey] = [pts[pts.length - 1][0], pts[pts.length - 1][1]];
  let i = 0;
  while (i < pts.length && (haversine(sx, sy, pts[i][0], pts[i][1]) < radiusM || haversine(ex, ey, pts[i][0], pts[i][1]) < radiusM)) i++;
  let j = pts.length - 1;
  while (j > i && (haversine(ex, ey, pts[j][0], pts[j][1]) < radiusM || haversine(sx, sy, pts[j][0], pts[j][1]) < radiusM)) j--;
  if (j - i < 1) return [];
  return pts.slice(i, j + 1);
}

/** 簡單穩定雜湊（FNV-1a 32-bit ×2）用於 GPX 重複偵測 */
export function hashString(s: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619);
    h2 = Math.imul(h2 ^ c, 2246822519) ^ (h2 >>> 13);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export function routeFingerprint(points: TrackPoint[]): string {
  const n = points.length;
  const sample: string[] = [String(n)];
  const step = Math.max(1, Math.floor(n / 24));
  for (let i = 0; i < n; i += step) {
    const p = points[i];
    sample.push(`${p[0].toFixed(5)},${p[1].toFixed(5)},${p[3] ?? ''}`);
  }
  const last = points[n - 1];
  if (last) sample.push(`${last[0].toFixed(5)},${last[1].toFixed(5)},${last[3] ?? ''}`);
  return hashString(sample.join('|'));
}

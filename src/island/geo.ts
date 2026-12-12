// 台灣地形網格的執行期工具：解碼、高度查詢、行政區查詢。不依賴 three.js。
import { DISTRICTS, DISTRICT_IDS_B64, HEIGHTS_B64, XS, ZS } from './taiwanData';
import { toWorld } from '@/lib/taipei';

export { DISTRICTS, TAIWAN_OUTLINE, XS, ZS } from './taiwanData';
export const NX = XS.length;
export const NZ = ZS.length;

function decode(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
/** 高度碼（0 = 海） */
export const HCODE = decode(HEIGHTS_B64);
/** 行政區碼（DISTRICTS 索引 + 1；0 = 雙北以外） */
export const DCODE = decode(DISTRICT_IDS_B64);

export const meters = (code: number) => (code ? ((code - 1) / 254) ** 2 * 4000 : -40);
/** 公尺 → 世界高度（垂直誇張，讓雙北的山也看得出起伏） */
export const yOfMeters = (h: number) => 0.25 + 0.006 * Math.pow(Math.max(0, h), 0.9);
export const SEA_FLOOR = -0.9;

/** 每個網格點的世界高度 */
export const VY = (() => {
  const a = new Float32Array(NX * NZ);
  for (let k = 0; k < a.length; k++) a[k] = HCODE[k] ? yOfMeters(meters(HCODE[k])) : SEA_FLOOR;
  return a;
})();

/** 每格使用哪一條對角線切成兩個三角形（交錯，避免一致的方向紋路） */
export const splitAD = (i: number, j: number) => (i + j) % 2 === 0;

function locate(arr: number[], v: number) {
  if (v <= arr[0]) return 0;
  if (v >= arr[arr.length - 1]) return arr.length - 2;
  let lo = 0, hi = arr.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= v) lo = mid; else hi = mid;
  }
  return lo;
}

/** 世界座標 (x, z) 的地表高度：與網格三角面完全一致，所以畫在地表上的線不會穿模 */
export function surfaceY(x: number, z: number) {
  const i = locate(XS, x), j = locate(ZS, z);
  const u = Math.min(1, Math.max(0, (x - XS[i]) / (XS[i + 1] - XS[i])));
  const v = Math.min(1, Math.max(0, (z - ZS[j]) / (ZS[j + 1] - ZS[j])));
  const ya = VY[j * NX + i], yb = VY[j * NX + i + 1], yc = VY[(j + 1) * NX + i], yd = VY[(j + 1) * NX + i + 1];
  if (splitAD(i, j)) return u >= v ? ya + u * (yb - ya) + v * (yd - yb) : ya + v * (yc - ya) + u * (yd - yc);
  return u + v <= 1 ? ya + u * (yb - ya) + v * (yc - ya) : yd + (1 - u) * (yc - yd) + (1 - v) * (yb - yd);
}
/** 地表高度（海面以上） */
export const groundY = (x: number, z: number) => Math.max(0, surfaceY(x, z));

/** 最接近的網格點 */
export function nearestVertex(x: number, z: number) {
  const i = locate(XS, x), j = locate(ZS, z);
  const ii = x - XS[i] > XS[i + 1] - x ? i + 1 : i;
  const jj = z - ZS[j] > ZS[j + 1] - z ? j + 1 : j;
  return jj * NX + ii;
}

/** 世界座標所在的雙北行政區名稱（雙北以外回傳 null） */
export function districtAt(x: number, z: number): string | null {
  const d = DCODE[nearestVertex(x, z)];
  return d ? DISTRICTS[d - 1].name : null;
}

export const DISTRICT_BY_NAME = Object.fromEntries(DISTRICTS.map((d, i) => [d.name, { ...d, index: i }]));

export const lonLatY = (lon: number, lat: number, lift = 0): [number, number, number] => {
  const [x, z] = toWorld(lon, lat);
  return [x, groundY(x, z) + lift, z];
};

/** 雙北範圍（世界座標），用於鏡頭與 2D 地圖 */
export const NORTH_BOUNDS = (() => {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const dist of DISTRICTS) for (const r of dist.rings) for (let k = 0; k < r.length; k += 2) {
    a = Math.min(a, r[k]); c = Math.max(c, r[k]); b = Math.min(b, r[k + 1]); d = Math.max(d, r[k + 1]);
  }
  return { minX: a, minZ: b, maxX: c, maxZ: d };
})();

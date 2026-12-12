// 產生 src/island/taiwanData.ts：台灣島的低多邊形地形網格 + 雙北行政區資料。
// 資料來源：
//   - 行政區界：內政部「鄉鎮市區界線(TWD97經緯度)」，經 taiwan-atlas 套件轉為 TopoJSON（政府資料開放授權條款第 1 版）
//   - 高度：AWS Open Data「Terrain Tiles」（Mapzen terrarium 格式，含 SRTM 等來源）
// 用法：node scripts/build-taiwan-map.mjs   （需要網路下載約 40 張地形圖磚，結果會快取在 node_modules/.cache）
import { createRequire } from 'node:module';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const topo = require('topojson-client');
const { PNG } = require('pngjs');
const towns = require('taiwan-atlas/towns-10t.json');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, 'node_modules/.cache/terrain');
mkdirSync(CACHE, { recursive: true });

// ---- 投影：以台北為中心的等距圓柱投影，1 單位 = 1 km ----
const C_LON = 121.53, C_LAT = 25.05;
const KX = 111.32 * Math.cos((C_LAT * Math.PI) / 180), KZ = 110.95;
const toX = (lon) => (lon - C_LON) * KX;
const toZ = (lat) => -(lat - C_LAT) * KZ;
const toLon = (x) => x / KX + C_LON;
const toLat = (z) => -z / KZ + C_LAT;

// ---- 網格：台北附近格子細（約 0.45 km），越遠越粗（最多 2.4 km） ----
const S0 = 0.45, G = 0.035, SMAX = 2.4;
function axis(min, max) {
  const out = [0];
  let p = 0;
  while (p < max) { p += Math.min(SMAX, S0 + G * Math.abs(p)); out.push(+p.toFixed(3)); }
  p = 0;
  while (p > min) { p -= Math.min(SMAX, S0 + G * Math.abs(p)); out.unshift(+p.toFixed(3)); }
  return out;
}
const XS = axis(toX(119.98), toX(122.02));
const ZS = axis(toZ(25.33), toZ(21.87)); // z 往南為正
console.log(`grid ${XS.length} x ${ZS.length} = ${XS.length * ZS.length} vertices`);

// ---- 地形圖磚 ----
const lon2tile = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const lat2tile = (lat, z) => ((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z;
const tiles = new Map();
async function tile(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (tiles.has(key)) return tiles.get(key);
  const file = join(CACHE, `${z}-${x}-${y}.png`);
  if (!existsSync(file)) {
    const res = await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${key}.png`);
    if (!res.ok) throw new Error(`tile ${key}: ${res.status}`);
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  const png = PNG.sync.read(readFileSync(file));
  tiles.set(key, png);
  return png;
}
async function preload(z, lon0, lon1, lat0, lat1) {
  for (let x = Math.floor(lon2tile(lon0, z)); x <= Math.floor(lon2tile(lon1, z)); x++)
    for (let y = Math.floor(lat2tile(lat1, z)); y <= Math.floor(lat2tile(lat0, z)); y++) await tile(z, x, y);
}
function elev(lon, lat, z) {
  const fx = lon2tile(lon, z), fy = lat2tile(lat, z);
  const tx = Math.floor(fx), ty = Math.floor(fy);
  const png = tiles.get(`${z}/${tx}/${ty}`);
  if (!png) return null;
  const px = Math.min(255, Math.floor((fx - tx) * 256)), py = Math.min(255, Math.floor((fy - ty) * 256));
  const i = (py * 256 + px) * 4;
  return png.data[i] * 256 + png.data[i + 1] + png.data[i + 2] / 256 - 32768;
}
const NORTH = { lon0: 121.25, lon1: 122.05, lat0: 24.65, lat1: 25.33 };
await preload(9, 119.98, 122.02, 21.87, 25.33);
await preload(10, NORTH.lon0, NORTH.lon1, NORTH.lat0, NORTH.lat1);
console.log(`tiles loaded: ${tiles.size}`);

// ---- 幾何工具 ----
function ringContains(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function polysOf(geom) { return geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates; }
function bboxOf(polys) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of polys) for (const [x, y] of p[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [a, b, c, d];
}
function contains(shape, lon, lat) {
  const [a, b, c, d] = shape.bbox;
  if (lon < a || lon > c || lat < b || lat > d) return false;
  for (const p of shape.polys) {
    if (!ringContains(p[0], lon, lat)) continue;
    if (p.slice(1).some((h) => ringContains(h, lon, lat))) continue;
    return true;
  }
  return false;
}
/** 封閉多邊形：頭尾相同會讓 Douglas–Peucker 退化，所以從中間切成兩半各自簡化 */
function simplifyRing(ring, tol) {
  const m = Math.floor(ring.length / 2);
  if (ring.length < 8) return ring;
  return [...simplify(ring.slice(0, m + 1), tol).slice(0, -1), ...simplify(ring.slice(m), tol)];
}
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [s, e] = st.pop();
    let md = 0, mi = -1;
    const [ax, ay] = pts[s], [bx, by] = pts[e];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-12;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol) { keep[mi] = 1; st.push([s, mi], [mi, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// ---- 台灣本島（含鄰近小島）陸地 ----
const nation = topo.feature(towns, towns.objects.nation);
const nationGeom = nation.type === 'FeatureCollection' ? nation.features[0].geometry : nation.geometry;
const landPolys = polysOf(nationGeom).filter((p) => {
  const [a, b, c, d] = bboxOf([p]);
  return a > 119.95 && c < 122.03 && b > 21.85 && d < 25.34; // 排除澎湖、金門、馬祖與遠方離島
});
const land = { polys: landPolys, bbox: bboxOf(landPolys) };

// ---- 雙北行政區 ----
const CITY = { 台北市: '臺北市', 臺北市: '臺北市', 新北市: '新北市' };
const feats = topo.feature(towns, towns.objects.towns).features.filter((f) => CITY[f.properties.COUNTYNAME]);
const districts = feats.map((f) => {
  const polys = polysOf(f.geometry);
  return { name: f.properties.TOWNNAME, city: CITY[f.properties.COUNTYNAME], polys, bbox: bboxOf(polys) };
});
// 依城市、名稱排序，讓 id 穩定
districts.sort((a, b) => (a.city === b.city ? a.name.localeCompare(b.name, 'zh-Hant') : a.city === '臺北市' ? -1 : 1));
if (districts.length !== 41) throw new Error(`expected 41 districts, got ${districts.length}`);

// ---- 取樣 ----
const NX = XS.length, NZ = ZS.length;
const H = new Uint8Array(NX * NZ);
const D = new Uint8Array(NX * NZ);
const sums = districts.map(() => ({ x: 0, z: 0, n: 0 }));
const enc = (h) => 1 + Math.round(Math.sqrt(Math.min(4000, Math.max(0, h)) / 4000) * 254);
for (let j = 0; j < NZ; j++) {
  for (let i = 0; i < NX; i++) {
    const x = XS[i], z = ZS[j];
    const lon = toLon(x), lat = toLat(z);
    const k = j * NX + i;
    if (!contains(land, lon, lat)) continue;
    const sx = ((XS[Math.min(NX - 1, i + 1)] - XS[Math.max(0, i - 1)]) / 2), sz = ((ZS[Math.min(NZ - 1, j + 1)] - ZS[Math.max(0, j - 1)]) / 2);
    const north = lon > NORTH.lon0 && lon < NORTH.lon1 && lat > NORTH.lat0 && lat < NORTH.lat1;
    let sum = 0, n = 0, max = -Infinity;
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const e = elev(toLon(x + (a / 4) * sx), toLat(z + (b / 4) * sz), north ? 10 : 9) ?? elev(toLon(x + (a / 4) * sx), toLat(z + (b / 4) * sz), 9);
      if (e == null) continue;
      sum += e; n++; max = Math.max(max, e);
    }
    const h = n ? 0.55 * (sum / n) + 0.45 * max : 0;
    H[k] = enc(Math.max(2, h));
    for (let d = 0; d < districts.length; d++) {
      if (contains(districts[d], lon, lat)) { D[k] = d + 1; sums[d].x += x; sums[d].z += z; sums[d].n++; break; }
    }
  }
}

// ---- 輸出 ----
const r2 = (v) => Math.round(v * 100) / 100;
const distOut = districts.map((d, i) => {
  // 標籤位置：該區網格點平均；若沒有網格點（極小區）則用外框中心
  const s = sums[i];
  const label = s.n ? [r2(s.x / s.n), r2(s.z / s.n)] : [r2(toX((d.bbox[0] + d.bbox[2]) / 2)), r2(toZ((d.bbox[1] + d.bbox[3]) / 2))];
  const rings = d.polys
    .map((p) => simplifyRing(p[0], 0.0012))
    .filter((r) => r.length >= 4)
    .map((r) => r.flatMap(([lon, lat]) => [r2(toX(lon)), r2(toZ(lat))]));
  return { name: d.name, city: d.city, label, rings };
});
const mainland = landPolys.reduce((a, p) => (p[0].length > a[0].length ? p : a));
const outline = simplifyRing(mainland[0], 0.006).flatMap(([lon, lat]) => [Math.round(toX(lon) * 10) / 10, Math.round(toZ(lat) * 10) / 10]);

const out = `// 由 scripts/build-taiwan-map.mjs 產生，請勿手動修改。
// 行政區界：內政部國土測繪中心「鄉鎮市區界線」（政府資料開放授權條款第 1 版），經 taiwan-atlas 轉換。
// 高度：AWS Open Data Terrain Tiles（Mapzen terrarium）。
/* eslint-disable */
export const PROJ = { lon: ${C_LON}, lat: ${C_LAT}, kx: ${KX}, kz: ${KZ} };
export const XS = ${JSON.stringify(XS)};
export const ZS = ${JSON.stringify(ZS)};
/** 每個網格點的高度碼：0 = 海，其餘 h = ((code-1)/254)^2 * 4000 公尺 */
export const HEIGHTS_B64 = '${Buffer.from(H).toString('base64')}';
/** 每個網格點所屬的雙北行政區（DISTRICTS 索引 + 1；0 = 雙北以外） */
export const DISTRICT_IDS_B64 = '${Buffer.from(D).toString('base64')}';
export interface DistrictShape { name: string; city: '臺北市' | '新北市'; label: [number, number]; rings: number[][] }
export const DISTRICTS: DistrictShape[] = ${JSON.stringify(distOut)};
/** 台灣本島外框（簡化，世界座標 x,z 交錯），用於 2D 小地圖 */
export const TAIWAN_OUTLINE = ${JSON.stringify(outline)};
`;
const dest = join(ROOT, 'src/island/taiwanData.ts');
writeFileSync(dest, out);
console.log(`wrote ${dest} (${(out.length / 1024).toFixed(0)} KB), land vertices ${H.filter(Boolean).length}, 雙北 vertices ${D.filter(Boolean).length}`);

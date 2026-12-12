// 雙北的真實地理資料（不含 three.js，可在任何頁面使用）。
// 座標為 WGS84 [經度, 緯度]；島嶼世界座標以台北為中心，1 單位 = 1 公里。
import type { LandmarkId } from './types';

export const PROJ = { lon: 121.53, lat: 25.05, kx: 111.32 * Math.cos((25.05 * Math.PI) / 180), kz: 110.95 };
export const toWorld = (lon: number, lat: number): [number, number] => [(lon - PROJ.lon) * PROJ.kx, -(lat - PROJ.lat) * PROJ.kz];

export type SpotModel =
  | 'tower' | 'palace' | 'pier' | 'archBridge' | 'loverBridge' | 'peak' | 'summit' | 'gondola' | 'suspension'
  | 'waterfall' | 'tea' | 'lanterns' | 'oldStreet' | 'beach' | 'queenRock' | 'temple' | 'ducks'
  | 'crescentBridge' | 'fju' | 'nccu';

export interface Spot {
  id: string;
  name: string;
  emoji: string;
  /** 在這些行政區騎過就會解鎖（名稱需與 AREA_PRESETS 相同） */
  districts: string[];
  lon: number;
  lat: number;
  model: SpotModel;
  color?: string;
  /** 模型朝向（弧度）；橋要橫跨河面 */
  rot?: number;
  description: string;
}

/** 雙北真實景點：在所屬行政區留下騎乘紀錄就會解鎖 */
export const SPOTS: Spot[] = [
  { id: 'taipei101', name: '台北101', emoji: '🏙️', districts: ['信義區'], lon: 121.5645, lat: 25.034, model: 'tower', description: '信義區的天際線地標，騎在基隆河濱或象山腳下都看得到。' },
  { id: 'grand_hotel', name: '圓山大飯店', emoji: '🏯', districts: ['中山區'], lon: 121.5262, lat: 25.0786, model: 'palace', description: '紅柱金瓦的宮殿式建築，基隆河畔最醒目的地標。' },
  { id: 'dadaocheng', name: '大稻埕碼頭', emoji: '⛵', districts: ['大同區'], lon: 121.5083, lat: 25.0563, model: 'pier', description: '河濱車道的熱門起點，傍晚的夕陽與貨櫃市集。' },
  { id: 'rainbow_bridge', name: '彩虹橋', emoji: '🌈', districts: ['松山區', '內湖區'], lon: 121.5757, lat: 25.0522, model: 'archBridge', color: '#d9679b', rot: 0.6, description: '連接饒河街與內湖的拱橋，夜晚會點燈。' },
  { id: 'guandu_bridge', name: '關渡大橋', emoji: '🌉', districts: ['北投區', '八里區'], lon: 121.4587, lat: 25.1175, model: 'archBridge', color: '#d84a3a', rot: 0.8, description: '橫跨淡水河口的紅色拱橋，河濱車道往淡水、八里的必經之地。' },
  { id: 'tamsui_wharf', name: '淡水漁人碼頭', emoji: '🌅', districts: ['淡水區'], lon: 121.4235, lat: 25.183, model: 'loverBridge', description: '情人橋與夕陽，北部單車族的經典終點。' },
  { id: 'qixing', name: '七星山', emoji: '⛰️', districts: ['北投區', '士林區'], lon: 121.5486, lat: 25.1717, model: 'peak', description: '台北最高峰（1,120 m），陽明山的芒草與硫磺氣味。' },
  { id: 'fengguizui', name: '風櫃嘴', emoji: '🚵', districts: ['士林區'], lon: 121.6048, lat: 25.1312, model: 'summit', description: '台北單車族的爬坡聖地，從至善路一路爬上來的終點。' },
  { id: 'maokong', name: '貓空纜車', emoji: '🚡', districts: ['文山區'], lon: 121.587, lat: 24.968, model: 'gondola', description: '茶園山坡上的纜車，騎上貓空再來一杯鐵觀音。' },
  { id: 'bitan', name: '碧潭吊橋', emoji: '🌁', districts: ['新店區'], lon: 121.5372, lat: 24.9573, model: 'suspension', rot: 0, description: '新店溪上的吊橋，河濱車道往南的終點。' },
  { id: 'wulai', name: '烏來瀑布', emoji: '💦', districts: ['烏來區'], lon: 121.5505, lat: 24.8462, model: 'waterfall', description: '山谷中的瀑布與溫泉街，新烏路是熱門的爬坡路線。' },
  { id: 'pinglin', name: '坪林茶園', emoji: '🍵', districts: ['坪林區'], lon: 121.711, lat: 24.937, model: 'tea', description: '北宜公路上的茶鄉，一畦畦茶園與溪邊步道。' },
  { id: 'shifen', name: '平溪天燈', emoji: '🏮', districts: ['平溪區'], lon: 121.7753, lat: 25.042, model: 'lanterns', description: '十分老街的天燈冉冉升空，火車就從街道中間穿過。' },
  { id: 'jiufen', name: '九份山城', emoji: '🏘️', districts: ['瑞芳區'], lon: 121.844, lat: 25.1092, model: 'oldStreet', description: '依山而建的階梯老街與紅燈籠，眺望基隆山與海。' },
  { id: 'fulong', name: '福隆海水浴場', emoji: '🏖️', districts: ['貢寮區'], lon: 121.9445, lat: 25.0205, model: 'beach', description: '金黃沙灘與東北角，舊草嶺環狀線自行車道的起點。' },
  { id: 'yehliu', name: '野柳女王頭', emoji: '🪨', districts: ['萬里區'], lon: 121.6905, lat: 25.2068, model: 'queenRock', description: '海蝕地形的女王頭，北海岸台 2 線上的人氣景點。' },
  { id: 'sanxia', name: '三峽老街', emoji: '🛕', districts: ['三峽區'], lon: 121.369, lat: 24.934, model: 'temple', description: '紅磚拱廊老街與祖師廟，大漢溪自行車道往上游的終點。' },
  { id: 'huajiang', name: '華江雁鴨公園', emoji: '🦆', districts: ['萬華區'], lon: 121.49, lat: 25.0365, model: 'ducks', description: '冬天候鳥聚集的河濱濕地，就在華江橋下。' },
  { id: 'xinyue_bridge', name: '新月橋', emoji: '🌙', districts: ['板橋區', '新莊區'], lon: 121.4585, lat: 25.035, model: 'crescentBridge', rot: -1.08, description: '橫跨大漢溪的彎月形人行自行車橋，連接板橋與新莊，晚上會亮起變色燈光。' },
  { id: 'fju', name: '輔仁大學', emoji: '🎓', districts: ['新莊區', '泰山區'], lon: 121.4345, lat: 25.035, model: 'fju', description: '新莊的天主教大學，校園裡有淨心堂的十字架和圓頂的中美堂。' },
  { id: 'nccu', name: '政治大學', emoji: '📚', districts: ['文山區'], lon: 121.5765, lat: 24.9868, model: 'nccu', description: '指南山下、景美溪畔的紅磚校園，旁邊就是景美溪河濱自行車道。' },
];
export const SPOT_BY_ID = Object.fromEntries(SPOTS.map((s) => [s.id, s])) as Record<string, Spot>;

/** 島嶼成長地標（依累積里程解鎖）在真實地圖上的位置 */
export const MILESTONE_SITES: Record<LandmarkId, { lon: number; lat: number; place: string }> = {
  first_road: { lon: 121.4975, lat: 25.0215, place: '華中河濱' },
  bike_station: { lon: 121.5555, lat: 25.0775, place: '美堤河濱' },
  monument: { lon: 121.4745, lat: 25.0695, place: '新北大都會公園' },
  mountain_hut: { lon: 121.574, lat: 25.167, place: '擎天崗' },
  forest: { lon: 121.6, lat: 24.83, place: '烏來山區' },
  campsite: { lon: 121.615, lat: 24.905, place: '翡翠水庫畔' },
  lighthouse: { lon: 121.536, lat: 25.297, place: '富貴角' },
  memorial_plaza: { lon: 121.465, lat: 25.0135, place: '板橋新板' },
};

export interface River { name: string; path: [number, number][]; bikeway: boolean }

/** 主要河川（示意線，依公開地圖描繪的大致流路） */
export const RIVERS: River[] = [
  {
    name: '淡水河', bikeway: true,
    path: [[121.408, 25.178], [121.425, 25.16], [121.44, 25.14], [121.455, 25.124], [121.466, 25.114], [121.478, 25.1], [121.49, 25.085], [121.5, 25.072], [121.506, 25.06], [121.504, 25.048], [121.495, 25.041], [121.486, 25.039]],
  },
  {
    name: '大漢溪', bikeway: true,
    path: [[121.486, 25.039], [121.466, 25.0386], [121.455, 25.0331], [121.4488, 25.0274], [121.4377, 25.0107], [121.4363, 25.0001], [121.428, 24.988], [121.42, 24.972], [121.4, 24.955], [121.38, 24.945], [121.36, 24.935], [121.335, 24.915], [121.31, 24.895]],
  },
  {
    name: '新店溪', bikeway: true,
    path: [[121.486, 25.039], [121.489, 25.026], [121.495, 25.019], [121.505, 25.02], [121.513, 25.012], [121.522, 25.003], [121.528, 24.992], [121.533, 24.98], [121.536, 24.968], [121.538, 24.958], [121.534, 24.945], [121.53, 24.93], [121.535, 24.91], [121.545, 24.885], [121.55, 24.86], [121.552, 24.845]],
  },
  {
    name: '基隆河', bikeway: true,
    path: [[121.468, 25.114], [121.478, 25.104], [121.488, 25.095], [121.5, 25.09], [121.512, 25.088], [121.522, 25.082], [121.53, 25.075], [121.54, 25.078], [121.55, 25.08], [121.562, 25.075], [121.572, 25.065], [121.58, 25.058], [121.592, 25.06], [121.605, 25.055], [121.62, 25.062], [121.64, 25.067], [121.66, 25.072], [121.685, 25.085], [121.71, 25.1], [121.74, 25.108], [121.77, 25.105], [121.8, 25.1]],
  },
  {
    name: '景美溪', bikeway: true,
    path: [[121.532, 24.998], [121.545, 24.993], [121.558, 24.99], [121.575, 24.988], [121.595, 24.993], [121.615, 25.0]],
  },
];

export const TAIPEI_DISTRICTS = ['中正區', '大同區', '中山區', '松山區', '大安區', '萬華區', '信義區', '士林區', '北投區', '內湖區', '南港區', '文山區'];
/** 台北盆地內的都市化行政區（騎過會長出房子） */
export const URBAN_DISTRICTS = new Set([
  ...TAIPEI_DISTRICTS, '板橋區', '三重區', '中和區', '永和區', '新莊區', '新店區', '樹林區', '土城區', '蘆洲區', '五股區', '泰山區', '汐止區', '淡水區', '林口區', '鶯歌區', '三峽區',
]);

/** 某景點是否已解鎖，以及解鎖它的第一筆騎乘日期 */
export function spotUnlock(spot: Spot, ridesAsc: { date: string; areas: string[] }[]): string | null {
  for (const r of ridesAsc) if (r.areas.some((a) => spot.districts.includes(a.trim()))) return r.date;
  return null;
}

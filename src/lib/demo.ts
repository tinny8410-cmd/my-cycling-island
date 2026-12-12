import type { DataStore } from '@/data/store';
import type { RideInput } from './types';
import { parseGpx } from './gpx';

export const DEMO_MARK = '[示範資料]';
export const isDemo = (notes: string) => notes.startsWith(DEMO_MARK);

type Seed = Omit<RideInput, 'notes' | 'cover_photo_id' | 'source' | 'avg_speed_manual' | 'avg_speed_kmh' | 'moving_time_sec' | 'max_speed_kmh' | 'avg_hr' | 'max_hr'> & { gpx?: string };

const SEEDS: Seed[] = [
  { title: '第一次河濱散步', date: '2026-01-11', start_time: '09:20', ride_type: 'leisure', start_location: '大佳河濱公園', end_location: '大佳河濱公園', areas: ['中山區', '松山區'], distance_km: 12.4, duration_sec: 3000, elevation_gain_m: 18, reflection: '冬天的陽光很舒服，基隆河的風有點冷，但騎起來剛剛好。', mood: 'good', weather: 'sunny' },
  { title: '下班繞內湖', date: '2026-02-05', start_time: '18:40', ride_type: 'commute', start_location: '南港車站', end_location: '內湖科學園區', areas: ['南港區', '內湖區'], distance_km: 9.8, duration_sec: 2280, elevation_gain_m: 35, reflection: '通勤也可以很有趣。', mood: 'okay', weather: 'cloudy' },
  { title: '新店溪碧潭來回', date: '2026-03-14', start_time: '07:30', ride_type: 'riverside', start_location: '公館水岸', end_location: '碧潭', areas: ['中正區', '文山區', '新店區'], distance_km: 28.6, duration_sec: 6200, elevation_gain_m: 62, reflection: '碧潭吊橋拍照打卡，回程逆風騎得有點累。', mood: 'great', weather: 'sunny' },
  { title: '雨中的淡水河', date: '2026-04-19', start_time: '15:10', ride_type: 'riverside', start_location: '大稻埕碼頭', end_location: '淡水老街', areas: ['大同區', '士林區', '北投區', '淡水區'], distance_km: 26.2, duration_sec: 6600, elevation_gain_m: 40, reflection: '下起毛毛雨，到淡水剛好看到雲縫裡的夕陽。', mood: 'good', weather: 'rain' },
  { title: '陽明山仰德大道初挑戰', date: '2026-05-23', start_time: '05:40', ride_type: 'climb', start_location: '士林捷運站', end_location: '陽明山公車總站', areas: ['士林區', '北投區'], distance_km: 21.3, duration_sec: 7400, elevation_gain_m: 720, reflection: '一路爬到懷疑人生，但山頂的豆漿是世界上最好喝的。', mood: 'tough', weather: 'cloudy' },
  { title: '三峽老街小旅行', date: '2026-06-28', start_time: '08:00', ride_type: 'long', start_location: '板橋車站', end_location: '三峽老街', areas: ['板橋區', '土城區', '樹林區', '三峽區', '鶯歌區'], distance_km: 52.4, duration_sec: 11200, elevation_gain_m: 210, reflection: '第一次騎超過 50 公里！金牛角配冰豆花。', mood: 'great', weather: 'hot' },
  { title: '夜騎大稻埕', date: '2026-07-18', start_time: '19:45', ride_type: 'leisure', start_location: '大稻埕碼頭', end_location: '大稻埕碼頭', areas: ['大同區', '萬華區'], distance_km: 18.1, duration_sec: 3900, elevation_gain_m: 20, reflection: '河岸的燈和晚風，夏天限定的浪漫。', mood: 'good', weather: 'hot' },
  { title: '北海岸金山之旅', date: '2026-08-30', start_time: '06:10', ride_type: 'long', start_location: '淡水', end_location: '金山', areas: ['淡水區', '三芝區', '石門區', '金山區'], distance_km: 64.8, duration_sec: 14000, elevation_gain_m: 480, reflection: '富貴角燈塔、老梅石槽，海是土耳其藍。', mood: 'great', weather: 'sunny' },
  { title: '汐止練腳', date: '2026-09-21', start_time: '06:30', ride_type: 'training', start_location: '汐止', end_location: '汐止', areas: ['汐止區'], distance_km: 31.0, duration_sec: 4700, elevation_gain_m: 290, reflection: '間歇訓練，心率衝很高。', mood: 'tired', weather: 'overcast' },
  { title: '坪林茶園碎石路', date: '2026-10-25', start_time: '07:15', ride_type: 'gravel', start_location: '新店', end_location: '坪林', areas: ['新店區', '石碇區', '坪林區'], distance_km: 46.2, duration_sec: 12300, elevation_gain_m: 860, reflection: '北宜公路轉茶園小路，霧裡的茶香。', mood: 'great', weather: 'cloudy' },
  { title: '大稻埕 → 關渡 河濱晨騎', date: '2026-11-23', start_time: '06:10', ride_type: 'riverside', start_location: '大稻埕碼頭', end_location: '關渡', areas: ['大同區', '士林區', '北投區'], distance_km: 0, duration_sec: 0, elevation_gain_m: null, reflection: '用 GPX 匯入的示範路線，可以在地圖上看到真實軌跡。', mood: 'good', weather: 'sunny', gpx: 'riverside-dadaocheng-guandu.gpx' },
  { title: '風櫃嘴爬坡', date: '2026-12-06', start_time: '08:30', ride_type: 'climb', start_location: '至善路', end_location: '風櫃嘴', areas: ['士林區'], distance_km: 0, duration_sec: 0, elevation_gain_m: null, reflection: '台北單車人的朝聖地，坡度穩定，風景很好。', mood: 'tough', weather: 'cloudy', gpx: 'climb-fengguizui.gpx' },
];

/** 載入示範資料：會真正寫入資料庫，可在設定頁一鍵刪除 */
export async function loadDemoData(store: DataStore): Promise<number> {
  let n = 0;
  for (const s of SEEDS) {
    const { gpx, ...seed } = s;
    const base: RideInput = {
      ...seed,
      notes: `${DEMO_MARK} 這是示範紀錄，可隨時刪除。`,
      cover_photo_id: null,
      source: gpx ? 'gpx' : 'manual',
      avg_speed_manual: false,
      avg_speed_kmh: null,
      moving_time_sec: null,
      max_speed_kmh: null,
      avg_hr: null,
      max_hr: null,
    };
    if (gpx) {
      const res = await fetch(`${import.meta.env.BASE_URL}samples/${gpx}${import.meta.env.VITE_SAMPLE_SUFFIX ?? ''}`);
      if (!res.ok) continue;
      const parsed = parseGpx(await res.text());
      if (await store.findRouteByFingerprint(parsed.fingerprint)) continue;
      const st = parsed.stats;
      await store.saveRide(
        {
          ...base,
          distance_km: st.distance_km, duration_sec: st.duration_sec ?? 0, moving_time_sec: st.moving_time_sec, avg_speed_kmh: st.avg_speed_kmh,
          max_speed_kmh: st.max_speed_kmh, elevation_gain_m: st.elevation_gain_m, avg_hr: st.avg_hr, max_hr: st.max_hr,
        },
        { points: parsed.points, preview: parsed.preview, bbox: parsed.bbox, fingerprint: parsed.fingerprint, gpx_filename: gpx, gpx_raw: null },
      );
    } else {
      await store.saveRide(base);
    }
    n++;
  }
  return n;
}

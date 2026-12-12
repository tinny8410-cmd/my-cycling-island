import type { Profile, Ride } from './types';
import { sortRidesAsc } from './stats';
import { SPOTS } from './taipei';

export interface AchievementDef {
  code: string;
  name: string;
  title: string;
  description: string;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'special';
  /** 依時間序檢查；回傳第一次達成的騎乘（或 null）及進度 */
  evaluate: (asc: Ride[], profile: Profile) => { unlockedBy: Ride | null; current: number; target: number; unit: string };
}

const cumulative = (target: number, pick: (r: Ride) => number, unit: string) => (asc: Ride[]) => {
  let acc = 0;
  for (const r of asc) {
    acc += pick(r);
    if (acc >= target) return { unlockedBy: r, current: target, target, unit };
  }
  return { unlockedBy: null, current: Math.round(acc * 10) / 10, target, unit };
};

const single = (target: number, pick: (r: Ride) => number, unit: string) => (asc: Ride[]) => {
  let best = 0;
  for (const r of asc) {
    const v = pick(r);
    if (v >= target) return { unlockedBy: r, current: target, target, unit };
    best = Math.max(best, v);
  }
  return { unlockedBy: null, current: Math.round(best * 10) / 10, target, unit };
};

const countWhere = (target: number, pred: (r: Ride) => boolean, unit = '次') => (asc: Ride[]) => {
  let n = 0;
  for (const r of asc) {
    if (pred(r)) n++;
    if (n >= target) return { unlockedBy: r, current: target, target, unit };
  }
  return { unlockedBy: null, current: n, target, unit };
};

const distinctAreas = (target: number) => (asc: Ride[]) => {
  const seen = new Set<string>();
  for (const r of asc) {
    for (const a of r.areas) seen.add(a.trim());
    seen.delete('');
    if (seen.size >= target) return { unlockedBy: r, current: target, target, unit: '個地區' };
  }
  return { unlockedBy: null, current: seen.size, target, unit: '個地區' };
};

const spotsCollected = (target: number) => (asc: Ride[]) => {
  const seen = new Set<string>();
  for (const r of asc) {
    for (const s of SPOTS) if (r.areas.some((a) => s.districts.includes(a.trim()))) seen.add(s.id);
    if (seen.size >= target) return { unlockedBy: r, current: target, target, unit: '個景點' };
  }
  return { unlockedBy: null, current: seen.size, target, unit: '個景點' };
};

const hour = (r: Ride) => (r.start_time ? Number(r.start_time.slice(0, 2)) : null);

export const ACHIEVEMENTS: AchievementDef[] = [
  { code: 'first_ride', name: 'First Ride', title: '第一次出發', description: '完成第一次騎乘紀錄', icon: '🚲', tier: 'bronze', evaluate: countWhere(1, () => true) },
  { code: 'single_10', name: '10 KM', title: '暖身完成', description: '單次騎乘 10 公里', icon: '🌱', tier: 'bronze', evaluate: single(10, (r) => r.distance_km, 'km') },
  { code: 'single_50', name: '50 KM', title: '半百旅人', description: '單次騎乘 50 公里', icon: '🌄', tier: 'silver', evaluate: single(50, (r) => r.distance_km, 'km') },
  { code: 'single_100', name: 'Century', title: '百K之日', description: '單次騎乘 100 公里', icon: '💯', tier: 'gold', evaluate: single(100, (r) => r.distance_km, 'km') },
  { code: 'total_100', name: '100 KM Club', title: '百公里俱樂部', description: '累積騎乘 100 公里', icon: '🏅', tier: 'bronze', evaluate: cumulative(100, (r) => r.distance_km, 'km') },
  { code: 'total_500', name: '500 KM Explorer', title: '五百公里探險家', description: '累積騎乘 500 公里', icon: '🧭', tier: 'silver', evaluate: cumulative(500, (r) => r.distance_km, 'km') },
  { code: 'total_1000', name: '1,000 KM Legend', title: '千里傳說', description: '累積騎乘 1,000 公里', icon: '👑', tier: 'gold', evaluate: cumulative(1000, (r) => r.distance_km, 'km') },
  { code: 'total_3000', name: '3,000 KM Voyager', title: '環島不只一圈', description: '累積騎乘 3,000 公里', icon: '🌏', tier: 'special', evaluate: cumulative(3000, (r) => r.distance_km, 'km') },
  {
    code: 'climber', name: 'Mountain Climber', title: '山岳挑戰者', description: '單次累積爬升達到設定目標（可在設定調整）', icon: '⛰️', tier: 'gold',
    evaluate: (asc, p) => single(p.climb_goal_m, (r) => r.elevation_gain_m ?? 0, 'm')(asc),
  },
  { code: 'climb_total_10000', name: 'Cloud Walker', title: '雲端漫步', description: '累積爬升 10,000 公尺', icon: '☁️', tier: 'special', evaluate: cumulative(10000, (r) => r.elevation_gain_m ?? 0, 'm') },
  { code: 'explorer', name: 'Explorer', title: '地圖拓荒者', description: '在 5 個不同地區騎乘', icon: '🗺️', tier: 'silver', evaluate: distinctAreas(5) },
  { code: 'explorer_20', name: 'Grand Explorer', title: '雙北走透透', description: '在 20 個不同地區騎乘', icon: '🏞️', tier: 'gold', evaluate: distinctAreas(20) },
  { code: 'spots_5', name: 'Sightseer', title: '景點收集家', description: '解鎖 5 個雙北景點', icon: '📍', tier: 'silver', evaluate: spotsCollected(5) },
  { code: 'spots_all', name: 'Taipei Complete', title: '雙北景點全制霸', description: `解鎖全部 ${SPOTS.length} 個雙北景點`, icon: '🏆', tier: 'special', evaluate: spotsCollected(SPOTS.length) },
  { code: 'rides_10', name: 'Regular', title: '固定班底', description: '累積 10 次騎乘', icon: '📒', tier: 'bronze', evaluate: countWhere(10, () => true) },
  { code: 'rides_50', name: 'Devoted', title: '踏板人生', description: '累積 50 次騎乘', icon: '📚', tier: 'gold', evaluate: countWhere(50, () => true) },
  { code: 'early_bird', name: 'Early Bird', title: '晨光騎士', description: '在早上 6 點前出發', icon: '🌅', tier: 'silver', evaluate: countWhere(1, (r) => { const h = hour(r); return h != null && h < 6; }) },
  { code: 'night_rider', name: 'Night Rider', title: '夜騎星光', description: '在晚上 7 點後出發', icon: '🌙', tier: 'silver', evaluate: countWhere(1, (r) => { const h = hour(r); return h != null && h >= 19; }) },
  { code: 'rain_rider', name: 'Rain Rider', title: '雨中漫遊', description: '記錄一次雨天騎乘', icon: '☔', tier: 'bronze', evaluate: countWhere(1, (r) => r.weather === 'rain') },
  { code: 'gpx_first', name: 'Trail Keeper', title: '軌跡收藏家', description: '第一次匯入 GPX 軌跡', icon: '🛰️', tier: 'bronze', evaluate: countWhere(1, (r) => r.source === 'gpx' && r.has_route) },
  { code: 'memories_10', name: 'Memory Keeper', title: '回憶相簿', description: '10 次騎乘設有封面照片', icon: '📷', tier: 'silver', evaluate: countWhere(10, (r) => !!r.cover_photo_id) },
];

export interface AchievementState {
  def: AchievementDef;
  unlocked: boolean;
  unlocked_at: string | null;
  ride_id: string | null;
  current: number;
  target: number;
  unit: string;
}

export function evaluateAchievements(rides: Ride[], profile: Profile): AchievementState[] {
  const asc = sortRidesAsc(rides);
  return ACHIEVEMENTS.map((def) => {
    const res = def.evaluate(asc, profile);
    return {
      def,
      unlocked: !!res.unlockedBy,
      unlocked_at: res.unlockedBy?.date ?? null,
      ride_id: res.unlockedBy?.id ?? null,
      current: res.current,
      target: res.target,
      unit: res.unit,
    };
  });
}

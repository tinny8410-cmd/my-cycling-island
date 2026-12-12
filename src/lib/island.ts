import type { LandmarkId, Milestone, Ride } from './types';
import { sortRidesAsc } from './stats';
import { SPOTS, spotUnlock } from './taipei';

export interface DistrictVisit { count: number; km: number; first: string; last: string }

export interface IslandState {
  totalKm: number;
  rideCount: number;
  unlocked: Set<LandmarkId>;
  /** 每個地標達成的日期 */
  unlockedAt: Partial<Record<LandmarkId, string>>;
  next: (Milestone & { remainingKm: number; progress: number }) | null;
  /** 騎過的行政區（依 ride.areas） */
  districts: Map<string, DistrictVisit>;
  /** 已解鎖的雙北景點 id → 解鎖日期 */
  spots: Map<string, string>;
}

/** 判斷某里程碑是否達成：km = 0 代表「完成第一次騎乘」 */
export const milestoneReached = (m: Milestone, totalKm: number, rideCount: number) => (m.km <= 0 ? rideCount >= 1 : totalKm >= m.km);

export function computeIsland(rides: Ride[], milestones: Milestone[]): IslandState {
  const asc = sortRidesAsc(rides);
  const totalKm = asc.reduce((a, r) => a + r.distance_km, 0);
  const unlocked = new Set<LandmarkId>();
  const unlockedAt: IslandState['unlockedAt'] = {};
  for (const m of milestones) {
    if (!milestoneReached(m, totalKm, asc.length)) continue;
    unlocked.add(m.id);
    let acc = 0;
    for (let i = 0; i < asc.length; i++) {
      acc += asc[i].distance_km;
      if (milestoneReached(m, acc, i + 1)) { unlockedAt[m.id] = asc[i].date; break; }
    }
  }
  const pending = [...milestones].filter((m) => !unlocked.has(m.id)).sort((a, b) => a.km - b.km);
  const n = pending[0];
  const districts = new Map<string, DistrictVisit>();
  for (const r of asc) {
    for (const raw of new Set(r.areas.map((a) => a.trim()).filter(Boolean))) {
      const d = districts.get(raw);
      if (d) { d.count++; d.km += r.distance_km; d.last = r.date; } else districts.set(raw, { count: 1, km: r.distance_km, first: r.date, last: r.date });
    }
  }
  const spots = new Map<string, string>();
  for (const s of SPOTS) {
    const at = spotUnlock(s, asc);
    if (at) spots.set(s.id, at);
  }
  return {
    totalKm,
    rideCount: asc.length,
    unlocked,
    unlockedAt,
    next: n ? { ...n, remainingKm: Math.max(0, n.km - totalKm), progress: n.km > 0 ? Math.min(1, totalKm / n.km) : 0 } : null,
    districts,
    spots,
  };
}

export const LANDMARK_INFO: Record<LandmarkId, { name: string; description: string }> = {
  first_road: { name: '第一條道路', description: '一切從這裡開始。第一次出發後，雙北的河濱自行車道會在島上亮起來。' },
  bike_station: { name: '自行車站', description: '河濱旁的單車驛站，提供打氣、補給與一杯熱咖啡。' },
  monument: { name: '紀念碑', description: '紀念累積騎乘里程的石碑，刻著你最初的一百公里。' },
  mountain_hut: { name: '登山小屋', description: '陽明山上的木屋，爬坡後最值得的休息站。' },
  forest: { name: '森林區', description: '雙北山區長出一整片森林，樹的數量會跟著里程一起增加。' },
  campsite: { name: '湖畔露營地', description: '水庫邊的小帳篷與營火，給慢慢騎的週末。' },
  lighthouse: { name: '燈塔', description: '台灣最北端的燈塔，為每一趟夜騎點亮回家的路。' },
  memorial_plaza: { name: '紀念廣場', description: '千里紀念廣場，噴泉與旗幟記錄你的傳說。' },
};

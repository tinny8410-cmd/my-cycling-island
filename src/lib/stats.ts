import type { Ride, RideType } from './types';
import { RIDE_TYPES } from './constants';
import { round } from './format';

export const sortRidesAsc = (rides: Ride[]) =>
  [...rides].sort((a, b) => (a.date + (a.start_time ?? '')).localeCompare(b.date + (b.start_time ?? '')) || a.created_at.localeCompare(b.created_at));

export const sortRidesDesc = (rides: Ride[]) => sortRidesAsc(rides).reverse();

/** 用於速度計算的時間：優先移動時間，否則總時間 */
export const rideTimeSec = (r: Ride) => (r.moving_time_sec && r.moving_time_sec > 0 ? r.moving_time_sec : r.duration_sec);

/** 平均速度（若使用者手動覆寫則採用其值，否則由距離/時間計算） */
export function effectiveAvgSpeed(r: Pick<Ride, 'avg_speed_kmh' | 'avg_speed_manual' | 'distance_km' | 'duration_sec' | 'moving_time_sec'>): number | null {
  if (r.avg_speed_manual && r.avg_speed_kmh != null) return r.avg_speed_kmh;
  const t = r.moving_time_sec && r.moving_time_sec > 0 ? r.moving_time_sec : r.duration_sec;
  if (!t || t <= 0 || !r.distance_km) return r.avg_speed_kmh ?? null;
  return round(r.distance_km / (t / 3600), 1);
}

export interface Totals {
  count: number;
  distance_km: number;
  duration_sec: number;
  elevation_m: number;
  avg_distance_km: number;
  avg_speed_kmh: number;
  longest_km: number;
  max_climb_m: number;
}

export function totals(rides: Ride[]): Totals {
  let distance = 0, duration = 0, elevation = 0, speedTime = 0, longest = 0, maxClimb = 0;
  for (const r of rides) {
    distance += r.distance_km;
    duration += r.duration_sec;
    elevation += r.elevation_gain_m ?? 0;
    speedTime += rideTimeSec(r);
    longest = Math.max(longest, r.distance_km);
    maxClimb = Math.max(maxClimb, r.elevation_gain_m ?? 0);
  }
  return {
    count: rides.length,
    distance_km: round(distance, 1),
    duration_sec: duration,
    elevation_m: Math.round(elevation),
    avg_distance_km: rides.length ? round(distance / rides.length, 1) : 0,
    avg_speed_kmh: speedTime > 0 ? round(distance / (speedTime / 3600), 1) : 0,
    longest_km: round(longest, 1),
    max_climb_m: Math.round(maxClimb),
  };
}

export const yearsOf = (rides: Ride[]) => Array.from(new Set(rides.map((r) => Number(r.date.slice(0, 4))))).sort((a, b) => b - a);

export const ridesInYear = (rides: Ride[], year: number | 'all') => (year === 'all' ? rides : rides.filter((r) => r.date.startsWith(String(year))));

export interface MonthRow { month: string; m: number; distance: number; count: number; elevation: number; hours: number }

export function monthly(rides: Ride[], year: number): MonthRow[] {
  const rows: MonthRow[] = Array.from({ length: 12 }, (_, i) => ({ month: `${i + 1}月`, m: i + 1, distance: 0, count: 0, elevation: 0, hours: 0 }));
  for (const r of ridesInYear(rides, year)) {
    const m = Number(r.date.slice(5, 7)) - 1;
    if (m < 0 || m > 11) continue;
    rows[m].distance += r.distance_km;
    rows[m].count += 1;
    rows[m].elevation += r.elevation_gain_m ?? 0;
    rows[m].hours += r.duration_sec / 3600;
  }
  return rows.map((r) => ({ ...r, distance: round(r.distance, 1), elevation: Math.round(r.elevation), hours: round(r.hours, 1) }));
}

/** 年度累積里程：依月份累積，可同時比較今年與前一年 */
export function cumulativeByMonth(rides: Ride[], years: number[]): ({ month: string } & Record<string, number | null>)[] {
  const now = new Date();
  const out = Array.from({ length: 12 }, (_, i) => ({ month: `${i + 1}月` } as { month: string } & Record<string, number | null>));
  for (const y of years) {
    const rows = monthly(rides, y);
    let acc = 0;
    rows.forEach((row, i) => {
      acc += row.distance;
      const future = y === now.getFullYear() && i > now.getMonth();
      out[i][String(y)] = future ? null : round(acc, 1);
    });
  }
  return out;
}

export const DISTANCE_BUCKETS = [
  { label: '< 10', min: 0, max: 10 },
  { label: '10–20', min: 10, max: 20 },
  { label: '20–40', min: 20, max: 40 },
  { label: '40–60', min: 40, max: 60 },
  { label: '60–100', min: 60, max: 100 },
  { label: '100+', min: 100, max: Infinity },
];

export function distanceDistribution(rides: Ride[]) {
  return DISTANCE_BUCKETS.map((b) => ({ bucket: b.label, count: rides.filter((r) => r.distance_km >= b.min && r.distance_km < b.max).length }));
}

export function typeShare(rides: Ride[]): { type: RideType; label: string; color: string; count: number; distance: number }[] {
  return RIDE_TYPES.map((t) => {
    const list = rides.filter((r) => r.ride_type === t.value);
    return { type: t.value, label: t.label, color: t.color, count: list.length, distance: round(list.reduce((a, r) => a + r.distance_km, 0), 1) };
  }).filter((x) => x.count > 0);
}

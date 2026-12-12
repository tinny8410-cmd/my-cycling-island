import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GpxError, computeTrackStats, looksLikeSameRide, parseGpx } from './gpx';
import { haversine, simplify, trimEndpoints } from './geo';
import { cumulativeByMonth, distanceDistribution, effectiveAvgSpeed, monthly, totals, typeShare } from './stats';
import { evaluateAchievements } from './achievements';
import { computeIsland } from './island';
import { MILESTONE_SITES, SPOTS, toWorld } from './taipei';
import { DISTRICTS, districtAt, surfaceY } from '@/island/geo';
import { DEFAULT_PROFILE, DEFAULT_MILESTONES } from './constants';
import { parseDuration, fmtDuration } from './format';
import type { Ride, TrackPoint } from './types';

const sample = (f: string) => readFileSync(resolve(__dirname, '../../public/samples', f), 'utf8');

let n = 0;
const ride = (p: Partial<Ride>): Ride => ({
  id: `r${++n}`, title: 't', date: '2026-01-01', start_time: '08:00', ride_type: 'leisure', start_location: '', end_location: '', areas: [],
  distance_km: 10, duration_sec: 3600, moving_time_sec: null, avg_speed_kmh: null, avg_speed_manual: false, max_speed_kmh: null,
  elevation_gain_m: 0, avg_hr: null, max_hr: null, reflection: '', mood: null, weather: null, notes: '', cover_photo_id: null,
  source: 'manual', has_route: false, is_public: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...p,
});

describe('GPX parser', () => {
  it('parses a real-format GPX with time, elevation and heart rate', () => {
    const g = parseGpx(sample('climb-fengguizui.gpx'));
    expect(g.name).toContain('風櫃嘴');
    expect(g.points.length).toBeGreaterThan(400);
    expect(g.stats.distance_km).toBeGreaterThan(5.5);
    expect(g.stats.distance_km).toBeLessThan(6.5);
    expect(g.stats.elevation_gain_m!).toBeGreaterThan(450);
    expect(g.stats.elevation_gain_m!).toBeLessThan(620);
    expect(g.stats.moving_time_sec!).toBeLessThanOrEqual(g.stats.duration_sec!);
    expect(g.stats.avg_speed_kmh!).toBeGreaterThan(3);
    expect(g.stats.max_speed_kmh!).toBeGreaterThanOrEqual(g.stats.avg_speed_kmh!);
    expect(g.stats.avg_hr).not.toBeNull();
    expect(g.preview.length).toBeLessThanOrEqual(300);
    expect(g.fingerprint).toMatch(/^[0-9a-f]{16}$/);
  });

  it('same file → same fingerprint; different file → different', () => {
    const a = parseGpx(sample('climb-fengguizui.gpx'));
    const b = parseGpx(sample('climb-fengguizui.gpx'));
    const c = parseGpx(sample('riverside-dadaocheng-guandu.gpx'));
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(a.fingerprint).not.toBe(c.fingerprint);
  });

  it('rejects invalid files with readable errors', () => {
    expect(() => parseGpx('')).toThrow(GpxError);
    expect(() => parseGpx('<html></html>')).toThrow(/GPX/);
    expect(() => parseGpx('<gpx><trk><trkseg></trkseg></trk></gpx>')).toThrow(/軌跡點/);
    expect(() => parseGpx('<gpx><trk><trkseg><trkpt lat="25" lon="121"></trkpt></trkseg></trk></gpx>')).toThrow(/少於 2/);
    expect(() => parseGpx('<gpx><trk>')).toThrow(/損毀/);
  });

  it('handles GPX without time/elevation and warns', () => {
    const g = parseGpx('<gpx><rte><rtept lat="25.0" lon="121.5"/><rtept lat="25.01" lon="121.5"/></rte></gpx>');
    expect(g.stats.has_time).toBe(false);
    expect(g.stats.duration_sec).toBeNull();
    expect(g.stats.elevation_gain_m).toBeNull();
    expect(g.stats.distance_km).toBeCloseTo(1.11, 1);
    expect(g.warnings.join()).toMatch(/時間/);
  });

  it('excludes stops from moving time', () => {
    const t0 = Date.UTC(2026, 0, 1, 0, 0, 0);
    const pts: TrackPoint[] = [];
    for (let i = 0; i <= 60; i++) pts.push([121.5 + i * 0.0001, 25, 10, t0 + i * 5000]); // ~10m / 5s ≈ 7 km/h
    for (let i = 1; i <= 20; i++) pts.push([121.506, 25, 10, t0 + 300000 + i * 5000]); // standing still 100 s
    const s = computeTrackStats(pts);
    expect(s.moving_time_sec!).toBeLessThan(s.duration_sec! - 60);
  });

  it('detects similar rides', () => {
    expect(looksLikeSameRide({ start: { lon: 121.5, lat: 25 }, distance_km: 20, startMs: 1000 }, { start: [121.5001, 25.0001], distance_km: 20.2, startMs: 60_000 })).toBe(true);
    expect(looksLikeSameRide({ start: { lon: 121.5, lat: 25 }, distance_km: 20, startMs: 1000 }, { start: [121.5001, 25.0001], distance_km: 20.2, startMs: 86_400_000 })).toBe(false);
  });
});

describe('geo', () => {
  it('haversine ≈ 111 km per degree latitude', () => {
    expect(haversine(121, 25, 121, 26) / 1000).toBeCloseTo(111.2, 0);
  });
  it('trims points within radius of start and end (privacy)', () => {
    const pts: [number, number][] = Array.from({ length: 101 }, (_, i) => [121.5 + i * 0.0002, 25]); // ~2 km line, ~20 m steps
    const out = trimEndpoints(pts, 300);
    expect(out.length).toBeLessThan(pts.length);
    expect(haversine(pts[0][0], pts[0][1], out[0][0], out[0][1])).toBeGreaterThanOrEqual(300);
    const last = out[out.length - 1], end = pts[pts.length - 1];
    expect(haversine(end[0], end[1], last[0], last[1])).toBeGreaterThanOrEqual(300);
    // a loop that ends where it starts: no point near home remains
    const loop: [number, number][] = [...pts, ...[...pts].reverse()];
    const lt = trimEndpoints(loop, 300);
    expect(lt.every((p) => haversine(121.5, 25, p[0], p[1]) >= 300)).toBe(true);
    expect(trimEndpoints(pts, 0)).toHaveLength(pts.length);
  });
  it('simplify keeps endpoints and caps size', () => {
    const pts: [number, number][] = Array.from({ length: 5000 }, (_, i) => [121.5 + i * 0.0001, 25 + Math.sin(i / 50) * 0.002]);
    const s = simplify(pts, 300);
    expect(s.length).toBeLessThanOrEqual(300);
    expect(s[0]).toEqual([121.5, 25]);
  });
});

describe('format', () => {
  it('parses durations', () => {
    expect(parseDuration('1:30:00')).toBe(5400);
    expect(parseDuration('90')).toBe(5400);
    expect(parseDuration('1:05')).toBe(3900);
    expect(parseDuration('abc')).toBeNull();
    expect(fmtDuration(3725)).toBe('1:02:05');
  });
});

describe('stats', () => {
  const rides = [
    ride({ date: '2025-12-30', distance_km: 50, duration_sec: 7200, elevation_gain_m: 300, ride_type: 'long' }),
    ride({ date: '2026-01-05', distance_km: 10, duration_sec: 1800, elevation_gain_m: 20 }),
    ride({ date: '2026-03-02', distance_km: 25, duration_sec: 3600, moving_time_sec: 3000, elevation_gain_m: 500, ride_type: 'climb' }),
  ];
  it('computes totals from stored rides', () => {
    const t = totals(rides);
    expect(t.count).toBe(3);
    expect(t.distance_km).toBe(85);
    expect(t.elevation_m).toBe(820);
    expect(t.avg_distance_km).toBeCloseTo(28.3, 1);
    expect(t.avg_speed_kmh).toBeCloseTo(85 / ((7200 + 1800 + 3000) / 3600), 1);
  });
  it('monthly + cumulative + distribution + type share', () => {
    const m = monthly(rides, 2026);
    expect(m[0].distance).toBe(10);
    expect(m[2].count).toBe(1);
    const c = cumulativeByMonth(rides, [2026]);
    expect(c[2]['2026']).toBe(35);
    expect(distanceDistribution(rides).find((b) => b.bucket === '40–60')!.count).toBe(1);
    expect(typeShare(rides).map((s) => s.type).sort()).toEqual(['climb', 'leisure', 'long']);
  });
  it('avg speed: auto vs manual override', () => {
    expect(effectiveAvgSpeed(ride({ distance_km: 30, duration_sec: 3600 }))).toBe(30);
    expect(effectiveAvgSpeed(ride({ distance_km: 30, duration_sec: 3600, moving_time_sec: 3000 }))).toBe(36);
    expect(effectiveAvgSpeed(ride({ distance_km: 30, duration_sec: 3600, avg_speed_manual: true, avg_speed_kmh: 28.4 }))).toBe(28.4);
  });
});

describe('achievements', () => {
  it('unlocks by real records with the unlocking ride date', () => {
    const rides = [
      ride({ date: '2026-01-01', distance_km: 8, start_time: '05:30', areas: ['大安區', '中正區'] }),
      ride({ date: '2026-02-01', distance_km: 55, weather: 'rain', areas: ['淡水區', '八里區', '三重區'] }),
      ride({ date: '2026-03-01', distance_km: 40, elevation_gain_m: 1200 }),
    ];
    const a = Object.fromEntries(evaluateAchievements(rides, DEFAULT_PROFILE).map((x) => [x.def.code, x]));
    expect(a.first_ride.unlocked_at).toBe('2026-01-01');
    expect(a.early_bird.unlocked).toBe(true);
    expect(a.single_10.unlocked_at).toBe('2026-02-01');
    expect(a.single_50.unlocked).toBe(true);
    expect(a.single_100.unlocked).toBe(false);
    expect(a.total_100.unlocked_at).toBe('2026-03-01');
    expect(a.climber.unlocked).toBe(true);
    expect(a.explorer.unlocked_at).toBe('2026-02-01');
    expect(a.rain_rider.unlocked).toBe(true);
    expect(a.total_500.current).toBe(103);
  });
  it('climb goal is configurable', () => {
    const rides = [ride({ elevation_gain_m: 800 })];
    expect(evaluateAchievements(rides, { ...DEFAULT_PROFILE, climb_goal_m: 1000 }).find((x) => x.def.code === 'climber')!.unlocked).toBe(false);
    expect(evaluateAchievements(rides, { ...DEFAULT_PROFILE, climb_goal_m: 500 }).find((x) => x.def.code === 'climber')!.unlocked).toBe(true);
  });
});

describe('island growth', () => {
  it('empty island has nothing unlocked', () => {
    const s = computeIsland([], DEFAULT_MILESTONES);
    expect(s.unlocked.size).toBe(0);
    expect(s.next?.id).toBe('first_road');
    expect(s.districts.size).toBe(0);
    expect(s.spots.size).toBe(0);
  });
  it('unlocks landmarks by configurable km thresholds', () => {
    const rides = [ride({ date: '2026-01-01', distance_km: 30 }), ride({ date: '2026-02-01', distance_km: 80 })];
    const s = computeIsland(rides, DEFAULT_MILESTONES);
    expect([...s.unlocked].sort()).toEqual(['bike_station', 'first_road', 'monument']);
    expect(s.unlockedAt.bike_station).toBe('2026-02-01');
    expect(s.next?.id).toBe('mountain_hut');
    const custom = DEFAULT_MILESTONES.map((m) => (m.id === 'lighthouse' ? { ...m, km: 100 } : m));
    expect(computeIsland(rides, custom).unlocked.has('lighthouse')).toBe(true);
  });
});

describe('雙北 districts & spots', () => {
  it('tracks visited districts and unlocks spots in them', () => {
    const rides = [
      ride({ date: '2026-03-01', distance_km: 20, areas: ['信義區', '松山區'] }),
      ride({ date: '2026-03-08', distance_km: 12, areas: ['信義區'] }),
    ];
    const s = computeIsland(rides, DEFAULT_MILESTONES);
    expect(s.districts.get('信義區')).toMatchObject({ count: 2, km: 32, first: '2026-03-01', last: '2026-03-08' });
    expect(s.spots.get('taipei101')).toBe('2026-03-01');
    expect(s.spots.has('rainbow_bridge')).toBe(true); // 松山區或內湖區
    expect(s.spots.has('bitan')).toBe(false);
    const ach = evaluateAchievements(rides, DEFAULT_PROFILE).find((a) => a.def.code === 'spots_5')!;
    expect(ach.unlocked).toBe(false);
    expect(ach.current).toBe(2);
  });
});

describe('Taiwan terrain grid', () => {
  const at = (lon: number, lat: number) => { const [x, z] = toWorld(lon, lat); return { d: districtAt(x, z), y: surfaceY(x, z) }; };
  it('has all 41 雙北 districts', () => {
    expect(DISTRICTS).toHaveLength(41);
    expect(new Set(DISTRICTS.map((d) => d.city))).toEqual(new Set(['臺北市', '新北市']));
    for (const d of DISTRICTS) expect([d.name, d.rings.length > 0 && d.rings.every((r) => r.length >= 8)]).toEqual([d.name, true]);
  });
  it('places land, sea and mountains where they are', () => {
    expect(at(121.5645, 25.034).d).toBe('信義區');
    expect(at(121.5645, 25.034).y).toBeGreaterThan(0);
    expect(at(121.95, 25.3).y).toBeLessThan(0); // 東北角外海
    expect(at(121.5486, 25.1717).y).toBeGreaterThan(at(121.543, 25.026).y + 1.5); // 七星山遠高於大安區
    expect(at(120.957, 23.47).y).toBeGreaterThan(at(121.5486, 25.1717).y * 2); // 玉山
  });
  it('puts every spot inside one of its districts, and milestone sites on land', () => {
    const wrong = SPOTS.filter((s) => !s.districts.includes(at(s.lon, s.lat).d ?? '')).map((s) => `${s.id}→${at(s.lon, s.lat).d}`);
    expect(wrong).toEqual([]);
    const sea = Object.entries(MILESTONE_SITES).filter(([, m]) => !(at(m.lon, m.lat).y > 0)).map(([id]) => id);
    expect(sea).toEqual([]);
  });
});

describe('route planner (起訖點自動算距離)', () => {
  it('finds preset places without network', async () => {
    const { searchPresets } = await import('./routing');
    expect(searchPresets('大稻埕')[0]?.name).toBe('大稻埕碼頭');
    expect(searchPresets('臺北101')[0]?.name).toBe('台北101');
    expect(searchPresets('')).toEqual([]);
  });
  it('estimates straight-line distance and lists districts passed', async () => {
    const { straightLine, districtsAlong, plannedToRouteInput } = await import('./routing');
    const a = { name: '大稻埕碼頭', lon: 121.5083, lat: 25.0563 };
    const b = { name: '淡水漁人碼頭', lon: 121.4235, lat: 25.183 };
    const p = straightLine([a, b]);
    expect(p.method).toBe('straight');
    expect(p.distance_km).toBeCloseTo((haversine(a.lon, a.lat, b.lon, b.lat) / 1000) * 1.25, 5);
    const areas = await districtsAlong(p.coords);
    expect(areas[0]).toBe('大同區');
    expect(areas).toContain('淡水區');
    const r = plannedToRouteInput(p);
    expect(r.points).toHaveLength(2);
    expect(r.bbox[0]).toBeCloseTo(121.4235, 4);
    expect(r.fingerprint.startsWith('plan:')).toBe(true);
  });
});

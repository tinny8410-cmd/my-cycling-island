import { useMemo } from 'react';
import type { IslandState } from '@/lib/island';
import { LANDMARK_INFO } from '@/lib/island';
import type { LandmarkId, Ride } from '@/lib/types';
import { rideTypeMeta } from '@/lib/constants';
import { MILESTONE_SITES, RIVERS, SPOTS, URBAN_DISTRICTS, toWorld } from '@/lib/taipei';
import { DISTRICTS, NORTH_BOUNDS, TAIWAN_OUTLINE } from './geo';
import type { RoutePreview, Selection } from './types';

const ICON: Record<LandmarkId, string> = {
  first_road: '🚩', bike_station: '🚲', monument: '🗿', mountain_hut: '🛖', forest: '🌲', campsite: '⛺', lighthouse: '🗼', memorial_plaza: '⛲',
};

const PAD = 3;
const B = { x: NORTH_BOUNDS.minX - PAD, z: NORTH_BOUNDS.minZ - PAD, w: NORTH_BOUNDS.maxX - NORTH_BOUNDS.minX + PAD * 2, h: NORTH_BOUNDS.maxZ - NORTH_BOUNDS.minZ + PAD * 2 };
const ringPath = (r: number[]) => { let d = ''; for (let k = 0; k < r.length; k += 2) d += `${k ? 'L' : 'M'}${r[k]},${r[k + 1]}`; return `${d}Z`; };
const linePath = (pts: [number, number][]) => pts.map(([lon, lat], i) => { const [x, z] = toWorld(lon, lat); return `${i ? 'L' : 'M'}${x.toFixed(2)},${z.toFixed(2)}`; }).join('');

/** 2D 替代模式：雙北俯視地圖（低效能裝置 / 不支援 WebGL 時使用） */
export default function Island2D({ island, rides, routes, selection, onSelect }: {
  island: IslandState; rides: Ride[]; routes: RoutePreview[]; selection: Selection; onSelect: (s: Selection) => void;
}) {
  const paths = useMemo(() => DISTRICTS.map((d) => ({ name: d.name, d: d.rings.map(ringPath).join(''), label: d.label })), []);
  const byId = useMemo(() => new Map(rides.map((r) => [r.id, r])), [rides]);
  const inset = useMemo(() => {
    let d = '';
    for (let k = 0; k < TAIWAN_OUTLINE.length; k += 2) d += `${k ? 'L' : 'M'}${TAIWAN_OUTLINE[k]},${TAIWAN_OUTLINE[k + 1]}`;
    return `${d}Z`;
  }, []);
  const sel = (s: Selection) => (e: React.MouseEvent | React.KeyboardEvent) => { e.stopPropagation(); onSelect(s); };
  const fs = B.w / 60; // 字級（世界單位）

  return (
    <div className="relative h-full max-h-[78vh] w-full max-w-[760px]">
      <svg viewBox={`${B.x} ${B.z} ${B.w} ${B.h}`} className="h-full w-full drop-shadow-xl" role="img" aria-label="2D 雙北單車地圖" onClick={() => onSelect(null)}>
        <defs>
          <radialGradient id="sea2d" cx="50%" cy="40%" r="70%"><stop offset="0%" stopColor="#bfdde4" /><stop offset="100%" stopColor="#97c4d0" /></radialGradient>
        </defs>
        <rect x={B.x} y={B.z} width={B.w} height={B.h} rx={4} fill="url(#sea2d)" />
        {paths.map((p) => {
          const v = island.districts.get(p.name);
          const active = selection?.kind === 'district' && selection.name === p.name;
          const fill = active ? '#fbe6a2' : v ? (URBAN_DISTRICTS.has(p.name) ? '#f0d38a' : '#d9d58a') : URBAN_DISTRICTS.has(p.name) ? '#e6dfcb' : '#b9d49a';
          return (
            <path key={p.name} d={p.d} fill={fill} stroke="#fffaf0" strokeWidth={0.18} strokeLinejoin="round" className="cursor-pointer transition-[fill] hover:brightness-105"
              role="button" tabIndex={0} aria-label={`${p.name}${v ? `，騎過 ${v.count} 次` : '，尚未騎過'}`}
              onClick={sel({ kind: 'district', name: p.name })} onKeyDown={(e) => e.key === 'Enter' && sel({ kind: 'district', name: p.name })(e)} />
          );
        })}
        {RIVERS.map((r) => <path key={r.name} d={linePath(r.path)} fill="none" stroke="#5fa8c8" strokeWidth={0.45} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />)}
        {island.unlocked.has('first_road') && RIVERS.filter((r) => r.bikeway).map((r) => <path key={`b${r.name}`} d={linePath(r.path)} fill="none" stroke="#f3cf72" strokeWidth={0.18} strokeDasharray="0.6 0.4" pointerEvents="none" />)}
        {routes.filter((r) => byId.has(r.ride_id)).map((r) => {
          const ride = byId.get(r.ride_id)!;
          const active = selection?.kind === 'route' && selection.rideId === r.ride_id;
          return (
            <g key={r.ride_id} className="cursor-pointer" onClick={sel({ kind: 'route', rideId: r.ride_id })}>
              <path d={linePath(r.preview)} fill="none" stroke="transparent" strokeWidth={1.6} />
              <path d={linePath(r.preview)} fill="none" stroke={active ? '#fff2c9' : rideTypeMeta(ride.ride_type).color} strokeWidth={active ? 0.7 : 0.45} strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        })}
        {paths.map((p) => (
          <text key={`t${p.name}`} x={p.label[0]} y={p.label[1]} fontSize={fs * 0.62} textAnchor="middle" fontWeight={700} fill={island.districts.has(p.name) ? '#8a4f2f' : '#5d6670'} opacity={0.8} pointerEvents="none">{p.name.replace('區', '')}</text>
        ))}
        {(Object.keys(MILESTONE_SITES) as LandmarkId[]).map((id) => {
          const [x, z] = toWorld(MILESTONE_SITES[id].lon, MILESTONE_SITES[id].lat);
          const on = island.unlocked.has(id);
          const active = selection?.kind === 'landmark' && selection.id === id;
          return (
            <g key={id} transform={`translate(${x} ${z})`} className="cursor-pointer" onClick={sel({ kind: 'landmark', id })} opacity={on ? 1 : 0.55}>
              <title>{LANDMARK_INFO[id].name}{on ? '' : '（未解鎖）'}</title>
              {active && <circle r={fs * 1.1} fill="#fff6d8" />}
              <text fontSize={fs * 1.3} textAnchor="middle" dominantBaseline="central" style={{ filter: on ? undefined : 'grayscale(1)' }}>{on ? ICON[id] : '🔒'}</text>
            </g>
          );
        })}
        {SPOTS.map((s) => {
          const [x, z] = toWorld(s.lon, s.lat);
          const on = island.spots.has(s.id);
          const active = selection?.kind === 'spot' && selection.id === s.id;
          return (
            <g key={s.id} transform={`translate(${x} ${z})`} className="cursor-pointer" onClick={sel({ kind: 'spot', id: s.id })} opacity={on ? 1 : 0.5}>
              <title>{s.name}{on ? '' : '（未解鎖）'}</title>
              <circle r={fs * 0.95} fill={active ? '#fff6d8' : on ? '#fffaf0' : '#e9e4d8'} stroke={on ? '#e4b04a' : '#b9b3a6'} strokeWidth={0.15} />
              <text fontSize={fs * 1.05} textAnchor="middle" dominantBaseline="central" style={{ filter: on ? undefined : 'grayscale(1)' }}>{s.emoji}</text>
            </g>
          );
        })}
      </svg>
      {/* 台灣小地圖 */}
      <svg viewBox="-162 -40 228 400" className="pointer-events-none absolute bottom-2 left-2 h-28 w-16 rounded-xl bg-white/60 p-1 backdrop-blur" aria-hidden>
        <path d={inset} fill="#a9cd84" stroke="#7aab5c" strokeWidth={2} />
        <rect x={NORTH_BOUNDS.minX} y={NORTH_BOUNDS.minZ} width={NORTH_BOUNDS.maxX - NORTH_BOUNDS.minX} height={NORTH_BOUNDS.maxZ - NORTH_BOUNDS.minZ} fill="none" stroke="#d48a6b" strokeWidth={6} rx={4} />
      </svg>
    </div>
  );
}

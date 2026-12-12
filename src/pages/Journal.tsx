import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import { Empty, PageHeader, Segmented, Spinner } from '@/components/ui';
import { RideCard } from '@/components/RideCard';
import { MOODS, RIDE_TYPES, WEATHERS, rideTypeMeta } from '@/lib/constants';
import { WEEKDAYS, fmtDate, fmtDuration, fmtKm } from '@/lib/format';
import { sortRidesDesc } from '@/lib/stats';
import type { Ride, RideType } from '@/lib/types';

type View = 'timeline' | 'calendar' | 'cards';

export default function Journal() {
  const { rides, store, loading } = useApp();
  const [view, setView] = useState<View>('timeline');
  const [type, setType] = useState<RideType | 'all'>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [covers, setCovers] = useState<Record<string, string>>({});
  useEffect(() => { if (store) store.coverUrls(rides).then(setCovers).catch(() => {}); }, [store, rides]);

  const list = useMemo(() => sortRidesDesc(rides).filter((r) => (type === 'all' || r.ride_type === type) && (!from || r.date >= from) && (!to || r.date <= to)), [rides, type, from, to]);

  return (
    <>
      <PageHeader eyebrow="Journal" title="騎乘日記" subtitle="一本持續累積的單車旅行手帳。" actions={<Segmented value={view} onChange={setView} options={[{ value: 'timeline', label: '🕰️ 時間軸' }, { value: 'calendar', label: '📅 月曆' }, { value: 'cards', label: '🗂️ 卡片' }]} />} />
      {view !== 'calendar' && (
        <div className="paper mb-6 flex flex-wrap items-end gap-3 p-4">
          <label><span className="label">從</span><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label><span className="label">到</span><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label><span className="label">類型</span>
            <select className="input" value={type} onChange={(e) => setType(e.target.value as RideType | 'all')}>
              <option value="all">全部類型</option>
              {RIDE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.emoji} {t.label}</option>)}
            </select>
          </label>
          {(from || to || type !== 'all') && <button className="btn-ghost" onClick={() => { setFrom(''); setTo(''); setType('all'); }}>清除</button>}
          <span className="ml-auto text-sm text-ink-400">{list.length} 篇日記</span>
        </div>
      )}
      {loading ? <Spinner /> : rides.length === 0 ? (
        <Empty icon="📔" title="日記本還是空白的">新增第一筆騎乘紀錄，就會出現在這裡。<div className="mt-3"><Link to="/rides/new" className="btn-primary">新增騎乘</Link></div></Empty>
      ) : view === 'timeline' ? <Timeline list={list} covers={covers} /> : view === 'cards' ? (
        list.length ? <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.map((r) => <RideCard key={r.id} ride={r} cover={covers[r.id]} />)}</div> : <Empty icon="🔍" title="沒有符合條件的日記" />
      ) : <Calendar rides={rides} />}
    </>
  );
}

function Timeline({ list, covers }: { list: Ride[]; covers: Record<string, string> }) {
  if (!list.length) return <Empty icon="🔍" title="沒有符合條件的日記" />;
  const groups: [string, Ride[]][] = [];
  for (const r of list) {
    const k = r.date.slice(0, 7);
    const g = groups.find((x) => x[0] === k);
    if (g) g[1].push(r); else groups.push([k, [r]]);
  }
  return (
    <div className="relative">
      <div className="absolute bottom-0 left-[19px] top-2 w-0.5 bg-[repeating-linear-gradient(to_bottom,#dcc9a0_0_6px,transparent_6px_12px)] md:left-[127px]" />
      {groups.map(([month, rs]) => (
        <section key={month} className="mb-8">
          <h2 className="relative mb-4 flex items-center gap-3 md:pl-[110px]">
            <span className="z-10 grid h-10 w-10 place-items-center rounded-full bg-sun-200 font-display text-sm font-bold shadow-card">{Number(month.slice(5))}月</span>
            <span className="font-display text-xl font-bold">{month.slice(0, 4)} 年 {Number(month.slice(5))} 月</span>
            <span className="text-sm text-ink-400">{rs.length} 趟 · {fmtKm(rs.reduce((a, r) => a + r.distance_km, 0))} km</span>
          </h2>
          <div className="space-y-4">
            {rs.map((r, i) => <TimelineEntry key={r.id} ride={r} cover={covers[r.id]} tilt={i % 2 ? 0.6 : -0.6} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

function TimelineEntry({ ride, cover, tilt }: { ride: Ride; cover?: string; tilt: number }) {
  const meta = rideTypeMeta(ride.ride_type);
  const mood = MOODS.find((m) => m.value === ride.mood);
  const weather = WEATHERS.find((w) => w.value === ride.weather);
  return (
    <div className="relative flex gap-4">
      <div className="hidden w-[100px] shrink-0 pt-4 text-right md:block">
        <div className="font-display text-2xl font-bold leading-none">{ride.date.slice(8)}</div>
        <div className="text-xs font-semibold text-ink-400">週{WEEKDAYS[new Date(ride.date).getDay()]}</div>
      </div>
      <div className="z-10 mt-5 grid h-10 w-10 shrink-0 place-items-center rounded-full border-4 border-[var(--paper)] text-lg shadow" style={{ background: meta.color }}>{meta.emoji}</div>
      <Link to={`/rides/${ride.id}`} className="paper group flex flex-1 flex-col overflow-hidden transition hover:shadow-soft sm:flex-row" style={{ transform: `rotate(${tilt * 0.3}deg)` }}>
        {cover && (
          <div className="relative shrink-0 bg-white p-2 sm:w-52" style={{ transform: `rotate(${tilt * 2}deg)` }}>
            <img src={cover} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-lg object-cover" />
          </div>
        )}
        <div className="flex-1 p-4">
          <div className="text-xs font-semibold text-ink-400 md:hidden">{fmtDate(ride.date)}</div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-bold group-hover:text-leaf-600">{ride.title}</h3>
            <span className="shrink-0 text-xl">{weather?.emoji}{mood?.emoji}</span>
          </div>
          <div className="mb-2 text-sm text-ink-500">{[ride.start_location, ride.end_location].filter(Boolean).join(' → ')}</div>
          {ride.reflection && <p className="line-clamp-3 font-hand text-xl leading-snug text-ink-600">「{ride.reflection}」</p>}
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-ink-500">
            <span>📏 {fmtKm(ride.distance_km)} km</span>
            <span>⏱️ {fmtDuration(ride.duration_sec, { short: true })}</span>
            {ride.elevation_gain_m != null && <span>⛰️ {ride.elevation_gain_m} m</span>}
            {ride.has_route && <span className="text-sea-600">🗺️ 路線</span>}
          </div>
        </div>
      </Link>
    </div>
  );
}

function Calendar({ rides }: { rides: Ride[] }) {
  const latest = rides.length ? sortRidesDesc(rides)[0].date : new Date().toISOString().slice(0, 10);
  const [ym, setYm] = useState(latest.slice(0, 7));
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const byDay = new Map<number, Ride[]>();
  for (const r of rides) if (r.date.startsWith(ym)) { const d = Number(r.date.slice(8)); byDay.set(d, [...(byDay.get(d) ?? []), r]); }
  const shift = (n: number) => { const d = new Date(y, m - 1 + n, 1); setYm(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  const monthKm = [...byDay.values()].flat().reduce((a, r) => a + r.distance_km, 0);
  const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  return (
    <div className="paper p-4 md:p-6">
      <div className="mb-4 flex items-center justify-between">
        <button className="btn-icon btn-ghost" onClick={() => shift(-1)} aria-label="上個月">‹</button>
        <div className="text-center">
          <div className="font-display text-2xl font-bold">{y} 年 {m} 月</div>
          <div className="text-sm text-ink-400">{[...byDay.values()].flat().length} 趟 · {fmtKm(monthKm)} km</div>
        </div>
        <button className="btn-icon btn-ghost" onClick={() => shift(1)} aria-label="下個月">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-ink-400">{WEEKDAYS.map((w) => <div key={w} className="py-1">{w}</div>)}</div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((d, i) => {
          const list = d ? byDay.get(d) ?? [] : [];
          return (
            <div key={i} className={`min-h-[72px] rounded-xl p-1 text-left md:min-h-[96px] ${d ? 'bg-sand-50/80' : ''} ${list.length ? 'ring-1 ring-leaf-300' : ''}`}>
              {d && <div className="text-xs font-semibold text-ink-400">{d}</div>}
              {list.map((r) => (
                <Link key={r.id} to={`/rides/${r.id}`} className="mt-0.5 block truncate rounded-md px-1 py-0.5 text-[11px] font-semibold text-white md:text-xs" style={{ background: rideTypeMeta(r.ride_type).color }} title={r.title}>
                  {rideTypeMeta(r.ride_type).emoji} <span className="hidden md:inline">{r.title}</span><span className="md:hidden">{Math.round(r.distance_km)}k</span>
                </Link>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

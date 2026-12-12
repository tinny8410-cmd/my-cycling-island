import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import { Empty, PageHeader, Spinner } from '@/components/ui';
import { RideCard } from '@/components/RideCard';
import { RIDE_TYPES } from '@/lib/constants';
import { sortRidesDesc, totals, yearsOf } from '@/lib/stats';
import { fmtKm } from '@/lib/format';
import type { RideType } from '@/lib/types';

type Sort = 'date' | 'distance' | 'elevation';

export default function RidesList() {
  const { rides, store, loading } = useApp();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('date');
  const [year, setYear] = useState<string>('all');
  const area = params.get('area') ?? '';
  const types = (params.get('types')?.split(',').filter(Boolean) ?? []) as RideType[];
  const [covers, setCovers] = useState<Record<string, string>>({});

  useEffect(() => { if (store) store.coverUrls(rides).then(setCovers).catch(() => {}); }, [store, rides]);

  const filtered = useMemo(() => {
    let list = sortRidesDesc(rides);
    if (types.length) list = list.filter((r) => types.includes(r.ride_type));
    if (area) list = list.filter((r) => r.areas.some((a) => a.trim() === area));
    if (year !== 'all') list = list.filter((r) => r.date.startsWith(year));
    const s = q.trim().toLowerCase();
    if (s) list = list.filter((r) => [r.title, r.start_location, r.end_location, r.reflection, ...r.areas].join(' ').toLowerCase().includes(s));
    if (sort === 'distance') list = [...list].sort((a, b) => b.distance_km - a.distance_km);
    if (sort === 'elevation') list = [...list].sort((a, b) => (b.elevation_gain_m ?? 0) - (a.elevation_gain_m ?? 0));
    return list;
  }, [rides, types.join(','), area, year, q, sort]);

  const toggleType = (t: RideType) => {
    const next = types.includes(t) ? types.filter((x) => x !== t) : [...types, t];
    if (next.length) params.set('types', next.join(',')); else params.delete('types');
    setParams(params, { replace: true });
  };
  const t = totals(filtered);

  return (
    <>
      <PageHeader
        eyebrow="Rides"
        title="騎乘紀錄"
        subtitle={`共 ${rides.length} 筆紀錄${filtered.length !== rides.length ? `，篩選後 ${filtered.length} 筆 · ${fmtKm(t.distance_km)} km` : ''}`}
        actions={<><Link to="/rides/import" className="btn-sea">🛰️ 匯入 GPX</Link><Link to="/rides/new" className="btn-primary">＋ 手動新增</Link></>}
      />
      <div className="paper mb-6 space-y-3 p-4">
        <div className="flex flex-wrap gap-2">
          <input className="input max-w-xs flex-1" placeholder="🔍 搜尋名稱、地點、心得…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input w-auto" value={year} onChange={(e) => setYear(e.target.value)} aria-label="年份">
            <option value="all">全部年份</option>
            {yearsOf(rides).map((y) => <option key={y} value={y}>{y} 年</option>)}
          </select>
          <select className="input w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="排序">
            <option value="date">依日期（新→舊）</option>
            <option value="distance">依距離（長→短）</option>
            <option value="elevation">依爬升（高→低）</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {RIDE_TYPES.map((rt) => (
            <button key={rt.value} onClick={() => toggleType(rt.value)} className={`chip text-xs ${types.includes(rt.value) ? 'chip-on' : ''}`}>{rt.emoji} {rt.label}</button>
          ))}
          {types.length > 0 && <button className="text-xs font-semibold text-ink-400 underline" onClick={() => { params.delete('types'); setParams(params); }}>清除類型</button>}
          {area && <button className="chip chip-on text-xs" onClick={() => { params.delete('area'); setParams(params); }} aria-label={`取消地區篩選：${area}`}>📍 {area} ✕</button>}
        </div>
      </div>
      {loading ? <Spinner /> : filtered.length === 0 ? (
        <Empty icon="🚲" title={rides.length ? '找不到符合條件的紀錄' : '還沒有任何騎乘紀錄'}>
          {rides.length ? '試試其他關鍵字或篩選條件。' : <div className="flex flex-wrap justify-center gap-2 pt-2"><Link to="/rides/new" className="btn-primary">手動新增</Link><Link to="/rides/import" className="btn-sea">匯入 GPX</Link></div>}
        </Empty>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((r) => <RideCard key={r.id} ride={r} cover={covers[r.id]} />)}
        </div>
      )}
    </>
  );
}

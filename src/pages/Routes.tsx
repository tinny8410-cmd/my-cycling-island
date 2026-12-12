import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import { Empty, PageHeader, Spinner } from '@/components/ui';
import { RouteMap } from '@/components/RouteMap';
import { ElevationChart } from '@/components/ElevationChart';
import { rideTypeMeta } from '@/lib/constants';
import { fmtDate, fmtDuration, fmtKm } from '@/lib/format';
import { elevationProfile } from '@/lib/gpx';
import { sortRidesDesc } from '@/lib/stats';
import type { RideRoute } from '@/lib/types';

export default function Routes() {
  const { rides, store, loading } = useApp();
  const [previews, setPreviews] = useState<{ ride_id: string; preview: [number, number][] }[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [full, setFull] = useState<RideRoute | null>(null);

  useEffect(() => { if (store) store.listRoutePreviews().then(setPreviews).catch(() => setPreviews([])); }, [store, rides]);
  useEffect(() => {
    if (!store || !selected) { setFull(null); return; }
    store.getRoute(selected).then(setFull);
  }, [store, selected]);

  const withRoute = useMemo(() => sortRidesDesc(rides).filter((r) => previews?.some((p) => p.ride_id === r.id)), [rides, previews]);
  const mapRoutes = useMemo(
    () => (previews ?? []).filter((p) => withRoute.some((r) => r.id === p.ride_id)).map((p) => {
      const r = rides.find((x) => x.id === p.ride_id)!;
      const isSel = p.ride_id === selected;
      return { id: p.ride_id, coords: isSel && full ? full.points.map((pt) => [pt[0], pt[1]] as [number, number]) : p.preview, color: rideTypeMeta(r.ride_type).color, highlighted: isSel };
    }),
    [previews, withRoute, selected, full, rides],
  );
  const sel = rides.find((r) => r.id === selected);
  const prof = useMemo(() => (full ? elevationProfile(full.points) : []), [full]);

  if (loading || previews == null) return <Spinner />;
  return (
    <>
      <PageHeader eyebrow="Routes" title="騎乘路線" subtitle="所有匯入 GPX 的真實 GPS 路線。點選列表或地圖上的路線查看細節。" actions={<Link to="/rides/import" className="btn-sea">🛰️ 匯入 GPX</Link>} />
      {withRoute.length === 0 ? (
        <Empty icon="🗺️" title="還沒有 GPS 路線">匯入 GPX 檔案後，真實的騎乘軌跡會顯示在這張地圖上。<div className="mt-3"><Link to="/rides/import" className="btn-sea">匯入 GPX</Link></div></Empty>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          <ul className="paper scrollbar-thin order-2 max-h-[560px] space-y-1 overflow-y-auto p-2 lg:order-1">
            <li><button onClick={() => setSelected(null)} className={`w-full rounded-2xl px-3 py-2 text-left text-sm font-semibold ${!selected ? 'bg-sand-100' : 'hover:bg-sand-100/60'}`}>🗺️ 顯示全部（{withRoute.length} 條）</button></li>
            {withRoute.map((r) => {
              const meta = rideTypeMeta(r.ride_type);
              return (
                <li key={r.id}>
                  <button onClick={() => setSelected(r.id)} className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition ${selected === r.id ? 'bg-white shadow-card' : 'hover:bg-sand-100/60'}`}>
                    <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: meta.color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{r.title}</span>
                      <span className="block text-xs text-ink-400">{fmtDate(r.date, false)} · {fmtKm(r.distance_km)} km{r.elevation_gain_m != null && ` · ↑${r.elevation_gain_m} m`}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="order-1 space-y-4 lg:order-2">
            <RouteMap className="h-[420px] md:h-[560px]" routes={mapRoutes} onRouteClick={setSelected} showEndpoints={!!selected} showDirection />
            {sel && (
              <div className="paper p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-ink-400">{fmtDate(sel.date)} · {rideTypeMeta(sel.ride_type).label}</div>
                    <h2 className="text-xl font-bold">{sel.title}</h2>
                    <div className="text-sm text-ink-500">📏 {fmtKm(sel.distance_km, 2)} km · ⏱️ {fmtDuration(sel.duration_sec, { short: true })} · ⛰️ {sel.elevation_gain_m ?? '—'} m</div>
                  </div>
                  <Link className="btn-primary" to={`/rides/${sel.id}`}>查看紀錄 →</Link>
                </div>
                {prof.length > 1 && <div className="mt-3"><ElevationChart data={prof} height={130} /></div>}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import { Empty, Spinner, Stat, useConfirm, useToast } from '@/components/ui';
import { RouteMap } from '@/components/RouteMap';
import { ElevationChart } from '@/components/ElevationChart';
import { Lightbox } from '@/components/Lightbox';
import { SharePanel } from '@/components/SharePanel';
import type { Ride, RidePhoto, RideRoute } from '@/lib/types';
import { MOODS, WEATHERS, rideTypeMeta } from '@/lib/constants';
import { fmtDate, fmtDuration, fmtInt, fmtKm } from '@/lib/format';
import { effectiveAvgSpeed } from '@/lib/stats';
import { elevationProfile } from '@/lib/gpx';
import { downloadBlob } from '@/lib/image';

export default function RideDetail() {
  const { id } = useParams();
  const { store, refresh, profile, achievements } = useApp();
  const nav = useNavigate();
  const confirm = useConfirm();
  const toast = useToast();
  const [ride, setRide] = useState<Ride | null | undefined>(undefined);
  const [route, setRoute] = useState<RideRoute | null>(null);
  const [photos, setPhotos] = useState<RidePhoto[]>([]);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const [share, setShare] = useState(false);

  const load = async () => {
    if (!store || !id) return;
    const r = await store.getRide(id);
    setRide(r);
    if (!r) return;
    const [rt, ph] = await Promise.all([r.has_route ? store.getRoute(r.id) : null, store.listPhotos(r.id)]);
    setRoute(rt);
    setPhotos(ph);
  };
  useEffect(() => { load().catch(() => setRide(null)); }, [store, id]);

  const coords = useMemo(() => route?.points.map((p) => [p[0], p[1]] as [number, number]) ?? [], [route]);
  const profileData = useMemo(() => (route ? elevationProfile(route.points) : []), [route]);
  const mapRoutes = useMemo(() => (coords.length ? [{ id: 'r', coords, highlighted: true }] : []), [coords]);

  if (!store || ride === undefined) return <Spinner />;
  if (!ride) return <Empty icon="🔍" title="找不到這筆紀錄">可能已被刪除。<div className="mt-3"><Link className="btn-ghost" to="/rides">回到紀錄列表</Link></div></Empty>;

  const meta = rideTypeMeta(ride.ride_type);
  const mood = MOODS.find((m) => m.value === ride.mood);
  const weather = WEATHERS.find((w) => w.value === ride.weather);
  const cover = photos.find((p) => p.id === ride.cover_photo_id) ?? null;
  const avg = effectiveAvgSpeed(ride);
  const earned = achievements.filter((a) => a.ride_id === ride.id);

  const del = async () => {
    const ok = await confirm({
      title: '刪除這筆騎乘紀錄？',
      message: <>「{ride.title}」以及它的 GPS 路線、{photos.length} 張照片、分享連結都會被永久刪除，無法復原。島嶼與成就會依剩餘紀錄重新計算。</>,
      confirmText: '永久刪除',
      danger: true,
    });
    if (!ok) return;
    try {
      await store.deleteRide(ride.id);
      await refresh();
      toast('已刪除紀錄', 'info');
      nav('/rides', { replace: true });
    } catch (e) {
      toast(`刪除失敗：${(e as Error).message}`, 'err');
    }
  };

  const downloadGpx = () => {
    if (!route) return;
    if (route.gpx_raw) {
      downloadBlob(new Blob([route.gpx_raw], { type: 'application/gpx+xml' }), route.gpx_filename ?? `${ride.date}.gpx`);
      return;
    }
    // 沒有保留原始檔時，由軌跡點重新產生標準 GPX
    const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
    const pts = route.points.map((p) => `<trkpt lat="${p[1]}" lon="${p[0]}">${p[2] != null ? `<ele>${p[2]}</ele>` : ''}${p[3] != null ? `<time>${new Date(p[3]).toISOString()}</time>` : ''}</trkpt>`).join('\n');
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="My Cycling Island" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(ride.title)}</name><trkseg>\n${pts}\n</trkseg></trk></gpx>`;
    downloadBlob(new Blob([xml], { type: 'application/gpx+xml' }), `${ride.date}-${ride.title}.gpx`);
  };

  return (
    <article>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/rides" className="text-sm font-semibold text-ink-400 hover:text-ink-600">← 騎乘紀錄</Link>
        <div className="flex flex-wrap gap-2">
          <button className="btn-sea" onClick={() => setShare(true)}>{ride.is_public ? '🌍 分享設定' : '🔗 分享'}</button>
          <Link className="btn-ghost" to={`/rides/${ride.id}/edit`}>✏️ 編輯</Link>
          <button className="btn-ghost text-clay-500" onClick={del}>🗑️ 刪除</button>
        </div>
      </div>

      {/* Hero */}
      <header className="paper relative mb-6 overflow-hidden">
        <div className="relative h-56 md:h-80" style={{ background: `linear-gradient(135deg, ${meta.color}40, ${meta.color}80)` }}>
          {cover ? <img src={cover.url} alt={cover.caption} className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-8xl opacity-60">{meta.emoji}</div>}
          <div className="absolute inset-0 bg-gradient-to-t from-ink-800/60 via-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-5 text-white md:p-8">
            <div className="flex flex-wrap gap-2 text-sm font-semibold opacity-95">
              <span className="tag bg-white/90 text-ink-700">{meta.emoji} {meta.label}</span>
              {ride.is_public && <span className="tag bg-leaf-500 text-white">🌍 公開</span>}
              {ride.has_route && <span className="tag bg-sea-500 text-white">🛰️ GPS</span>}
            </div>
            <h1 className="mt-2 text-3xl font-extrabold md:text-5xl [text-shadow:0_2px_8px_rgba(0,0,0,.3)]">{ride.title}</h1>
            <div className="mt-1 text-sm opacity-95">
              {fmtDate(ride.date)}{ride.start_time && ` · ${ride.start_time} 出發`}{(ride.start_location || ride.end_location) && ` · ${ride.start_location || '—'} → ${ride.end_location || '—'}`}
            </div>
          </div>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat icon="📏" label="距離" value={fmtKm(ride.distance_km, 2)} unit="km" tone="leaf" />
            <Stat icon="⏱️" label="騎乘時間" value={fmtDuration(ride.duration_sec)} tone="sea" />
            <Stat icon="💨" label={`平均速度${ride.avg_speed_manual ? '（手動）' : ''}`} value={avg != null ? avg.toFixed(1) : '—'} unit="km/h" tone="sun" />
            <Stat icon="⛰️" label="累積爬升" value={ride.elevation_gain_m != null ? fmtInt(ride.elevation_gain_m) : '—'} unit="m" tone="clay" />
            <Stat icon="🚴" label="移動時間" value={fmtDuration(ride.moving_time_sec)} />
            <Stat icon="⚡" label="最高速度" value={ride.max_speed_kmh != null ? ride.max_speed_kmh.toFixed(1) : '—'} unit="km/h" />
            <Stat icon="❤️" label="平均心率" value={ride.avg_hr ?? '—'} unit={ride.avg_hr ? 'bpm' : undefined} />
            <Stat icon="💓" label="最大心率" value={ride.max_hr ?? '—'} unit={ride.max_hr ? 'bpm' : undefined} />
          </section>

          {route ? (
            <section className="paper p-4 md:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">🗺️ GPS 路線</h2>
                <div className="flex gap-2 text-xs">
                  <span className="text-ink-400">{route.points.length.toLocaleString()} 個軌跡點{route.gpx_filename && ` · ${route.gpx_filename}`}</span>
                  <button className="font-semibold text-sea-600 underline" onClick={downloadGpx}>下載 GPX</button>
                </div>
              </div>
              <RouteMap className="h-80 md:h-[420px]" routes={mapRoutes} />
              {profileData.length > 1 && (
                <div className="mt-4">
                  <div className="mb-1 text-sm font-semibold text-ink-500">高度剖面</div>
                  <ElevationChart data={profileData} />
                </div>
              )}
            </section>
          ) : (
            <section className="paper-flat p-5 text-sm text-ink-500">這筆紀錄沒有 GPS 路線（手動輸入）。想在地圖上看到路線，可以改用 <Link className="font-semibold text-sea-600 underline" to="/rides/import">GPX 匯入</Link>。</section>
          )}

          <section className="paper relative p-6">
            <div className="washi" />
            <h2 className="mb-3 text-lg font-bold">📔 騎乘日記</h2>
            <div className="mb-3 flex flex-wrap gap-2 text-sm">
              {mood && <span className="chip">{mood.emoji} {mood.label}</span>}
              {weather && <span className="chip">{weather.emoji} {weather.label}</span>}
              {ride.areas.map((a) => <span key={a} className="chip text-xs">📍 {a}</span>)}
            </div>
            {ride.reflection ? <p className="whitespace-pre-wrap text-[15px] leading-8 text-ink-600" style={{ backgroundImage: 'repeating-linear-gradient(transparent 0 31px, #ebdfc4 31px 32px)' }}>{ride.reflection}</p> : <p className="text-ink-400">還沒有寫下心得。</p>}
            {ride.notes && <div className="mt-4 rounded-2xl bg-sand-100 p-3 text-sm text-ink-500"><b>🔒 私人備註：</b>{ride.notes}</div>}
          </section>

          {photos.length > 0 && (
            <section className="paper p-4 md:p-5">
              <h2 className="mb-3 text-lg font-bold">📷 照片（{photos.length}）</h2>
              <div className="columns-2 gap-3 md:columns-3">
                {photos.map((p, i) => (
                  <button key={p.id} onClick={() => setLightbox(i)} className="mb-3 block w-full break-inside-avoid overflow-hidden rounded-2xl bg-white p-1.5 pb-2 text-left shadow-card transition hover:-rotate-1">
                    <img src={p.url} alt={p.caption || '騎乘照片'} loading="lazy" className="w-full rounded-xl" />
                    {p.caption && <div className="mt-1 px-1 font-hand text-lg leading-tight text-ink-600">{p.caption}</div>}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          {earned.length > 0 && (
            <div className="paper p-4">
              <h3 className="mb-2 font-bold">🏅 這趟解鎖的成就</h3>
              <ul className="space-y-1.5">{earned.map((a) => <li key={a.def.code} className="flex items-center gap-2 text-sm"><span className="text-xl">{a.def.icon}</span><span className="font-semibold">{a.def.title}</span><span className="text-xs text-ink-400">{a.def.name}</span></li>)}</ul>
            </div>
          )}
          <div className="paper-flat p-4 text-sm text-ink-500">
            <div className="flex justify-between"><span>資料來源</span><b>{ride.source === 'gpx' ? 'GPX 匯入' : '手動輸入'}</b></div>
            <div className="flex justify-between"><span>分享狀態</span><b>{ride.is_public ? '公開' : '私人'}</b></div>
            <div className="flex justify-between"><span>最後更新</span><b>{new Date(ride.updated_at).toLocaleString('zh-TW')}</b></div>
          </div>
        </aside>
      </div>

      <Lightbox photos={photos} index={lightbox} onIndex={setLightbox} />
      <SharePanel open={share} onClose={() => setShare(false)} ride={ride} route={route} coverUrl={cover?.url ?? photos[0]?.url ?? null} store={store} profile={profile} onChanged={() => { load(); refresh(); }} />
    </article>
  );
}

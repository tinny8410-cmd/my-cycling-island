import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useApp } from '@/app/AppContext';
import { Logo } from '@/app/Layout';
import { RouteMap } from '@/components/RouteMap';
import { Lightbox } from '@/components/Lightbox';
import { Spinner, Stat } from '@/components/ui';
import type { PublicRide } from '@/lib/types';
import { rideTypeMeta } from '@/lib/constants';
import { fmtDate, fmtDuration, fmtInt, fmtKm } from '@/lib/format';
import { cloudEnabled } from '@/lib/config';
import { LocalStore } from '@/data/localStore';
import { renderShareCard } from '@/lib/shareImage';
import { downloadBlob } from '@/lib/image';

/** 公開分享頁：只讀取「該筆、已公開」的白名單資料 */
export default function SharePage() {
  const { token = '' } = useParams();
  const { sb, authReady } = useApp();
  const [ride, setRide] = useState<PublicRide | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const [lb, setLb] = useState<number | null>(null);

  useEffect(() => {
    if (!authReady) return;
    (async () => {
      if (cloudEnabled()) {
        if (!sb) return;
        const { fetchPublicRide } = await import('@/data/supabaseStore');
        setRide(await fetchPublicRide(sb, token));
      } else {
        setRide(await new LocalStore().getPublicRide(token));
      }
    })().catch((e) => { setErr((e as Error).message); setRide(null); });
  }, [sb, token, authReady]);

  const routes = useMemo(() => (ride?.route ? [{ id: 'r', coords: ride.route, highlighted: true }] : []), [ride]);
  useEffect(() => { if (ride) document.title = `${ride.title} · My Cycling Island`; }, [ride]);

  if (ride === undefined) return <div className="grid min-h-screen place-items-center"><Spinner /></div>;
  if (!ride) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="paper max-w-md p-8 text-center">
          <div className="text-5xl">🔒</div>
          <h1 className="mt-3 text-2xl font-bold">這段旅程沒有公開</h1>
          <p className="mt-2 text-ink-500">連結可能已失效、被重新產生，或擁有者已將紀錄設為私人。</p>
          {err && <p className="mt-2 text-xs text-ink-400">{err}</p>}
        </div>
      </div>
    );
  }
  const meta = rideTypeMeta(ride.ride_type);
  const save = async () => downloadBlob(await renderShareCard({ ...ride, cover_url: ride.cover_url }), `${ride.date}-${ride.title}.png`);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:py-10">
      <div className="mb-5 flex items-center justify-between">
        <Logo />
        {!cloudEnabled() && <span className="tag bg-sun-100 text-ink-600">本機預覽</span>}
      </div>
      <header className="paper relative overflow-hidden">
        <div className="relative h-64 md:h-96" style={{ background: `linear-gradient(135deg, ${meta.color}40, ${meta.color}80)` }}>
          {ride.cover_url ? <img src={ride.cover_url} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-8xl opacity-60">{meta.emoji}</div>}
          <div className="absolute inset-0 bg-gradient-to-t from-ink-800/65 via-transparent" />
          <div className="absolute bottom-0 p-6 text-white md:p-8">
            <span className="tag bg-white/90 text-ink-700">{meta.emoji} {meta.label}</span>
            <h1 className="mt-2 text-3xl font-extrabold md:text-5xl [text-shadow:0_2px_8px_rgba(0,0,0,.3)]">{ride.title}</h1>
            <div className="mt-1 text-sm opacity-95">{fmtDate(ride.date)}{ride.owner_name && ` · ${ride.owner_name} 的單車島嶼`}</div>
          </div>
        </div>
      </header>
      <section className="my-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat icon="📏" label="距離" value={fmtKm(ride.distance_km, 2)} unit="km" tone="leaf" />
        <Stat icon="⏱️" label="騎乘時間" value={fmtDuration(ride.duration_sec)} tone="sea" />
        <Stat icon="💨" label="平均速度" value={ride.avg_speed_kmh != null ? ride.avg_speed_kmh.toFixed(1) : '—'} unit="km/h" tone="sun" />
        <Stat icon="⛰️" label="爬升" value={ride.elevation_gain_m != null ? fmtInt(ride.elevation_gain_m) : '—'} unit="m" tone="clay" />
      </section>
      {ride.route && (
        <section className="paper mb-6 p-4">
          <h2 className="mb-3 text-lg font-bold">🗺️ 路線</h2>
          <RouteMap className="h-80 md:h-[440px]" routes={routes} />
          <p className="mt-2 text-xs text-ink-400">為保護隱私，起點與終點附近的路線可能已被隱藏。</p>
        </section>
      )}
      {ride.reflection && (
        <section className="paper relative mb-6 p-6">
          <div className="washi" />
          <h2 className="mb-2 text-lg font-bold">📔 騎乘心得</h2>
          <p className="whitespace-pre-wrap leading-8 text-ink-600">{ride.reflection}</p>
        </section>
      )}
      {ride.photos.length > 0 && (
        <section className="paper mb-6 p-4">
          <h2 className="mb-3 text-lg font-bold">📷 照片</h2>
          <div className="columns-2 gap-3 md:columns-3">
            {ride.photos.map((p, i) => (
              <button key={p.url} onClick={() => setLb(i)} className="mb-3 block w-full break-inside-avoid rounded-2xl bg-white p-1.5 pb-2 text-left shadow-card">
                <img src={p.url} alt={p.caption || ''} loading="lazy" className="w-full rounded-xl" />
                {p.caption && <div className="mt-1 px-1 font-hand text-lg text-ink-600">{p.caption}</div>}
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <button className="btn-ghost" onClick={() => navigator.clipboard?.writeText(window.location.href)}>🔗 複製連結</button>
        <button className="btn-ghost" onClick={save}>🖼️ 下載分享圖片</button>
      </div>
      <footer className="mt-10 text-center text-sm text-ink-400">🏝️ My Cycling Island — 每一次出發，都是一段新的探索。</footer>
      <Lightbox photos={ride.photos} index={lb} onIndex={setLb} />
    </div>
  );
}

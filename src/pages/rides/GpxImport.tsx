import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '@/app/AppContext';
import { PageHeader, Spinner, Stat, useToast } from '@/components/ui';
import { RouteMap } from '@/components/RouteMap';
import { ElevationChart } from '@/components/ElevationChart';
import { RideForm, emptyRide, type GpxFieldSource } from '@/components/RideForm';
import { GpxError, MAX_GPX_BYTES, elevationProfile, looksLikeSameRide, parseGpx, type ParsedGpx } from '@/lib/gpx';
import { fmtDuration, fmtInt, fmtKm, todayISO } from '@/lib/format';
import type { RideInput, RouteInput } from '@/lib/types';

type Step = 'pick' | 'preview' | 'details';

export default function GpxImport() {
  const { store, refresh, rides, profile } = useApp();
  const nav = useNavigate();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>('pick');
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [parsed, setParsed] = useState<ParsedGpx | null>(null);
  const [dupExact, setDupExact] = useState<string | null>(null);
  const [dupSimilar, setDupSimilar] = useState<string | null>(null);
  const [keepRaw, setKeepRaw] = useState(profile.keep_gpx_raw);
  const [drag, setDrag] = useState(false);

  const handle = async (f: File | undefined) => {
    if (!f || !store) return;
    setError(null);
    setDupExact(null);
    setDupSimilar(null);
    if (!/\.gpx$/i.test(f.name) && f.type !== 'application/gpx+xml') { setError('請選擇副檔名為 .gpx 的檔案。'); return; }
    if (f.size > MAX_GPX_BYTES) { setError('檔案超過 30 MB，請確認是否為正確的 GPX。'); return; }
    setParsing(true);
    try {
      const text = await f.text();
      const p = parseGpx(text);
      if (p.stats.distance_km < 0.05) throw new GpxError('軌跡距離太短（< 50 公尺），無法建立紀錄。');
      setFile({ name: f.name, text });
      setParsed(p);
      // 重複偵測：完全相同的軌跡 / 同一時間同一地點的相似騎乘
      const exact = await store.findRouteByFingerprint(p.fingerprint);
      setDupExact(exact);
      if (!exact) {
        const previews = await store.listRoutePreviews();
        const startMs = p.points.find((x) => x[3] != null)?.[3] ?? null;
        for (const pv of previews) {
          const r = rides.find((x) => x.id === pv.ride_id);
          if (!r || !pv.preview.length) continue;
          const rStart = r.start_time ? new Date(`${r.date}T${r.start_time}:00`).getTime() : null;
          if (looksLikeSameRide({ start: p.stats.start, distance_km: p.stats.distance_km, startMs }, { start: pv.preview[0], distance_km: r.distance_km, startMs: rStart })) { setDupSimilar(r.id); break; }
        }
      }
      setStep('preview');
    } catch (e) {
      setError(e instanceof GpxError ? e.message : `無法讀取檔案：${(e as Error).message}`);
    } finally {
      setParsing(false);
      if (input.current) input.current.value = '';
    }
  };

  const initial = useMemo<RideInput | null>(() => {
    if (!parsed) return null;
    const s = parsed.stats;
    return {
      ...emptyRide(),
      title: parsed.name ?? '',
      date: s.start_date ?? todayISO(),
      start_time: s.start_time,
      distance_km: s.distance_km,
      duration_sec: s.duration_sec ?? 0,
      moving_time_sec: s.moving_time_sec,
      avg_speed_kmh: s.avg_speed_kmh,
      max_speed_kmh: s.max_speed_kmh,
      elevation_gain_m: s.elevation_gain_m,
      avg_hr: s.avg_hr,
      max_hr: s.max_hr,
      ride_type: (s.elevation_gain_m ?? 0) > s.distance_km * 15 ? 'climb' : s.distance_km > 60 ? 'long' : 'leisure',
      source: 'gpx',
    };
  }, [parsed]);

  const gpxSource = useMemo<GpxFieldSource>(() => {
    const s = parsed?.stats;
    if (!s) return {};
    return { distance: true, duration: s.duration_sec != null, moving: s.moving_time_sec != null, avg: s.avg_speed_kmh != null, max: s.max_speed_kmh != null, elev: s.elevation_gain_m != null, avgHr: s.avg_hr != null, maxHr: s.max_hr != null };
  }, [parsed]);

  const route = useMemo<RouteInput | null>(() => (parsed && file ? { points: parsed.points, preview: parsed.preview, bbox: parsed.bbox, fingerprint: parsed.fingerprint, gpx_filename: file.name, gpx_raw: keepRaw ? file.text : null } : null), [parsed, file, keepRaw]);
  const mapRoutes = useMemo(() => (parsed ? [{ id: 'gpx', coords: parsed.points.map((p) => [p[0], p[1]] as [number, number]), highlighted: true }] : []), [parsed]);
  const profileData = useMemo(() => (parsed ? elevationProfile(parsed.points) : []), [parsed]);

  if (!store) return <Spinner />;
  const s = parsed?.stats;

  return (
    <>
      <PageHeader eyebrow="GPX Import" title="匯入 GPX 軌跡" subtitle="支援 Strava、Garmin、Komoot、碼錶及手機 App 匯出的 .gpx 檔案。" />
      <ol className="mb-6 flex flex-wrap gap-2 text-sm font-semibold">
        {(['pick', 'preview', 'details'] as Step[]).map((k, i) => (
          <li key={k} className={`flex items-center gap-2 rounded-full px-3 py-1 ${step === k ? 'bg-leaf-500 text-white' : 'bg-sand-100 text-ink-400'}`}>
            <span className="grid h-5 w-5 place-items-center rounded-full bg-white/30 text-xs">{i + 1}</span>{['選擇檔案', '預覽與檢查', '補充資料並儲存'][i]}
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait">
        {step === 'pick' && (
          <motion.div key="pick" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); handle(e.dataTransfer.files[0]); }}
              className={`paper flex flex-col items-center justify-center gap-3 border-2 border-dashed p-12 text-center transition ${drag ? 'border-leaf-400 bg-leaf-50' : 'border-sand-300'}`}
            >
              <div className="text-6xl">🛰️</div>
              <h2 className="text-xl font-bold">{parsing ? '解析中…' : '拖曳 GPX 檔案到這裡'}</h2>
              <p className="text-ink-500">或</p>
              <button className="btn-primary" onClick={() => input.current?.click()} disabled={parsing}>選擇 .gpx 檔案</button>
              <input ref={input} type="file" accept=".gpx,application/gpx+xml,application/xml,text/xml" hidden onChange={(e) => handle(e.target.files?.[0])} />
              {error && <div className="mt-2 rounded-2xl bg-clay-300/30 px-4 py-2 text-sm font-semibold text-clay-500">⚠️ {error}</div>}
              <p className="mt-4 text-xs text-ink-400">
                檔案只在你的瀏覽器中解析。想先試試看？下載示範檔：
                <a className="mx-1 underline" href={`${import.meta.env.BASE_URL}samples/riverside-dadaocheng-guandu.gpx${import.meta.env.VITE_SAMPLE_SUFFIX ?? ''}`} download>河濱路線</a>、
                <a className="mx-1 underline" href={`${import.meta.env.BASE_URL}samples/climb-fengguizui.gpx${import.meta.env.VITE_SAMPLE_SUFFIX ?? ''}`} download>爬坡路線</a>
              </p>
            </div>
          </motion.div>
        )}

        {step === 'preview' && parsed && s && (
          <motion.div key="preview" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5">
            {dupExact && (
              <div className="rounded-2xl border border-clay-300 bg-[#f6e3da] p-4 text-sm">
                <b>⚠️ 這個 GPX 已經匯入過了。</b> 為避免重複紀錄，無法再次匯入同一條軌跡。
                <Link className="ml-2 font-semibold underline" to={`/rides/${dupExact}`}>查看既有紀錄 →</Link>
              </div>
            )}
            {dupSimilar && (
              <div className="rounded-2xl border border-sun-300 bg-sun-100 p-4 text-sm">
                <b>🤔 可能是重複的騎乘：</b>已有一筆紀錄的出發時間、起點和距離都很接近。
                <Link className="ml-2 font-semibold underline" to={`/rides/${dupSimilar}`}>查看那筆紀錄</Link>。若確定是不同的騎乘，可以繼續匯入。
              </div>
            )}
            {parsed.warnings.length > 0 && (
              <ul className="space-y-1 rounded-2xl bg-sea-100/60 p-4 text-sm text-sea-700">{parsed.warnings.map((w) => <li key={w}>ℹ️ {w}</li>)}</ul>
            )}
            <div className="paper p-4 md:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold">📄 {file?.name}</h2>
                <span className="text-xs text-ink-400">{fmtInt(s.point_count)} 個軌跡點</span>
              </div>
              <RouteMap className="h-80 md:h-[420px]" routes={mapRoutes} />
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat icon="📏" label="距離" value={fmtKm(s.distance_km, 2)} unit="km" tone="leaf" />
              <Stat icon="⏱️" label="總時間" value={fmtDuration(s.duration_sec)} tone="sea" />
              <Stat icon="🚴" label="移動時間" value={fmtDuration(s.moving_time_sec)} />
              <Stat icon="💨" label="平均速度" value={s.avg_speed_kmh ?? '—'} unit={s.avg_speed_kmh ? 'km/h' : undefined} tone="sun" />
              <Stat icon="⚡" label="最高速度" value={s.max_speed_kmh ?? '—'} unit={s.max_speed_kmh ? 'km/h' : undefined} />
              <Stat icon="⛰️" label="累積爬升" value={s.elevation_gain_m ?? '—'} unit={s.elevation_gain_m != null ? 'm' : undefined} tone="clay" />
              <Stat icon="🏔️" label="海拔範圍" value={s.min_ele_m != null ? `${s.min_ele_m}–${s.max_ele_m}` : '—'} unit={s.min_ele_m != null ? 'm' : undefined} />
              <Stat icon="🕐" label="出發" value={s.start_date ? `${s.start_date.slice(5)} ${s.start_time}` : '—'} />
            </div>
            {profileData.length > 1 && <div className="paper p-4"><div className="mb-1 text-sm font-semibold text-ink-500">高度剖面</div><ElevationChart data={profileData} /></div>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button className="btn-ghost" onClick={() => { setStep('pick'); setParsed(null); }}>← 換一個檔案</button>
              <button className="btn-primary" disabled={!!dupExact} onClick={() => setStep('details')}>下一步：補充資料 →</button>
            </div>
          </motion.div>
        )}

        {step === 'details' && initial && route && (
          <motion.div key="details" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <RideForm
              initial={initial}
              route={route}
              gpxSource={gpxSource}
              store={store}
              submitLabel="確認並儲存"
              onCancel={() => setStep('preview')}
              extra={
                <div className="paper-flat flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <span>🛰️ 數據已由 GPX 自動帶入（標示 <span className="tag bg-sea-100 text-sea-700">GPX</span>），都可以自行修改；原始軌跡不會被改動。</span>
                  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={keepRaw} onChange={(e) => setKeepRaw(e.target.checked)} /> 保留原始 GPX 檔（供下載備份）</label>
                </div>
              }
              onSaved={async (r) => { await refresh(); toast('GPX 匯入完成 🎉'); nav(`/rides/${r.id}`, { replace: true }); }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

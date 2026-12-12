import { retryImport } from '@/lib/chunkReload';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '@/app/AppContext';
import { Logo } from '@/app/Layout';
import { LANDMARK_INFO, milestoneReached } from '@/lib/island';
import { MILESTONE_SITES, SPOTS, SPOT_BY_ID, URBAN_DISTRICTS } from '@/lib/taipei';
import { rideTypeMeta } from '@/lib/constants';
import { fmtDate, fmtInt, fmtKm, fmtDuration } from '@/lib/format';
import { sortRidesDesc, totals } from '@/lib/stats';
import { resolveQuality } from '@/island/quality';
import type { Focus, RoutePreview, Selection } from '@/island/types';
import { loadDemoData } from '@/lib/demo';
import { useToast } from '@/components/ui';

const IslandScene = lazy(retryImport(() => import('@/island/IslandScene')));
const Island2D = lazy(retryImport(() => import('@/island/Island2D')));

export default function Home() {
  const { island, rides, profile, loading, store, refresh } = useApp();
  const nav = useNavigate();
  const toast = useToast();
  const [selection, setSelection] = useState<Selection>(null);
  const [focus, setFocus] = useState<Focus>({ view: 'taipei', key: 0 });
  const [labels, setLabels] = useState(true);
  const hour = new Date().getHours();
  const [night, setNight] = useState(hour >= 19 || hour < 5);
  const autoQuality = useMemo(() => resolveQuality(profile.render_mode), [profile.render_mode]);
  const [view, setView] = useState<'3d' | '2d'>(autoQuality === '2d' ? '2d' : '3d');
  useEffect(() => setView(autoQuality === '2d' ? '2d' : '3d'), [autoQuality]);
  const t = useMemo(() => totals(rides), [rides]);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'growth' | 'spots'>('growth');
  const [routes, setRoutes] = useState<RoutePreview[]>([]);
  useEffect(() => {
    if (!store) return;
    let alive = true;
    store.listRoutePreviews().then((r) => { if (alive) setRoutes(r); }).catch(() => {});
    return () => { alive = false; };
  }, [store, rides]);

  const select = (s: Selection) => {
    setSelection(s);
    if (s) setFocus({ view: 'selection', selection: s, key: Date.now() });
  };
  const reset = () => { setSelection(null); setFocus({ view: 'taipei', key: Date.now() }); };
  const showTaiwan = () => { setSelection(null); setFocus({ view: 'taiwan', key: Date.now() }); };

  const demo = async () => {
    if (!store) return;
    setBusy(true);
    try {
      const n = await loadDemoData(store);
      await refresh();
      toast(`已載入 ${n} 筆示範紀錄（可在設定中一鍵刪除）`);
    } catch (e) {
      toast((e as Error).message, 'err');
    } finally {
      setBusy(false);
    }
  };

  // Preview builds (VITE_AUTO_DEMO=1) seed demo rides once on first visit; deleting them later does not re-seed.
  useEffect(() => {
    if (import.meta.env.VITE_AUTO_DEMO !== '1' || loading || !store || rides.length) return;
    try {
      if (localStorage.getItem('mci-auto-demo')) return;
      localStorage.setItem('mci-auto-demo', '1');
    } catch { /* storage unavailable: still seed once per load */ }
    void demo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, store, rides.length]);

  return (
    <div className="relative h-[calc(100dvh-64px)] w-full overflow-hidden md:h-screen" style={{ background: night ? 'radial-gradient(ellipse at 50% 30%, #3b4a6b, #1f2638 70%)' : 'radial-gradient(ellipse at 50% 35%, #f4f8f6 0%, #dbeaec 45%, #c9dfe3 100%)' }}>
      {/* Scene */}
      <div className="absolute inset-0">
        {view === '3d' ? (
          <Suspense fallback={<div className="grid h-full place-items-center text-ink-400">島嶼浮出海面中…</div>}>
            <IslandScene island={island} rides={rides} routes={routes} quality={autoQuality === 'low' ? 'low' : 'high'} night={night} selection={selection} onSelect={select} focus={focus} showLabels={labels} />
          </Suspense>
        ) : (
          <div className="flex h-full items-center justify-center p-4 pb-40 pt-40 md:pb-36 md:pl-[24rem] md:pt-6">
            <Suspense fallback={<div className="text-ink-400">地圖載入中…</div>}>
              <Island2D island={island} rides={rides} routes={routes} selection={selection} onSelect={select} />
            </Suspense>
          </div>
        )}
      </div>

      <div className="pointer-events-none absolute bottom-[8.5rem] right-3 z-10 hidden text-[10px] text-ink-400/80 md:block">
        地形：內政部國土測繪中心行政區界、AWS Terrain Tiles · 河川為示意
      </div>

      {/* Header card */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-3 p-3 md:p-6">
        <motion.div initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="paper pointer-events-auto max-w-sm p-4 md:p-5">
          <div className="md:hidden"><Logo /></div>
          <div className="hidden md:block">
            <div className="text-xs font-bold uppercase tracking-[0.2em] text-sea-500">{profile.display_name} 的島嶼</div>
            <h1 className="mt-1 text-2xl font-extrabold leading-tight">每一次出發，<br />都是一段新的探索。</h1>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <MiniStat label="累積里程" value={fmtKm(t.distance_km)} unit="km" />
            <MiniStat label="騎乘次數" value={fmtInt(t.count)} unit="次" />
            <MiniStat label="總爬升" value={fmtInt(t.elevation_m)} unit="m" />
          </div>
        </motion.div>

        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="paper flex gap-1 p-1.5">
            <IconBtn label="回到雙北" onClick={reset} disabled={view === '2d'}>🧭</IconBtn>
            <IconBtn label="看全台灣" onClick={showTaiwan} disabled={view === '2d'}>🗺️</IconBtn>
            <IconBtn label={labels ? '隱藏地名' : '顯示地名'} onClick={() => setLabels((v) => !v)} active={labels} disabled={view === '2d'}>🏷️</IconBtn>
            <IconBtn label={night ? '切換白天' : '切換夜晚'} onClick={() => setNight((v) => !v)}>{night ? '🌙' : '☀️'}</IconBtn>
            <IconBtn label={view === '3d' ? '切換 2D 地圖' : '切換 3D 島嶼'} onClick={() => setView((v) => (v === '3d' ? '2d' : '3d'))}>{view === '3d' ? '2D' : '3D'}</IconBtn>
          </div>
          <div className="hidden rounded-full bg-white/60 px-3 py-1 text-[11px] font-semibold text-ink-500 backdrop-blur md:block">
            {view === '3d' ? '拖曳旋轉 · 右鍵平移 · 滾輪縮放 · 點擊行政區或地標' : '點擊行政區、路線或地標'}
          </div>
        </div>
      </div>

      {/* Selection panel */}
      <AnimatePresence>
        {selection && (
          <motion.div key={JSON.stringify(selection)} initial={{ x: 30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 30, opacity: 0 }} className="absolute bottom-32 right-3 z-30 w-[min(92vw,340px)] md:bottom-auto md:right-6 md:top-36">
            <SelectionCard selection={selection} onClose={() => setSelection(null)} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Milestones */}
      <div className="absolute inset-x-0 bottom-0 z-20 p-3 md:p-6">
        <div className="paper mx-auto max-w-3xl p-3 md:p-4">
          <div className="mb-2 flex items-center justify-between gap-2 text-sm">
            <div className="flex shrink-0 gap-1 rounded-full bg-sand-100 p-0.5" role="tablist">
              <button role="tab" aria-selected={tab === 'growth'} onClick={() => setTab('growth')} className={`rounded-full px-3 py-1 font-display font-bold ${tab === 'growth' ? 'bg-white shadow-sm' : 'text-ink-400'}`}>🌱 島嶼成長</button>
              <button role="tab" aria-selected={tab === 'spots'} onClick={() => setTab('spots')} className={`rounded-full px-3 py-1 font-display font-bold ${tab === 'spots' ? 'bg-white shadow-sm' : 'text-ink-400'}`}>📍 雙北景點 {island.spots.size}/{SPOTS.length}</button>
            </div>
            <span className="truncate text-ink-500">
              {tab === 'growth'
                ? island.next ? (island.next.km <= 0 ? '完成第一次騎乘，點亮河濱自行車道' : <>再 <b className="text-ink-700">{fmtKm(island.next.remainingKm)} km</b> 解鎖「{island.next.label}」</>) : '所有地標都已解鎖 ✨'
                : <>騎過 <b className="text-ink-700">{island.districts.size}</b> 個行政區</>}
            </span>
          </div>
          <div className="scrollbar-thin flex gap-2 overflow-x-auto pb-1">
            {tab === 'growth'
              ? [...profile.milestones].sort((a, b) => a.km - b.km).map((m) => {
                  const on = milestoneReached(m, island.totalKm, island.rideCount);
                  return (
                    <button key={m.id} onClick={() => select({ kind: 'landmark', id: m.id })} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${on ? 'border-leaf-300 bg-leaf-100 text-leaf-700' : 'border-sand-300 bg-sand-100 text-ink-400'}`}>
                      {on ? '✓' : '🔒'} {m.label}<span className="opacity-70">{m.km <= 0 ? '首騎' : `${fmtInt(m.km)}km`}</span>
                    </button>
                  );
                })
              : SPOTS.map((sp) => {
                  const on = island.spots.has(sp.id);
                  return (
                    <button key={sp.id} onClick={() => select({ kind: 'spot', id: sp.id })} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${on ? 'border-sun-300 bg-sun-100 text-clay-600' : 'border-sand-300 bg-sand-100 text-ink-400'}`}>
                      <span className={on ? '' : 'grayscale'}>{sp.emoji}</span> {sp.name}
                    </button>
                  );
                })}
          </div>
        </div>
      </div>

      {/* Empty state */}
      {!loading && rides.length === 0 && (
        <div className="absolute inset-0 z-40 grid place-items-center bg-sand-50/30 p-4 backdrop-blur-[1px]">
          <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="paper relative max-w-md p-7 text-center">
            <div className="washi" />
            <div className="text-5xl">🏝️</div>
            <h2 className="mt-3 text-2xl font-extrabold">你的島嶼還是一片荒地</h2>
            <p className="mt-2 text-ink-500">記錄第一次騎乘，雙北的河濱自行車道就會亮起來。騎過的行政區會長出房子、解鎖景點，每一公里都讓這座島更豐富。</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button className="btn-primary" onClick={() => nav('/rides/new')}>✏️ 手動新增騎乘</button>
              <button className="btn-sea" onClick={() => nav('/rides/import')}>🛰️ 匯入 GPX</button>
            </div>
            <button className="mt-4 text-sm font-semibold text-ink-400 underline decoration-dotted underline-offset-4 hover:text-ink-600 disabled:opacity-50" onClick={demo} disabled={busy}>
              {busy ? '載入中…' : '或先載入示範資料看看（之後可一鍵刪除）'}
            </button>
          </motion.div>
        </div>
      )}
    </div>
  );

  function SelectionCard({ selection: s, onClose }: { selection: NonNullable<Selection>; onClose: () => void }) {
    let body: React.ReactNode = null;
    const rideList = (list: typeof rides) => (
      <ul className="mt-3 space-y-1">
        {sortRidesDesc(list).slice(0, 3).map((r) => (
          <li key={r.id}><Link to={`/rides/${r.id}`} className="flex justify-between rounded-xl px-2 py-1.5 text-sm hover:bg-sand-100"><span className="truncate">{r.title}</span><span className="shrink-0 text-ink-400">{fmtKm(r.distance_km)} km</span></Link></li>
        ))}
      </ul>
    );
    if (s.kind === 'district') {
      const list = rides.filter((r) => r.areas.some((a) => a.trim() === s.name));
      const tt = totals(list);
      const v = island.districts.get(s.name);
      const spots = SPOTS.filter((sp) => sp.districts.includes(s.name));
      body = (
        <>
          <Head emoji={URBAN_DISTRICTS.has(s.name) ? '🏙️' : '⛰️'} title={s.name} sub={v ? `第一次來：${fmtDate(v.first, false)}` : '還沒騎過這一區'} />
          <div className="mt-1 grid grid-cols-3 gap-2 text-center">
            <MiniStat label="紀錄" value={String(tt.count)} unit="次" />
            <MiniStat label="里程" value={fmtKm(tt.distance_km)} unit="km" />
            <MiniStat label="爬升" value={fmtInt(tt.elevation_m)} unit="m" />
          </div>
          {spots.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {spots.map((sp) => (
                <button key={sp.id} onClick={() => select({ kind: 'spot', id: sp.id })} className={`chip text-xs ${island.spots.has(sp.id) ? 'chip-on' : 'opacity-60'}`}>{sp.emoji} {sp.name}</button>
              ))}
            </div>
          )}
          {list.length ? rideList(list) : <p className="mt-3 text-sm text-ink-500">新增騎乘時在「經過地區」選擇{s.name}，這一區就會在島上亮起來{spots.length ? '，並解鎖區內的景點' : ''}。</p>}
          {list.length > 0 && <Link className="btn-ghost mt-3 w-full" to={`/rides?area=${encodeURIComponent(s.name)}`}>查看這一區的所有紀錄 →</Link>}
        </>
      );
    } else if (s.kind === 'spot') {
      const sp = SPOT_BY_ID[s.id];
      if (!sp) return null;
      const at = island.spots.get(sp.id);
      const list = rides.filter((r) => r.areas.some((a) => sp.districts.includes(a.trim())));
      body = (
        <>
          <Head emoji={at ? sp.emoji : '🔒'} title={sp.name} sub={`${sp.districts.join('、')} · 雙北景點`} />
          <p className="text-sm text-ink-500">{sp.description}</p>
          <div className="mt-3 rounded-2xl bg-sand-100 p-3 text-sm">
            {at ? <>🎉 於 <b>{fmtDate(at, false)}</b> 第一次騎到{sp.districts.join('或')}，景點已解鎖</> : <>解鎖條件：在 <b>{sp.districts.join('或')}</b> 留下一筆騎乘紀錄</>}
          </div>
          {list.length > 0 && rideList(list)}
        </>
      );
    } else if (s.kind === 'landmark') {
      const info = LANDMARK_INFO[s.id];
      const m = profile.milestones.find((x) => x.id === s.id);
      const on = island.unlocked.has(s.id);
      body = (
        <>
          <Head emoji={on ? '✨' : '🔒'} title={info.name} sub={`${MILESTONE_SITES[s.id].place} · 島嶼成長地標`} />
          <p className="text-sm text-ink-500">{info.description}</p>
          <div className="mt-3 rounded-2xl bg-sand-100 p-3 text-sm">
            {on ? (
              <>🎉 於 <b>{fmtDate(island.unlockedAt[s.id] ?? '', false)}</b> 解鎖</>
            ) : m ? (
              <>
                解鎖條件：{m.km <= 0 ? '完成第一次騎乘' : `累積 ${fmtInt(m.km)} km`}
                {m.km > 0 && (
                  <div className="mt-2">
                    <div className="h-2 overflow-hidden rounded-full bg-sand-200"><div className="h-full rounded-full bg-leaf-400" style={{ width: `${Math.min(100, (island.totalKm / m.km) * 100)}%` }} /></div>
                    <div className="mt-1 text-xs text-ink-400">還差 {fmtKm(Math.max(0, m.km - island.totalKm))} km</div>
                  </div>
                )}
              </>
            ) : '此地標未設定解鎖門檻（可在設定中調整）'}
          </div>
          <p className="mt-2 text-xs text-ink-400">島嶼成長地標是依累積里程解鎖的遊戲元素，放在雙北的代表性位置。</p>
        </>
      );
    } else {
      const r = rides.find((x) => x.id === s.rideId);
      if (!r) return null;
      const meta = rideTypeMeta(r.ride_type);
      body = (
        <>
          <Head emoji={meta.emoji} title={r.title} sub={`${fmtDate(r.date)} · ${meta.label}`} />
          <p className="mb-2 text-xs text-ink-400">這是 GPX 匯入的真實軌跡（簡化後畫在島上）；完整路線與高度剖面請看紀錄頁。</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <MiniStat label="距離" value={fmtKm(r.distance_km)} unit="km" />
            <MiniStat label="時間" value={fmtDuration(r.duration_sec, { short: true })} />
            <MiniStat label="爬升" value={r.elevation_gain_m != null ? fmtInt(r.elevation_gain_m) : '—'} unit={r.elevation_gain_m != null ? 'm' : undefined} />
          </div>
          <Link className="btn-primary mt-3 w-full" to={`/rides/${r.id}`}>查看騎乘紀錄 →</Link>
        </>
      );
    }
    return (
      <div className="paper relative p-4">
        <button onClick={onClose} aria-label="關閉" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-ink-400 hover:bg-sand-100">✕</button>
        {body}
      </div>
    );
  }
}

function Head({ emoji, title, sub }: { emoji: string; title: string; sub: string }) {
  return (
    <div className="mb-2 flex items-center gap-3 pr-8">
      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sand-100 text-2xl">{emoji}</div>
      <div className="min-w-0">
        <div className="truncate font-display text-lg font-bold leading-tight">{title}</div>
        <div className="truncate text-xs font-semibold text-ink-400">{sub}</div>
      </div>
    </div>
  );
}

function MiniStat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-2xl bg-sand-100/80 px-2 py-1.5">
      <div className="font-display text-lg font-bold leading-tight text-ink-700">{value}<span className="ml-0.5 text-[11px] text-ink-400">{unit}</span></div>
      <div className="text-[11px] font-semibold text-ink-400">{label}</div>
    </div>
  );
}

function IconBtn({ children, label, onClick, active, disabled }: { children: React.ReactNode; label: string; onClick: () => void; active?: boolean; disabled?: boolean }) {
  return (
    <button title={label} aria-label={label} onClick={onClick} disabled={disabled} className={`grid h-10 w-10 place-items-center rounded-full text-sm font-bold transition hover:bg-sand-100 disabled:opacity-30 ${active ? 'bg-sand-100' : ''}`}>
      {children}
    </button>
  );
}

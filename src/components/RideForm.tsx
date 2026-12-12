import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { DataStore } from '@/data/store';
import type { Mood, Ride, RideInput, RideType, RouteInput, Weather } from '@/lib/types';
import { MOODS, RIDE_TYPES, WEATHERS } from '@/lib/constants';
import { fmtDuration, parseDuration, round, todayISO } from '@/lib/format';
import { AreaPicker } from './AreaPicker';
import { RoutePlanner } from './RoutePlanner';
import { plannedToRouteInput, type PlannedRoute } from '@/lib/routing';
import { Field } from './ui';
import { PhotoManager, type PhotoItem } from './PhotoManager';

export const emptyRide = (): RideInput => ({
  title: '', date: todayISO(), start_time: null, ride_type: 'leisure', start_location: '', end_location: '', areas: [],
  distance_km: 0, duration_sec: 0, moving_time_sec: null, avg_speed_kmh: null, avg_speed_manual: false, max_speed_kmh: null,
  elevation_gain_m: null, avg_hr: null, max_hr: null, reflection: '', mood: null, weather: null, notes: '', cover_photo_id: null, source: 'manual',
});

interface FormState {
  title: string; date: string; start_time: string; ride_type: RideType; start_location: string; end_location: string; areas: string[];
  distance: string; duration: string; moving: string; avg: string; avgManual: boolean; max: string; elev: string; avgHr: string; maxHr: string;
  reflection: string; mood: Mood | null; weather: Weather | null; notes: string;
}

const toForm = (r: RideInput): FormState => ({
  title: r.title, date: r.date, start_time: r.start_time ?? '', ride_type: r.ride_type, start_location: r.start_location, end_location: r.end_location, areas: r.areas,
  distance: r.distance_km ? String(r.distance_km) : '', duration: r.duration_sec ? fmtDuration(r.duration_sec) : '', moving: r.moving_time_sec ? fmtDuration(r.moving_time_sec) : '',
  avg: r.avg_speed_kmh != null ? String(r.avg_speed_kmh) : '', avgManual: r.avg_speed_manual, max: r.max_speed_kmh != null ? String(r.max_speed_kmh) : '',
  elev: r.elevation_gain_m != null ? String(r.elevation_gain_m) : '', avgHr: r.avg_hr != null ? String(r.avg_hr) : '', maxHr: r.max_hr != null ? String(r.max_hr) : '',
  reflection: r.reflection, mood: r.mood, weather: r.weather, notes: r.notes,
});

const num = (s: string) => (s.trim() === '' ? null : Number(s));

/** 由 GPX 匯入的欄位會顯示來源標記 */
export type GpxFieldSource = Partial<Record<'distance' | 'duration' | 'moving' | 'avg' | 'max' | 'elev' | 'avgHr' | 'maxHr', boolean>>;

interface Props {
  initial: RideInput;
  route?: RouteInput | null;
  existingPhotos?: PhotoItem[];
  initialCoverKey?: string | null;
  gpxSource?: GpxFieldSource;
  store: DataStore;
  submitLabel?: string;
  onSaved: (ride: Ride) => void;
  onCancel?: () => void;
  extra?: ReactNode;
  /** 顯示「起訖點自動算距離」（已有 GPS 路線的紀錄不顯示） */
  allowPlanner?: boolean;
}

const NO_PHOTOS: PhotoItem[] = [];

export function RideForm({ initial, route, existingPhotos = NO_PHOTOS, initialCoverKey = null, gpxSource = {}, store, submitLabel = '儲存紀錄', onSaved, onCancel, extra, allowPlanner = true }: Props) {
  const showPlanner = allowPlanner && route === undefined;
  const [plan, setPlan] = useState<PlannedRoute | null>(null);
  const [f, setF] = useState<FormState>(() => toForm(initial));
  const [photos, setPhotos] = useState<PhotoItem[]>(existingPhotos);
  const [coverKey, setCoverKey] = useState<string | null>(initialCoverKey);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => { setPhotos(existingPhotos); }, [existingPhotos]);

  const durationSec = parseDuration(f.duration);
  const movingSec = parseDuration(f.moving);
  const autoAvg = useMemo(() => {
    const d = Number(f.distance);
    const t = movingSec && movingSec > 0 ? movingSec : durationSec;
    return d > 0 && t && t > 0 ? round(d / (t / 3600), 1) : null;
  }, [f.distance, durationSec, movingSec]);

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (!f.title.trim()) e.title = '請輸入騎乘名稱';
    if (f.title.length > 120) e.title = '名稱最多 120 字';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) e.date = '請選擇日期';
    const d = Number(f.distance);
    if (!f.distance || !isFinite(d) || d <= 0) e.distance = '請輸入大於 0 的距離';
    else if (d >= 2000) e.distance = '距離看起來不太合理（≥ 2000 km）';
    if (!durationSec || durationSec <= 0) e.duration = '請輸入騎乘時間，例如 1:30:00 或 90（分鐘）';
    if (f.moving && movingSec == null) e.moving = '格式不正確';
    if (movingSec && durationSec && movingSec > durationSec) e.moving = '移動時間不可大於總騎乘時間';
    if (f.avgManual && (num(f.avg) == null || Number(f.avg) <= 0 || Number(f.avg) > 100)) e.avg = '請輸入 0–100 之間的速度';
    if (f.max && (Number(f.max) <= 0 || Number(f.max) > 130)) e.max = '請輸入合理的最高速度';
    const avgUsed = f.avgManual ? num(f.avg) : autoAvg;
    if (f.max && avgUsed && Number(f.max) < avgUsed) e.max = '最高速度不應低於平均速度';
    if (f.elev && (Number(f.elev) < 0 || Number(f.elev) > 20000)) e.elev = '請輸入合理的爬升高度';
    for (const k of ['avgHr', 'maxHr'] as const) if (f[k] && (Number(f[k]) < 30 || Number(f[k]) > 240)) e[k] = '心率範圍 30–240 bpm';
    if (f.avgHr && f.maxHr && Number(f.maxHr) < Number(f.avgHr)) e.maxHr = '最大心率不應低於平均心率';
    return e;
  };

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      document.querySelector(`[data-field="${Object.keys(e)[0]}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const input: RideInput = {
        ...initial,
        title: f.title.trim(), date: f.date, start_time: f.start_time || null, ride_type: f.ride_type,
        start_location: f.start_location.trim(), end_location: f.end_location.trim(), areas: f.areas,
        distance_km: round(Number(f.distance), 2), duration_sec: durationSec!, moving_time_sec: movingSec ?? null,
        avg_speed_manual: f.avgManual, avg_speed_kmh: f.avgManual ? num(f.avg) : autoAvg,
        max_speed_kmh: num(f.max), elevation_gain_m: f.elev ? Math.round(Number(f.elev)) : null,
        avg_hr: f.avgHr ? Math.round(Number(f.avgHr)) : null, max_hr: f.maxHr ? Math.round(Number(f.maxHr)) : null,
        reflection: f.reflection, mood: f.mood, weather: f.weather, notes: f.notes,
      };
      let ride = await store.saveRide(input, plan && showPlanner ? plannedToRouteInput(plan) : route === undefined ? undefined : route);
      // 照片：上傳新照片、更新說明
      const keyToId = new Map<string, string>();
      for (const p of photos) {
        if (p.id) {
          keyToId.set(p.key, p.id);
          const orig = existingPhotos.find((x) => x.id === p.id);
          if (orig && orig.caption !== p.caption) await store.updatePhoto(p.id, { caption: p.caption });
        } else if (p.blob) {
          const saved = await store.addPhoto(ride.id, p.blob, { caption: p.caption, width: p.width, height: p.height });
          keyToId.set(p.key, saved.id);
        }
      }
      const coverId = coverKey ? keyToId.get(coverKey) ?? null : null;
      if (coverId !== ride.cover_photo_id) {
        const { id, created_at: _c, updated_at: _u, has_route: _h, is_public: _p, ...rest } = ride;
        ride = await store.saveRide({ ...rest, id, cover_photo_id: coverId });
      }
      onSaved(ride);
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const src = (k: keyof GpxFieldSource) => (gpxSource[k] ? <span className="tag ml-1 bg-sea-100 text-sea-700 normal-case tracking-normal">GPX</span> : null);
  const err = (k: string) => errors[k] && <span className="mt-1 block text-xs font-semibold text-clay-500">{errors[k]}</span>;

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {extra}
      <Section title="基本資料" icon="📍">
        <div className="grid gap-4 sm:grid-cols-2">
          <div data-field="title" className="sm:col-span-2">
            <Field label="騎乘名稱 *"><input className="input" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="例如：河濱晨騎、風櫃嘴挑戰" maxLength={120} /></Field>
            {err('title')}
          </div>
          <div data-field="date"><Field label="騎乘日期 *"><input type="date" className="input" value={f.date} onChange={(e) => set('date', e.target.value)} /></Field>{err('date')}</div>
          <Field label="出發時間"><input type="time" className="input" value={f.start_time} onChange={(e) => set('start_time', e.target.value)} /></Field>
          <div className="sm:col-span-2">
            <span className="label">騎乘類型</span>
            <div className="flex flex-wrap gap-2">
              {RIDE_TYPES.map((t) => (
                <button type="button" key={t.value} onClick={() => set('ride_type', t.value)} className={`chip ${f.ride_type === t.value ? 'chip-on' : ''}`}>{t.emoji} {t.label}</button>
              ))}
            </div>
          </div>
          {showPlanner ? (
            <div className="sm:col-span-2">
              <RoutePlanner
                startName={f.start_location}
                endName={f.end_location}
                onStartName={(v) => set('start_location', v)}
                onEndName={(v) => set('end_location', v)}
                plan={plan}
                onPlanned={(r) => {
                  setPlan(r?.plan ?? null);
                  if (r) {
                    setF((s) => ({ ...s, distance: String(Math.round(r.plan.distance_km * 10) / 10), elev: s.elev || (r.plan.ascent_m ? String(r.plan.ascent_m) : ''), areas: [...s.areas, ...r.areas.filter((a) => !s.areas.includes(a))] }));
                    setErrors((e) => { const { distance: _d, ...rest } = e; return rest; });
                  }
                }}
              />
            </div>
          ) : (
            <>
              <Field label="起點"><input className="input" value={f.start_location} onChange={(e) => set('start_location', e.target.value)} placeholder="例如：大稻埕碼頭" /></Field>
              <Field label="終點"><input className="input" value={f.end_location} onChange={(e) => set('end_location', e.target.value)} placeholder="例如：淡水老街" /></Field>
            </>
          )}
          <div className="sm:col-span-2"><span className="label">經過地區</span><AreaPicker value={f.areas} onChange={(v) => set('areas', v)} /></div>
        </div>
      </Section>

      <Section title="運動數據" icon="⏱️">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div data-field="distance"><Field label="騎乘距離（km）*">{src('distance')}<input inputMode="decimal" className="input" value={f.distance} onChange={(e) => set('distance', e.target.value)} placeholder="25.4" /></Field>{err('distance')}</div>
          <div data-field="duration"><Field label="騎乘時間 *" hint="時:分:秒，或直接輸入分鐘">{src('duration')}<input className="input" value={f.duration} onChange={(e) => set('duration', e.target.value)} placeholder="1:30:00" /></Field>{err('duration')}</div>
          <div data-field="moving"><Field label="移動時間（選填）" hint="扣除休息停留">{src('moving')}<input className="input" value={f.moving} onChange={(e) => set('moving', e.target.value)} placeholder="1:15:00" /></Field>{err('moving')}</div>
          <div data-field="avg">
            <span className="label">平均速度（km/h）{src('avg')}</span>
            {f.avgManual ? (
              <input inputMode="decimal" className="input" value={f.avg} onChange={(e) => set('avg', e.target.value)} />
            ) : (
              <div className="input flex items-center justify-between bg-sand-100/60 text-ink-500">{autoAvg ?? '—'}<span className="text-xs">自動計算</span></div>
            )}
            <label className="mt-1 flex items-center gap-1.5 text-xs text-ink-500">
              <input type="checkbox" checked={f.avgManual} onChange={(e) => { set('avgManual', e.target.checked); if (e.target.checked && !f.avg && autoAvg) set('avg', String(autoAvg)); }} />
              手動覆寫（例如使用碼錶的數值）
            </label>
            {err('avg')}
          </div>
          <div data-field="max"><Field label="最高速度（km/h）">{src('max')}<input inputMode="decimal" className="input" value={f.max} onChange={(e) => set('max', e.target.value)} /></Field>{err('max')}</div>
          <div data-field="elev"><Field label="累積爬升（m）">{src('elev')}<input inputMode="numeric" className="input" value={f.elev} onChange={(e) => set('elev', e.target.value)} /></Field>{err('elev')}</div>
          <div data-field="avgHr"><Field label="平均心率（選填）">{src('avgHr')}<input inputMode="numeric" className="input" value={f.avgHr} onChange={(e) => set('avgHr', e.target.value)} placeholder="bpm" /></Field>{err('avgHr')}</div>
          <div data-field="maxHr"><Field label="最大心率（選填）">{src('maxHr')}<input inputMode="numeric" className="input" value={f.maxHr} onChange={(e) => set('maxHr', e.target.value)} placeholder="bpm" /></Field>{err('maxHr')}</div>
        </div>
      </Section>

      <Section title="日記內容" icon="📔">
        <div className="grid gap-4">
          <Field label="騎乘心得"><textarea className="input min-h-[120px] font-body leading-relaxed" value={f.reflection} onChange={(e) => set('reflection', e.target.value)} placeholder="今天的風、路上的風景、遇到的人…" /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <span className="label">當日心情</span>
              <div className="flex flex-wrap gap-1.5">
                {MOODS.map((m) => <button type="button" key={m.value} onClick={() => set('mood', f.mood === m.value ? null : m.value)} className={`chip ${f.mood === m.value ? 'chip-on' : ''}`} title={m.label}>{m.emoji} {m.label}</button>)}
              </div>
            </div>
            <div>
              <span className="label">天氣</span>
              <div className="flex flex-wrap gap-1.5">
                {WEATHERS.map((w) => <button type="button" key={w.value} onClick={() => set('weather', f.weather === w.value ? null : w.value)} className={`chip ${f.weather === w.value ? 'chip-on' : ''}`}>{w.emoji} {w.label}</button>)}
              </div>
            </div>
          </div>
          <Field label="備註（私人，不會出現在分享頁）"><textarea className="input min-h-[70px]" value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="車況、補給、裝備…" /></Field>
        </div>
      </Section>

      <Section title="照片" icon="📷">
        <PhotoManager
          items={photos}
          coverKey={coverKey}
          onChange={setPhotos}
          onCover={setCoverKey}
          onDeleteExisting={async (it) => { if (it.id) await store.deletePhoto(it.id); }}
        />
      </Section>

      {saveError && <div className="rounded-2xl bg-clay-300/30 px-4 py-3 text-sm text-clay-500">儲存失敗：{saveError}</div>}
      <div className="h-16" aria-hidden />
      <div className="fixed bottom-20 right-3 z-30 flex justify-end gap-2 md:bottom-6 md:right-10">
        <div className="paper flex gap-2 p-2">
          {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>取消</button>}
          <button type="submit" className="btn-primary min-w-[8rem]" disabled={saving}>{saving ? '儲存中…' : submitLabel}</button>
        </div>
      </div>
    </form>
  );
}

function Section({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <section className="paper p-5 md:p-6">
      <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><span>{icon}</span>{title}</h2>
      {children}
    </section>
  );
}

/** 將 Ride 轉為可編輯的 RideInput */
export function rideToInput(r: Ride): RideInput {
  const { created_at: _c, updated_at: _u, has_route: _h, is_public: _p, ...rest } = r;
  return rest;
}

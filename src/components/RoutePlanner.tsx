import { useRef, useState } from 'react';
import { isChunkError, reloadForNewVersion } from '@/lib/chunkReload';
import { RIVERSIDE_PLACES, districtsAlong, planBikeRoute, searchPlaces, type Place, type PlannedRoute } from '@/lib/routing';

export interface PlanResult {
  plan: PlannedRoute;
  areas: string[];
}

interface Props {
  startName: string;
  endName: string;
  onStartName: (v: string) => void;
  onEndName: (v: string) => void;
  /** 計算完成（或清除時傳 null） */
  onPlanned: (r: PlanResult | null) => void;
  plan: PlannedRoute | null;
}

interface Stop { key: number; name: string; place: Place | null }
let seq = 1;

/** 起點／途經點／終點輸入，按一下自動算出騎乘距離 */
export function RoutePlanner({ startName, endName, onStartName, onEndName, onPlanned, plan }: Props) {
  const [start, setStart] = useState<Place | null>(null);
  const [end, setEnd] = useState<Place | null>(null);
  const [vias, setVias] = useState<Stop[]>([]);
  const [roundTrip, setRoundTrip] = useState(false);
  const [riverside, setRiverside] = useState(() => localStorage.getItem('mci-riverside') !== '0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const viasReady = vias.every((v) => v.place);
  const ready = !!start && !!end && viasReady;
  const sameSpot = start && end && start.lon === end.lon && start.lat === end.lat && vias.length === 0 && !roundTrip;

  const invalidate = () => { if (plan) onPlanned(null); };

  const calc = async () => {
    if (!start || !end) return;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setBusy(true);
    setError(null);
    try {
      const mids = vias.map((v) => v.place!);
      const pts = [start, ...mids, end, ...(roundTrip ? [...mids].reverse().concat(start) : [])];
      const p = await planBikeRoute(pts, ac.signal, riverside);
      const areas = await districtsAlong(p.coords);
      onPlanned({ plan: p, areas });
    } catch (e) {
      if (isChunkError(e) && reloadForNewVersion()) return;
      if ((e as Error).name !== 'AbortError') setError(isChunkError(e) ? '網站剛更新，請重新整理頁面後再試一次' : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <PlaceField label="起點" icon="🟢" value={startName} place={start} placeholder="例如：大稻埕碼頭"
          onText={(v) => { onStartName(v); setStart(null); invalidate(); }}
          onPick={(p) => { onStartName(p.name); setStart(p); invalidate(); }} />
        <PlaceField label="終點" icon="🏁" value={endName} place={end} placeholder="例如：淡水老街"
          onText={(v) => { onEndName(v); setEnd(null); invalidate(); }}
          onPick={(p) => { onEndName(p.name); setEnd(p); invalidate(); }} />
      </div>

      {vias.map((v, i) => (
        <div key={v.key} className="flex items-end gap-2">
          <PlaceField className="flex-1" label={`途經點 ${i + 1}`} icon="📍" value={v.name} place={v.place} placeholder="例如：關渡大橋"
            onText={(t) => { setVias((s) => s.map((x) => (x.key === v.key ? { ...x, name: t, place: null } : x))); invalidate(); }}
            onPick={(p) => { setVias((s) => s.map((x) => (x.key === v.key ? { ...x, name: p.name, place: p } : x))); invalidate(); }} />
          <button type="button" className="btn-ghost mb-0.5 shrink-0 px-3" aria-label={`移除途經點 ${i + 1}`}
            onClick={() => { setVias((s) => s.filter((x) => x.key !== v.key)); invalidate(); }}>✕</button>
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-2">
        {vias.length < 5 && (
          <button type="button" className="chip text-xs" onClick={() => { setVias((s) => [...s, { key: seq++, name: '', place: null }]); invalidate(); }}>＋ 途經點</button>
        )}
        <label className="chip cursor-pointer text-xs">
          <input type="checkbox" className="mr-1" checked={roundTrip} onChange={(e) => { setRoundTrip(e.target.checked); invalidate(); }} />
          原路來回
        </label>
        <label className="chip cursor-pointer text-xs" title="優先走自行車專用道（河濱車道），避開大馬路">
          <input type="checkbox" className="mr-1" checked={riverside} onChange={(e) => { setRiverside(e.target.checked); localStorage.setItem('mci-riverside', e.target.checked ? '1' : '0'); invalidate(); }} />
          🌊 河濱優先
        </label>
        <button type="button" className="btn-primary ml-auto" disabled={!ready || busy || !!sameSpot} onClick={calc}>
          {busy ? '計算中…' : '🧭 自動計算距離'}
        </button>
      </div>

      {!ready && (startName || endName) && (
        <p className="text-xs text-ink-400">輸入地名後按 🔍 搜尋，從清單選一個地點，就能自動計算距離。也可以只打字當作名稱，距離自己填。</p>
      )}
      {sameSpot && <p className="text-xs text-ink-400">起點和終點相同時，請加上途經點或勾選「原路來回」。</p>}
      {error && <p className="text-xs font-semibold text-clay-500">{error}</p>}
      {plan && (
        <div className="rounded-2xl bg-leaf-100/70 px-4 py-3 text-sm">
          <div className="font-bold">
            {plan.method === 'river' ? '🌊 河濱優先路線約 ' : plan.method === 'osm' ? '🚲 自行車路線約 ' : '📏 直線估算約 '}
            {plan.distance_km.toFixed(1)} km，已填入距離{plan.ascent_m ? `（爬升約 ${plan.ascent_m} m）` : ''}
          </div>
          <div className="mt-0.5 text-xs text-ink-500">
            {plan.method === 'river' && '優先沿著河邊、走自行車道（河濱車道），避開沒有自行車道的馬路；依 OpenStreetMap 資料由 BRouter 計算。'}
            {plan.method === 'osm' && (riverside ? '河濱優先的路線服務暫時連不上，改用一般自行車路線，可能會抄馬路、比河濱短一點。' : '依 OpenStreetMap 一般自行車路網計算，可能會走馬路。')}
            {plan.method === 'straight' && '路線服務暫時連不上，先用直線距離 × 1.25 估算；可以稍後再按一次。'}
            {plan.method !== 'straight' && ' 如果路線跟你騎的不一樣，加幾個途經點（例如河濱公園）就會貼近；也可以直接改距離。路線會畫在島嶼和地圖上。'}
          </div>
          <button type="button" className="mt-1 text-xs font-semibold text-sea-600 underline" onClick={() => onPlanned(null)}>不要儲存這條路線</button>
        </div>
      )}
    </div>
  );
}

function PlaceField({ label, icon, value, place, placeholder, onText, onPick, className = '' }: {
  label: string; icon: string; value: string; place: Place | null; placeholder: string;
  onText: (v: string) => void; onPick: (p: Place) => void; className?: string;
}) {
  const [results, setResults] = useState<Place[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const search = async () => {
    const q = value.trim();
    setErr(null);
    if (!q) { setResults(RIVERSIDE_PLACES); return; }
    setLoading(true);
    try {
      const r = await searchPlaces(q);
      setResults(r);
      if (!r.length) setErr('找不到這個地點，換個關鍵字試試（例如加上「台北」或「新北」）');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <span className="label">{icon} {label}{place && <span className="ml-1 text-xs font-normal text-leaf-600">✓ 已定位</span>}</span>
      <div className="flex gap-2">
        <input className="input" value={value} placeholder={placeholder} aria-label={label}
          onChange={(e) => { onText(e.target.value); setResults(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } }} />
        <button type="button" className="btn-ghost shrink-0 px-3" onClick={search} disabled={loading} aria-label={`搜尋${label}`} title="搜尋地點">
          {loading ? '…' : '🔍'}
        </button>
      </div>
      {err && <p className="mt-1 text-xs text-clay-500">{err}</p>}
      {results && results.length > 0 && (
        <ul className="paper absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto p-1" role="listbox" aria-label={`${label}搜尋結果`}>
          {!value.trim() && <li className="px-3 py-1 text-xs text-ink-400">常用河濱點（也可以輸入任何地名搜尋）</li>}
          {results.map((p, i) => (
            <li key={`${p.name}-${i}`}>
              <button type="button" role="option" aria-selected={false} className="w-full rounded-xl px-3 py-2 text-left hover:bg-sand-100"
                onClick={() => { onPick(p); setResults(null); }}>
                <div className="text-sm font-semibold">{p.name}</div>
                {p.detail && <div className="truncate text-xs text-ink-400">{p.detail}</div>}
              </button>
            </li>
          ))}
          <li><button type="button" className="w-full px-3 py-1.5 text-left text-xs text-ink-400" onClick={() => setResults(null)}>關閉</button></li>
        </ul>
      )}
    </div>
  );
}

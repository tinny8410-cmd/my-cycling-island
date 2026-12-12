import { useEffect, useMemo, useState } from 'react';
import type { DataStore } from '@/data/store';
import type { Profile, Ride, RideRoute, ShareSettings } from '@/lib/types';
import { shareToken } from '@/lib/format';
import { simplify, trimEndpoints } from '@/lib/geo';
import { effectiveAvgSpeed } from '@/lib/stats';
import { renderShareCard } from '@/lib/shareImage';
import { downloadBlob } from '@/lib/image';
import { config } from '@/lib/config';
import { RouteMap } from './RouteMap';
import { Modal, useConfirm, useToast } from './ui';

export function shareUrl(token: string) {
  const base = `${window.location.origin}${import.meta.env.BASE_URL}`.replace(/\/$/, '');
  return config.router === 'hash' ? `${base}/#/share/${token}` : `${base}/share/${token}`;
}

export function publicRouteFor(route: RideRoute | null, radius: number): [number, number][] | null {
  if (!route) return null;
  const trimmed = trimEndpoints(route.points.map((p) => [p[0], p[1]] as [number, number]), radius);
  return trimmed.length >= 2 ? simplify(trimmed, 500) : null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  ride: Ride;
  route: RideRoute | null;
  coverUrl: string | null;
  store: DataStore;
  profile: Profile;
  onChanged: () => void;
}

export function SharePanel({ open, onClose, ride, route, coverUrl, store, profile, onChanged }: Props) {
  const [s, setS] = useState<ShareSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    store.getShare(ride.id).then((x) =>
      setS(x ?? { ride_id: ride.id, token: shareToken(), is_public: false, hide_radius_m: profile.default_hide_radius_m, show_reflection: false, show_photos: true, show_route: true, published_at: null }),
    );
  }, [open, ride.id, store, profile.default_hide_radius_m]);

  const previewRoute = useMemo(() => (s && route ? publicRouteFor(route, s.hide_radius_m) : null), [route, s?.hide_radius_m]);

  if (!s) return <Modal open={open} onClose={onClose} title="分享騎乘"><div className="p-6 text-center text-ink-400">載入中…</div></Modal>;

  const save = async (next: ShareSettings) => {
    setSaving(true);
    try {
      await store.saveShare(next, next.show_route ? publicRouteFor(route, next.hide_radius_m) : null);
      setS(next);
      onChanged();
    } catch (e) {
      toast(`儲存失敗：${(e as Error).message}`, 'err');
    } finally {
      setSaving(false);
    }
  };

  const togglePublic = async () => {
    if (!s.is_public) {
      const ok = await confirm({
        title: '確定要公開這筆紀錄？',
        message: (
          <div className="space-y-2 text-sm">
            <p>任何取得連結的人都能看到：名稱、日期、距離、時間、均速、爬升{s.show_route && '、路線（已隱藏起終點附近）'}{s.show_photos && '、照片'}{s.show_reflection && '、心得'}。</p>
            <p className="text-ink-400">不會公開：你的帳號、備註、心情、心率、其他紀錄。隨時可以取消公開。</p>
          </div>
        ),
        confirmText: '公開分享',
      });
      if (!ok) return;
      await save({ ...s, is_public: true, published_at: new Date().toISOString() });
      toast('已公開，可以複製連結分享了');
    } else {
      await save({ ...s, is_public: false });
      toast('已設為私人', 'info');
    }
  };

  const regenerate = async () => {
    const ok = await confirm({ title: '重新產生連結？', message: '舊的分享連結會立即失效。', confirmText: '重新產生', danger: true });
    if (ok) await save({ ...s, token: shareToken() });
  };

  const url = shareUrl(s.token);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); toast('已複製分享連結'); } catch { window.prompt('複製此連結：', url); }
  };

  const exportImage = async () => {
    setExporting(true);
    try {
      const blob = await renderShareCard({
        title: ride.title, date: ride.date, ride_type: ride.ride_type, distance_km: ride.distance_km, duration_sec: ride.duration_sec,
        avg_speed_kmh: effectiveAvgSpeed(ride), elevation_gain_m: ride.elevation_gain_m,
        route: s.show_route ? publicRouteFor(route, s.hide_radius_m) : null,
        cover_url: s.show_photos ? coverUrl : null, owner_name: profile.display_name,
      });
      const file = new File([blob], `my-cycling-island-${ride.date}.png`, { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.canShare?.({ files: [file] }) && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ files: [file], title: ride.title, text: s.is_public && store.canPublish ? url : undefined }).catch(() => downloadBlob(blob, file.name));
      } else downloadBlob(blob, file.name);
    } catch (e) {
      toast(`匯出失敗：${(e as Error).message}`, 'err');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="分享騎乘" wide>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-4">
          <div className={`rounded-2xl p-4 ${s.is_public ? 'bg-leaf-100' : 'bg-sand-100'}`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-display text-lg font-bold">{s.is_public ? '🌍 公開中' : '🔒 私人'}</div>
                <div className="text-xs text-ink-500">{s.is_public ? '知道連結的人都可以查看' : '只有你可以查看（預設）'}</div>
              </div>
              <button className={s.is_public ? 'btn-ghost' : 'btn-primary'} onClick={togglePublic} disabled={saving}>{s.is_public ? '設為私人' : '公開分享'}</button>
            </div>
            {!store.canPublish && (
              <p className="mt-3 rounded-xl bg-white/70 p-2 text-xs text-ink-500">
                ⚠️ 目前為<b>本機模式</b>：資料只存在這個瀏覽器，分享連結<b>只能在此瀏覽器預覽</b>，其他人無法開啟。設定 Supabase 後即可產生真正的公開連結（見 README）。分享圖片匯出不受影響。
              </p>
            )}
          </div>

          <div className="space-y-2">
            <div className="label">公開內容</div>
            <Toggle label="顯示 GPS 路線" checked={s.show_route} disabled={!route} onChange={(v) => save({ ...s, show_route: v })} hint={!route ? '此紀錄沒有 GPS 路線' : undefined} />
            <Toggle label="顯示照片" checked={s.show_photos} onChange={(v) => save({ ...s, show_photos: v })} />
            <Toggle label="顯示騎乘心得" checked={s.show_reflection} onChange={(v) => save({ ...s, show_reflection: v })} hint="備註、心情、心率永遠不會公開" />
          </div>

          {route && s.show_route && (
            <div>
              <div className="label">隱藏起點與終點附近</div>
              <div className="flex flex-wrap gap-1.5">
                {[0, 200, 500, 1000].map((r) => (
                  <button key={r} className={`chip text-xs ${s.hide_radius_m === r ? 'chip-on' : ''}`} onClick={() => save({ ...s, hide_radius_m: r })}>{r === 0 ? '不隱藏' : `${r} 公尺`}</button>
                ))}
              </div>
              <p className="mt-1 text-xs text-ink-400">避免洩漏住家、公司等私人地點。公開路線會裁掉圓圈內的軌跡。</p>
            </div>
          )}

          {s.is_public && (
            <div className="space-y-2">
              <div className="label">分享連結</div>
              <div className="flex gap-2">
                <input readOnly className="input text-xs" value={url} onFocus={(e) => e.target.select()} />
                <button className="btn-sea shrink-0" onClick={copy}>複製</button>
              </div>
              <div className="flex flex-wrap gap-2">
                <a className="btn-ghost text-xs" href={url} target="_blank" rel="noreferrer">預覽分享頁 ↗</a>
                <a className="btn-ghost text-xs" href={`https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" aria-disabled={!store.canPublish}>分享到 LINE</a>
                <button className="btn-ghost text-xs" onClick={regenerate}>重新產生連結</button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3">
          {route && s.show_route ? (
            <>
              <RouteMap className="h-64" routes={previewRoute ? [{ id: 'p', coords: previewRoute, highlighted: true }] : []} privacyRadiusM={0} showEndpoints={!!previewRoute} />
              <p className="text-xs text-ink-400">↑ 他人看到的公開路線{!previewRoute && '（路線太短，裁切後已無可顯示的部分）'}</p>
            </>
          ) : (
            <div className="grid h-64 place-items-center rounded-3xl border border-dashed border-sand-300 text-sm text-ink-400">不顯示路線</div>
          )}
          <button className="btn-primary w-full" onClick={exportImage} disabled={exporting}>{exporting ? '產生中…' : '🖼️ 匯出分享圖片（1080×1350）'}</button>
          <p className="text-xs text-ink-400">適合 Instagram 貼文 / LINE。圖片內容依上方的公開設定產生。</p>
        </div>
      </div>
    </Modal>
  );
}

function Toggle({ label, checked, onChange, disabled, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; hint?: string }) {
  return (
    <label className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 ${disabled ? 'opacity-50' : 'hover:bg-sand-100'}`}>
      <span><span className="text-sm font-semibold">{label}</span>{hint && <span className="block text-xs text-ink-400">{hint}</span>}</span>
      <input type="checkbox" className="h-5 w-5 accent-[#6c9150]" checked={checked && !disabled} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

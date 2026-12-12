import { useEffect, useRef, useState } from 'react';
import { useApp } from '@/app/AppContext';
import { PageHeader, Segmented, useConfirm, useToast } from '@/components/ui';
import { DEFAULT_MILESTONES } from '@/lib/constants';
import { LANDMARK_INFO } from '@/lib/island';
import type { Milestone, Profile, RenderMode } from '@/lib/types';
import { downloadBlob } from '@/lib/image';
import { validateBackup } from '@/data/store';
import { DEMO_MARK, loadDemoData } from '@/lib/demo';
import { cloudEnabled } from '@/lib/config';
import { hasWebGL } from '@/island/quality';

export default function Settings() {
  const { profile, saveProfile, store, rides, refresh, session, signOut } = useApp();
  const [p, setP] = useState<Profile>(profile);
  const [busy, setBusy] = useState<string | null>(null);
  const [withPhotos, setWithPhotos] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();
  const toast = useToast();
  useEffect(() => setP(profile), [profile]);
  const dirty = JSON.stringify(p) !== JSON.stringify(profile);
  const demoCount = rides.filter((r) => r.notes.startsWith(DEMO_MARK)).length;

  const setMilestone = (id: Milestone['id'], km: number) => setP({ ...p, milestones: p.milestones.map((m) => (m.id === id ? { ...m, km } : m)) });
  const save = async () => {
    if (p.milestones.some((m) => !isFinite(m.km) || m.km < 0 || m.km > 100000)) return toast('里程門檻需介於 0 – 100,000 km', 'err');
    if (!p.display_name.trim()) return toast('請輸入顯示名稱', 'err');
    try {
      await saveProfile({ ...p, display_name: p.display_name.trim() });
      toast('設定已儲存');
    } catch (e) {
      toast(`儲存失敗：${(e as Error).message}`, 'err');
    }
  };

  const exportBackup = async () => {
    if (!store) return;
    setBusy('export');
    try {
      const data = await store.exportBackup(withPhotos);
      downloadBlob(new Blob([JSON.stringify(data)], { type: 'application/json' }), `my-cycling-island-backup-${new Date().toISOString().slice(0, 10)}.json`);
      toast(`已匯出 ${data.rides.length} 筆紀錄${withPhotos ? `、${data.photos.length} 張照片` : ''}`);
    } catch (e) {
      toast(`匯出失敗：${(e as Error).message}`, 'err');
    } finally {
      setBusy(null);
    }
  };

  const importBackup = async (f: File | undefined) => {
    if (!f || !store) return;
    try {
      const data = JSON.parse(await f.text());
      if (!validateBackup(data)) throw new Error('這不是 My Cycling Island 的備份檔。');
      const mode = await confirm({
        title: '還原備份',
        message: <>備份包含 <b>{data.rides.length}</b> 筆紀錄、<b>{data.photos.length}</b> 張照片（{new Date(data.exported_at).toLocaleString('zh-TW')}）。<br /><br />「取代」會先刪除目前所有資料；按「取消」則改為詢問是否合併。</>,
        confirmText: '取代目前資料',
        danger: true,
      });
      let how: 'replace' | 'merge' | null = mode ? 'replace' : null;
      if (!how) {
        const merge = await confirm({ title: '合併備份？', message: '把備份中的紀錄加入目前資料（相同 ID 的紀錄會被備份版本覆蓋）。', confirmText: '合併' });
        how = merge ? 'merge' : null;
      }
      if (!how) return;
      setBusy('import');
      const res = await store.importBackup(data, how);
      await refresh();
      toast(`已還原 ${res.rides} 筆紀錄、${res.photos} 張照片。分享狀態已重設為私人。`);
    } catch (e) {
      toast(`還原失敗：${(e as Error).message}`, 'err');
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const removeDemo = async () => {
    if (!store) return;
    const ok = await confirm({ title: '刪除示範資料？', message: `將刪除 ${demoCount} 筆標記為示範的紀錄，你自己的紀錄不受影響。`, confirmText: '刪除示範資料', danger: true });
    if (!ok) return;
    setBusy('demo');
    for (const r of rides.filter((x) => x.notes.startsWith(DEMO_MARK))) await store.deleteRide(r.id);
    await refresh();
    setBusy(null);
    toast('已刪除示範資料', 'info');
  };

  return (
    <>
      <PageHeader eyebrow="Settings" title="個人設定" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="👤 個人資料">
          <label className="block"><span className="label">顯示名稱</span><input className="input" value={p.display_name} maxLength={40} onChange={(e) => setP({ ...p, display_name: e.target.value })} /></label>
          <p className="mt-1 text-xs text-ink-400">會顯示在島嶼首頁與公開分享頁（若你分享紀錄）。</p>
          <div className="mt-4 rounded-2xl bg-sand-100 p-3 text-sm">
            {store?.mode === 'supabase' ? (
              <div className="flex items-center justify-between gap-2">
                <span>☁️ 雲端模式 · {session?.user.email}</span>
                <button className="btn-ghost text-xs" onClick={signOut}>登出</button>
              </div>
            ) : (
              <span>💾 本機模式：資料儲存在此瀏覽器的 IndexedDB。{cloudEnabled() ? '' : '設定 Supabase 環境變數即可啟用登入、跨裝置同步與公開分享（見 README）。'}清除瀏覽器資料會刪除紀錄，請定期備份。</span>
            )}
          </div>
        </Card>

        <Card title="🏝️ 島嶼顯示">
          <span className="label">渲染模式</span>
          <Segmented<RenderMode> value={p.render_mode} onChange={(v) => setP({ ...p, render_mode: v })} options={[{ value: 'auto', label: '自動' }, { value: 'high', label: '高畫質' }, { value: 'low', label: '省電' }, { value: '2d', label: '2D 地圖' }]} />
          <p className="mt-2 text-xs text-ink-400">「自動」會依裝置效能選擇；手機預設省電 3D（關閉陰影、降低解析度），效能不足或不支援 WebGL 時改用 2D 地圖。{!hasWebGL() && ' ⚠️ 此瀏覽器不支援 WebGL，將使用 2D 地圖。'}</p>
        </Card>

        <Card title="🌱 島嶼成長門檻" className="lg:row-span-2">
          <p className="mb-3 text-sm text-ink-500">設定每個地標需要的累積里程。0 km 代表「完成第一次騎乘」。</p>
          <div className="space-y-2">
            {p.milestones.map((m) => (
              <div key={m.id} className="flex items-center gap-3 rounded-xl bg-sand-50 px-3 py-2">
                <div className="flex-1"><div className="text-sm font-semibold">{m.label}</div><div className="text-xs text-ink-400">{LANDMARK_INFO[m.id].description.slice(0, 22)}…</div></div>
                <input type="number" min={0} step={10} className="input w-28 text-right" value={m.km} onChange={(e) => setMilestone(m.id, Number(e.target.value))} aria-label={`${m.label} 門檻`} />
                <span className="text-sm text-ink-400">km</span>
              </div>
            ))}
          </div>
          <button className="mt-3 text-xs font-semibold text-ink-400 underline" onClick={() => setP({ ...p, milestones: DEFAULT_MILESTONES })}>恢復預設門檻</button>
        </Card>

        <Card title="🔒 隱私與資料">
          <label className="block"><span className="label">分享時預設隱藏起終點範圍</span>
            <select className="input" value={p.default_hide_radius_m} onChange={(e) => setP({ ...p, default_hide_radius_m: Number(e.target.value) })}>
              {[0, 200, 300, 500, 1000].map((r) => <option key={r} value={r}>{r === 0 ? '不隱藏' : `${r} 公尺`}</option>)}
            </select>
          </label>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={p.keep_gpx_raw} onChange={(e) => setP({ ...p, keep_gpx_raw: e.target.checked })} /> 匯入 GPX 時預設保留原始檔</label>
          <label className="mt-3 block"><span className="label">Mountain Climber 成就：單次爬升目標</span>
            <div className="flex items-center gap-2"><input type="number" min={100} step={50} className="input w-32" value={p.climb_goal_m} onChange={(e) => setP({ ...p, climb_goal_m: Math.max(100, Number(e.target.value)) })} /><span className="text-sm text-ink-400">公尺</span></div>
          </label>
        </Card>
      </div>

      <div className="fixed bottom-20 right-3 z-30 flex justify-end md:bottom-6 md:right-10">
        <div className="paper flex items-center gap-3 p-2 pl-4">
          <span className="text-sm text-ink-400">{dirty ? '有未儲存的變更' : '所有設定已儲存'}</span>
          <button className="btn-primary" disabled={!dirty} onClick={save}>儲存設定</button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 pb-16 lg:grid-cols-2">
        <Card title="💾 備份與還原">
          <p className="text-sm text-ink-500">匯出包含所有紀錄、GPS 路線、照片與設定的 JSON 檔，可在任何裝置（本機或雲端模式）還原。</p>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={withPhotos} onChange={(e) => setWithPhotos(e.target.checked)} /> 包含照片（檔案會比較大）</label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={exportBackup} disabled={!!busy}>{busy === 'export' ? '匯出中…' : '⬇️ 匯出備份'}</button>
            <button className="btn-ghost" onClick={() => fileRef.current?.click()} disabled={!!busy}>{busy === 'import' ? '還原中…' : '⬆️ 從備份還原'}</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => importBackup(e.target.files?.[0])} />
          </div>
        </Card>
        <Card title="🧪 示範資料">
          <p className="text-sm text-ink-500">示範資料是標記為「{DEMO_MARK}」的真實紀錄，用來體驗島嶼成長、統計與成就。目前有 {demoCount} 筆。</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn-ghost" disabled={!!busy} onClick={async () => { if (!store) return; setBusy('demo'); try { const n = await loadDemoData(store); await refresh(); toast(`已載入 ${n} 筆示範紀錄`); } catch (e) { toast((e as Error).message, 'err'); } finally { setBusy(null); } }}>載入示範資料</button>
            <button className="btn-danger" disabled={!demoCount || !!busy} onClick={removeDemo}>刪除所有示範資料</button>
          </div>
        </Card>
      </div>
    </>
  );
}

function Card({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return <section className={`paper p-5 ${className}`}><h2 className="mb-3 text-lg font-bold">{title}</h2>{children}</section>;
}

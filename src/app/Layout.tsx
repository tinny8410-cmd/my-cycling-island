import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useApp } from './AppContext';
import { fmtKm } from '@/lib/format';
import { Celebration } from '@/components/Celebration';

const NAV = [
  { to: '/', label: '島嶼', short: '島嶼', en: 'Home', icon: '🏝️' },
  { to: '/rides', label: '騎乘紀錄', short: '紀錄', en: 'Rides', icon: '🚲' },
  { to: '/journal', label: '騎乘日記', short: '日記', en: 'Journal', icon: '📔' },
  { to: '/routes', label: '騎乘路線', en: 'Routes', icon: '🗺️' },
  { to: '/stats', label: '數據統計', en: 'Statistics', icon: '📊' },
  { to: '/achievements', label: '成就收藏', en: 'Achievements', icon: '🏅' },
  { to: '/settings', label: '個人設定', en: 'Settings', icon: '⚙️' },
];

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="h-10 w-10 drop-shadow" />
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-lg font-extrabold text-ink-700">My Cycling Island</div>
          <div className="mt-0.5 text-[11px] font-semibold tracking-wider text-ink-400">個人單車島嶼日記</div>
        </div>
      )}
    </div>
  );
}

export function Layout() {
  const { island, store, error } = useApp();
  const [more, setMore] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  const isHome = loc.pathname === '/';
  useEffect(() => setMore(false), [loc.pathname]);

  return (
    <div className="flex min-h-full">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-sand-200/80 bg-sand-50/60 px-4 py-6 backdrop-blur md:flex">
        <NavLink to="/" className="mb-8 px-2"><Logo /></NavLink>
        <nav className="flex flex-1 flex-col gap-1" aria-label="主要導覽">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] font-semibold transition ${isActive ? 'bg-white text-ink-700 shadow-card' : 'text-ink-500 hover:bg-sand-100 hover:text-ink-700'}`
              }
            >
              <span className="text-lg transition group-hover:scale-110">{n.icon}</span>
              <span className="flex-1">{n.label}</span>
              <span className="text-[9px] font-bold uppercase tracking-wider text-ink-400/70">{n.en}</span>
            </NavLink>
          ))}
        </nav>
        <button onClick={() => nav('/rides/new')} className="btn-primary mb-4 w-full">＋ 新增騎乘</button>
        <div className="paper-flat p-3 text-xs">
          <div className="flex justify-between font-semibold text-ink-500">
            <span>島嶼里程</span>
            <span className="font-display text-sm text-ink-700">{fmtKm(island.totalKm)} km</span>
          </div>
          {island.next ? (
            <>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-sand-200">
                <div className="h-full rounded-full bg-gradient-to-r from-leaf-400 to-sun-400" style={{ width: `${Math.max(4, island.next.progress * 100)}%` }} />
              </div>
              <div className="mt-1.5 text-ink-400">
                {island.next.km <= 0 ? '完成第一次騎乘' : `再 ${fmtKm(island.next.remainingKm)} km`} 解鎖「{island.next.label}」
              </div>
            </>
          ) : (
            <div className="mt-1 text-leaf-600">所有地標都已解鎖 ✨</div>
          )}
          <div className="mt-2 border-t border-sand-200 pt-2 text-[11px] text-ink-400">
            {store?.mode === 'supabase' ? '☁️ 雲端同步中' : '💾 本機模式（資料存在此瀏覽器）'}
          </div>
        </div>
      </aside>

      <main className={`min-w-0 flex-1 ${isHome ? '' : 'px-4 pb-28 pt-6 md:px-10 md:pb-12 md:pt-10'}`}>
        {!isHome && (
          <div className="mb-4 md:hidden"><NavLink to="/"><Logo /></NavLink></div>
        )}
        {error && !isHome && <div className="mb-4 rounded-2xl bg-clay-300/30 px-4 py-3 text-sm text-clay-500">⚠️ {error}</div>}
        {/* 頁面淡入：只用 opacity 的 CSS 動畫，避免 transform 影響 position: fixed 的子元素 */}
        <div key={loc.pathname} className={`page-fade ${isHome ? 'h-full' : 'mx-auto max-w-6xl'}`}>
          <Outlet />
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-sand-200 bg-sand-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="行動版導覽">
        <div className="grid grid-cols-5 items-end">
          {[NAV[0], NAV[1]].map((n) => <MobileTab key={n.to} {...n} />)}
          <div className="flex justify-center">
            <button onClick={() => nav('/rides/new')} aria-label="新增騎乘" className="-mt-6 grid h-14 w-14 place-items-center rounded-full bg-leaf-500 text-2xl text-white shadow-[0_4px_0_#54733e,0_10px_20px_-6px_rgba(0,0,0,.3)]">＋</button>
          </div>
          <MobileTab {...NAV[2]} />
          <button onClick={() => setMore((v) => !v)} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${more ? 'text-ink-700' : 'text-ink-400'}`}>
            <span className="text-xl">☰</span>更多
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {more && (
          <motion.div className="fixed inset-0 z-30 bg-ink-800/30 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)}>
            <motion.div className="paper absolute inset-x-3 bottom-24 grid grid-cols-2 gap-2 p-3" initial={{ y: 30 }} animate={{ y: 0 }} exit={{ y: 30 }} onClick={(e) => e.stopPropagation()}>
              {NAV.slice(3).map((n) => (
                <NavLink key={n.to} to={n.to} className="flex items-center gap-2 rounded-2xl bg-sand-100/80 px-4 py-3 font-semibold text-ink-600">
                  <span className="text-xl">{n.icon}</span>{n.label}
                </NavLink>
              ))}
              <NavLink to="/rides/import" className="flex items-center gap-2 rounded-2xl bg-sea-100 px-4 py-3 font-semibold text-sea-700">
                <span className="text-xl">🛰️</span>匯入 GPX
              </NavLink>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <Celebration />
    </div>
  );
}

function MobileTab({ to, short, icon }: { to: string; short?: string; icon: string }) {
  return (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive ? 'text-ink-700' : 'text-ink-400'}`}>
      <span className="text-xl">{icon}</span>
      {short}
    </NavLink>
  );
}

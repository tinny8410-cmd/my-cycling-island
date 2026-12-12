import { AnimatePresence, motion } from 'framer-motion';
import { useApp } from '@/app/AppContext';
import { ACHIEVEMENTS } from '@/lib/achievements';
import { LANDMARK_INFO } from '@/lib/island';
import type { LandmarkId } from '@/lib/types';
import { SPOT_BY_ID } from '@/lib/taipei';
import type { CelebrationKind } from '@/app/AppContext';
import { Badge } from './Badge';

const CONFETTI = ['#efc96c', '#86ad66', '#5f9fb2', '#d48a6b', '#c4dbae', '#f6dfa0'];

/** 解鎖成就 / 地標時的慶祝動畫 */
export function Celebration() {
  const { celebrations, dismissCelebration } = useApp();
  const c = celebrations[0];
  const ach = c?.kind === 'achievement' ? ACHIEVEMENTS.find((a) => a.code === c.code) : null;
  const sp = c?.kind === 'spot' ? SPOT_BY_ID[c.code] : null;
  const lm = c?.kind === 'landmark' ? LANDMARK_INFO[c.code as LandmarkId] : sp ? { name: sp.name, description: sp.description } : null;
  return (
    <AnimatePresence>
      {c && (ach || lm || c.kind === 'summary') && (
        <motion.div key={c.kind + c.code} className="fixed inset-0 z-[70] grid place-items-center bg-ink-800/45 p-6 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={dismissCelebration}>
          {Array.from({ length: 28 }).map((_, i) => (
            <motion.span
              key={i}
              className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-1.5 rounded-sm"
              style={{ background: CONFETTI[i % CONFETTI.length] }}
              initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
              animate={{ x: Math.cos((i / 28) * Math.PI * 2) * (180 + (i % 5) * 30), y: Math.sin((i / 28) * Math.PI * 2) * (160 + (i % 4) * 30) + 80, opacity: 0, rotate: 360 + i * 20 }}
              transition={{ duration: 1.6, ease: 'easeOut', delay: 0.15 }}
            />
          ))}
          <motion.div className="paper relative max-h-[calc(100dvh-3rem)] w-full max-w-sm overflow-y-auto p-6 text-center sm:p-8" initial={{ scale: 0.6, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 220, damping: 14 }} onClick={(e) => e.stopPropagation()}>
            <div className="washi" />
            {c.kind === 'summary' ? <Summary items={c.items ?? []} onClose={dismissCelebration} /> : <>
            <div className="mb-1 text-xs font-bold uppercase tracking-[0.25em] text-sea-500">{ach ? 'Achievement Unlocked' : sp ? 'New Spot' : 'Island Grows'}</div>
            <div className="my-4 flex justify-center">
              {ach ? (
                <motion.div initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ duration: 0.9, delay: 0.2 }}>
                  <Badge icon={ach.icon} tier={ach.tier} size={120} unlocked />
                </motion.div>
              ) : (
                <motion.div className="text-7xl" initial={{ y: 30, scale: 0 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', delay: 0.2 }}>{sp ? sp.emoji : '🏝️'}</motion.div>
              )}
            </div>
            <h2 className="text-2xl font-extrabold">{ach ? ach.title : `解鎖：${lm!.name}`}</h2>
            <div className="mt-1 font-display text-sm font-bold text-ink-400">{ach ? ach.name : sp ? `雙北景點 · ${sp.districts.join('、')}` : '新的地標出現在你的島嶼上'}</div>
            <p className="mt-3 text-ink-500">{ach ? ach.description : lm!.description}</p>
            <button className="btn-primary mt-6" onClick={dismissCelebration} autoFocus>
              {celebrations.length > 1 ? `太棒了！（還有 ${celebrations.length - 1} 個）` : '太棒了！'}
            </button>
            </>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Summary({ items, onClose }: { items: { kind: CelebrationKind; code: string }[]; onClose: () => void }) {
  const achs = items.filter((i) => i.kind === 'achievement').map((i) => ACHIEVEMENTS.find((a) => a.code === i.code)).filter(Boolean);
  const lms = items.filter((i) => i.kind === 'landmark').map((i) => LANDMARK_INFO[i.code as LandmarkId]).filter(Boolean);
  const sps = items.filter((i) => i.kind === 'spot').map((i) => SPOT_BY_ID[i.code]).filter(Boolean);
  return (
    <>
      <div className="mb-1 text-xs font-bold uppercase tracking-[0.25em] text-sea-500">Island Grows</div>
      <div className="my-3 text-6xl">🏝️✨</div>
      <h2 className="text-2xl font-extrabold">島嶼一口氣長大了！</h2>
      <p className="mt-2 text-ink-500">解鎖了 {achs.length} 枚徽章{lms.length > 0 && `、${lms.length} 個地標`}{sps.length > 0 && `、${sps.length} 個雙北景點`}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-1.5">
        {achs.map((a) => <span key={a!.code} className="chip text-xs" title={a!.description}>{a!.icon} {a!.title}</span>)}
        {lms.map((l) => <span key={l!.name} className="chip chip-on text-xs">🌱 {l!.name}</span>)}
        {sps.map((x) => <span key={x!.id} className="chip chip-on text-xs">{x!.emoji} {x!.name}</span>)}
      </div>
      <button className="btn-primary mt-6" onClick={onClose} autoFocus>去看看我的島嶼</button>
    </>
  );
}

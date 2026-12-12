import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useApp } from '@/app/AppContext';
import { Badge } from '@/components/Badge';
import { Modal, PageHeader, Segmented } from '@/components/ui';
import { fmtDate, fmtInt } from '@/lib/format';
import type { AchievementState } from '@/lib/achievements';

export default function Achievements() {
  const { achievements } = useApp();
  const [filter, setFilter] = useState<'all' | 'on' | 'off'>('all');
  const [open, setOpen] = useState<AchievementState | null>(null);
  const got = achievements.filter((a) => a.unlocked).length;
  const list = achievements.filter((a) => (filter === 'all' ? true : filter === 'on' ? a.unlocked : !a.unlocked));
  return (
    <>
      <PageHeader
        eyebrow="Achievements"
        title="成就收藏"
        subtitle={`已收集 ${got} / ${achievements.length} 枚紀念徽章 · 依真實紀錄自動判斷`}
        actions={<Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: '全部' }, { value: 'on', label: '已解鎖' }, { value: 'off', label: '未解鎖' }]} />}
      />
      <div className="paper mb-6 p-4">
        <div className="h-3 overflow-hidden rounded-full bg-sand-200"><motion.div className="h-full rounded-full bg-gradient-to-r from-leaf-400 via-sun-300 to-sun-400" initial={{ width: 0 }} animate={{ width: `${(got / achievements.length) * 100}%` }} transition={{ duration: 1 }} /></div>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {list.map((a, i) => (
          <motion.button
            key={a.def.code}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            onClick={() => setOpen(a)}
            className={`paper flex flex-col items-center p-4 text-center transition hover:-translate-y-1 ${a.unlocked ? '' : 'opacity-80'}`}
          >
            <Badge icon={a.def.icon} tier={a.def.tier} unlocked={a.unlocked} size={76} />
            <div className="mt-2 font-display font-bold leading-tight">{a.unlocked ? a.def.title : '？？？'}</div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-ink-400">{a.def.name}</div>
            {a.unlocked ? (
              <div className="mt-1 text-xs text-leaf-600">✓ {fmtDate(a.unlocked_at!, false)}</div>
            ) : (
              <div className="mt-2 w-full">
                <div className="h-1.5 overflow-hidden rounded-full bg-sand-200"><div className="h-full rounded-full bg-sea-400" style={{ width: `${Math.min(100, (a.current / a.target) * 100)}%` }} /></div>
                <div className="mt-1 text-[11px] text-ink-400">{fmtInt(a.current)} / {fmtInt(a.target)} {a.unit}</div>
              </div>
            )}
          </motion.button>
        ))}
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)}>
        {open && (
          <div className="text-center">
            <div className="flex justify-center"><Badge icon={open.def.icon} tier={open.def.tier} unlocked={open.unlocked} size={120} /></div>
            <h2 className="mt-3 text-2xl font-extrabold">{open.def.title}</h2>
            <div className="font-display text-sm font-bold text-ink-400">{open.def.name}</div>
            <p className="mt-2 text-ink-500">{open.def.description}</p>
            <div className="mt-4 rounded-2xl bg-sand-100 p-3 text-sm">
              {open.unlocked ? (
                <>🎉 於 <b>{fmtDate(open.unlocked_at!)}</b> 解鎖{open.ride_id && <> · <Link className="font-semibold text-sea-600 underline" to={`/rides/${open.ride_id}`} onClick={() => setOpen(null)}>查看那次騎乘</Link></>}</>
              ) : (
                <>目前進度：{fmtInt(open.current)} / {fmtInt(open.target)} {open.unit}</>
              )}
            </div>
            <button className="btn-ghost mt-4" onClick={() => setOpen(null)}>關閉</button>
          </div>
        )}
      </Modal>
    </>
  );
}

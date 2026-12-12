import { AnimatePresence, motion } from 'framer-motion';
import { useEffect } from 'react';

export function Lightbox({ photos, index, onIndex }: { photos: { url: string; caption: string }[]; index: number | null; onIndex: (i: number | null) => void }) {
  useEffect(() => {
    if (index == null) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onIndex(null);
      if (e.key === 'ArrowRight') onIndex((index + 1) % photos.length);
      if (e.key === 'ArrowLeft') onIndex((index - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [index, photos.length, onIndex]);
  const p = index != null ? photos[index] : null;
  return (
    <AnimatePresence>
      {p && (
        <motion.div className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-ink-800/90 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => onIndex(null)}>
          <motion.img key={p.url} src={p.url} alt={p.caption} className="max-h-[80vh] max-w-full rounded-2xl object-contain shadow-2xl" initial={{ scale: 0.96 }} animate={{ scale: 1 }} onClick={(e) => e.stopPropagation()} />
          {p.caption && <div className="mt-3 font-hand text-2xl text-sand-50">{p.caption}</div>}
          <div className="mt-2 text-xs text-sand-200">{index! + 1} / {photos.length}</div>
          {photos.length > 1 && (
            <>
              <button aria-label="上一張" className="absolute left-3 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-2xl text-white" onClick={(e) => { e.stopPropagation(); onIndex((index! - 1 + photos.length) % photos.length); }}>‹</button>
              <button aria-label="下一張" className="absolute right-3 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/20 text-2xl text-white" onClick={(e) => { e.stopPropagation(); onIndex((index! + 1) % photos.length); }}>›</button>
            </>
          )}
          <button aria-label="關閉" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white">✕</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

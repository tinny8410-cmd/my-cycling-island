import { AnimatePresence, motion } from 'framer-motion';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <div className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-sea-500">{eyebrow}</div>}
        <h1 className="text-3xl font-bold text-ink-700 md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-ink-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Stat({ label, value, unit, icon, tone = 'sand' }: { label: string; value: ReactNode; unit?: string; icon?: string; tone?: 'sand' | 'sea' | 'leaf' | 'sun' | 'clay' }) {
  const bg = { sand: 'bg-sand-100', sea: 'bg-sea-100', leaf: 'bg-leaf-100', sun: 'bg-sun-100', clay: 'bg-[#f6e3da]' }[tone];
  return (
    <div className="paper-flat flex items-center gap-3 p-3">
      {icon && <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg ${bg}`}>{icon}</div>}
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold text-ink-400">{label}</div>
        <div className="font-display text-xl font-bold leading-tight text-ink-700">
          {value}
          {unit && <span className="ml-1 text-sm font-semibold text-ink-400">{unit}</span>}
        </div>
      </div>
    </div>
  );
}

export function Empty({ icon = '🏝️', title, children }: { icon?: string; title: string; children?: ReactNode }) {
  return (
    <div className="paper mx-auto flex max-w-lg flex-col items-center gap-3 p-10 text-center">
      <div className="text-5xl">{icon}</div>
      <h2 className="text-xl font-bold">{title}</h2>
      {children && <div className="text-ink-500">{children}</div>}
    </div>
  );
}

export function Spinner({ label = '載入中…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 p-10 text-ink-500" role="status">
      <motion.span className="text-2xl" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.4, ease: 'linear' }}>🚲</motion.span>
      {label}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-ink-800/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`paper max-h-[92vh] w-full overflow-y-auto rounded-b-none p-6 sm:rounded-blob ${wide ? 'sm:max-w-3xl' : 'sm:max-w-md'}`}
            initial={{ y: 40, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 40, opacity: 0 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {title && <h2 className="mb-4 text-xl font-bold">{title}</h2>}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- Confirm dialog (promise based) ----------
interface ConfirmOpts { title: string; message: ReactNode; confirmText?: string; danger?: boolean }
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

// ---------- Toasts ----------
type Toast = { id: number; text: string; tone: 'ok' | 'err' | 'info' };
const ToastCtx = createContext<(text: string, tone?: Toast['tone']) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function UiProvider({ children }: { children: ReactNode }) {
  const [confirm, setConfirm] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ask = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setConfirm({ ...o, resolve })), []);
  const close = (v: boolean) => {
    confirm?.resolve(v);
    setConfirm(null);
  };
  const toast = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ConfirmCtx.Provider value={ask}>
      <ToastCtx.Provider value={toast}>
        {children}
        <Modal open={!!confirm} onClose={() => close(false)} title={confirm?.title}>
          <div className="mb-6 text-ink-600">{confirm?.message}</div>
          <div className="flex justify-end gap-2">
            <button className="btn-ghost" onClick={() => close(false)}>取消</button>
            <button className={confirm?.danger ? 'btn-danger' : 'btn-primary'} onClick={() => close(true)} autoFocus>
              {confirm?.confirmText ?? '確認'}
            </button>
          </div>
        </Modal>
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 10, opacity: 0 }}
                className={`pointer-events-auto rounded-full px-5 py-2.5 text-sm font-semibold shadow-soft ${t.tone === 'err' ? 'bg-clay-500 text-white' : t.tone === 'info' ? 'bg-sea-600 text-white' : 'bg-ink-700 text-sand-50'}`}
              >
                {t.text}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </ToastCtx.Provider>
    </ConfirmCtx.Provider>
  );
}

export function Field({ label, hint, children, className = '' }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-400">{hint}</span>}
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex rounded-full border border-sand-300 bg-sand-100/70 p-1" role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-full font-semibold transition ${size === 'sm' ? 'px-3 py-1 text-xs' : 'px-4 py-1.5 text-sm'} ${value === o.value ? 'bg-white text-ink-700 shadow-sm' : 'text-ink-500 hover:text-ink-700'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { compressImage } from '@/lib/image';
import { useConfirm, useToast } from './ui';

export interface PhotoItem {
  key: string;
  url: string;
  caption: string;
  /** 已存在的照片 id；待上傳者為 undefined */
  id?: string;
  blob?: Blob;
  width: number;
  height: number;
}

interface Props {
  items: PhotoItem[];
  coverKey: string | null;
  onChange: (items: PhotoItem[]) => void;
  onCover: (key: string | null) => void;
  /** 刪除已上傳照片（需要確認） */
  onDeleteExisting?: (item: PhotoItem) => Promise<void>;
}

export function PhotoManager({ items, coverKey, onChange, onCover, onDeleteExisting }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const toast = useToast();
  const confirm = useConfirm();

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files);
    setBusy(list.length);
    const added: PhotoItem[] = [];
    for (const f of list) {
      try {
        const { blob, width, height } = await compressImage(f);
        added.push({ key: crypto.randomUUID(), url: URL.createObjectURL(blob), caption: '', blob, width, height });
      } catch (e) {
        toast(`${f.name}：${(e as Error).message}`, 'err');
      }
      setBusy((b) => b - 1);
    }
    const next = [...items, ...added];
    onChange(next);
    if (!coverKey && next[0]) onCover(next[0].key);
    if (input.current) input.current.value = '';
  };

  const remove = async (it: PhotoItem) => {
    if (it.id) {
      const ok = await confirm({ title: '刪除照片？', message: '這張照片會從雲端/本機永久刪除，無法復原。', confirmText: '刪除', danger: true });
      if (!ok) return;
      await onDeleteExisting?.(it);
    } else {
      URL.revokeObjectURL(it.url);
    }
    const next = items.filter((x) => x.key !== it.key);
    onChange(next);
    if (coverKey === it.key) onCover(next[0]?.key ?? null);
  };

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((it) => (
          <motion.div layout key={it.key} className="group relative overflow-hidden rounded-2xl border border-sand-200 bg-white/70">
            <img src={it.url} alt={it.caption || '騎乘照片'} className="aspect-[4/3] w-full object-cover" />
            {coverKey === it.key && <span className="tag absolute left-2 top-2 bg-sun-300 text-ink-700">封面</span>}
            <div className="absolute right-2 top-2 flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
              {coverKey !== it.key && <button type="button" onClick={() => onCover(it.key)} className="rounded-full bg-white/90 px-2 py-1 text-xs font-semibold shadow">設為封面</button>}
              <button type="button" onClick={() => remove(it)} aria-label="刪除照片" className="rounded-full bg-white/90 px-2 py-1 text-xs font-semibold text-clay-500 shadow">刪除</button>
            </div>
            <input className="w-full border-t border-sand-200 bg-transparent px-2 py-1.5 text-sm focus:outline-none" placeholder="照片說明…" value={it.caption} onChange={(e) => onChange(items.map((x) => (x.key === it.key ? { ...x, caption: e.target.value } : x)))} />
            {!it.id && <span className="tag absolute bottom-10 left-2 bg-sea-100 text-sea-700">待上傳</span>}
          </motion.div>
        ))}
        <button type="button" onClick={() => input.current?.click()} className="grid aspect-[4/3] place-items-center rounded-2xl border-2 border-dashed border-sand-300 text-ink-400 transition hover:border-leaf-400 hover:bg-leaf-50 hover:text-leaf-600">
          <div className="text-center"><div className="text-3xl">📷</div><div className="text-sm font-semibold">{busy ? `處理中（${busy}）…` : '新增照片'}</div></div>
        </button>
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
      <p className="mt-2 text-xs text-ink-400">照片會自動壓縮並移除 EXIF（包含拍攝 GPS 位置），保護你的隱私。</p>
    </div>
  );
}

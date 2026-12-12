import { useState } from 'react';
import { AREA_PRESETS } from '@/lib/constants';

export function AreaPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const toggle = (a: string) => onChange(value.includes(a) ? value.filter((x) => x !== a) : [...value, a]);
  const presets = Object.values(AREA_PRESETS).flat();
  const extras = value.filter((v) => !presets.includes(v));
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {value.length === 0 && <span className="text-sm text-ink-400">尚未選擇（用於「地圖拓荒者」成就）</span>}
        {value.map((a) => (
          <button type="button" key={a} onClick={() => toggle(a)} className="chip chip-on text-xs">{a} ✕</button>
        ))}
        <button type="button" onClick={() => setOpen((v) => !v)} className="chip text-xs">{open ? '收起' : '＋ 選擇地區'}</button>
      </div>
      {open && (
        <div className="mt-2 space-y-3 rounded-2xl border border-sand-200 bg-sand-50 p-3">
          {Object.entries(AREA_PRESETS).map(([city, list]) => (
            <div key={city}>
              <div className="mb-1 text-xs font-bold text-ink-400">{city}</div>
              <div className="flex flex-wrap gap-1.5">
                {list.map((a) => (
                  <button type="button" key={a} onClick={() => toggle(a)} className={`chip text-xs ${value.includes(a) ? 'chip-on' : ''}`}>{a}</button>
                ))}
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <input className="input" placeholder="其他地區，例如：宜蘭頭城" value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); const c = custom.trim(); if (c && !value.includes(c)) onChange([...value, c]); setCustom(''); }
            }} />
            <button type="button" className="btn-ghost shrink-0" onClick={() => { const c = custom.trim(); if (c && !value.includes(c)) onChange([...value, c]); setCustom(''); }}>加入</button>
          </div>
          {extras.length > 0 && <div className="text-xs text-ink-400">自訂地區：{extras.join('、')}</div>}
        </div>
      )}
    </div>
  );
}

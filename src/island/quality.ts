import type { RenderMode } from '@/lib/types';

export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** 依裝置能力決定渲染品質 */
export function resolveQuality(mode: RenderMode): 'high' | 'low' | '2d' {
  if (mode === '2d' || !hasWebGL()) return '2d';
  if (mode === 'high' || mode === 'low') return mode;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 4;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (cores <= 2 || mem <= 2) return '2d';
  if (coarse || cores <= 4 || mem <= 4 || reduced) return 'low';
  return 'high';
}

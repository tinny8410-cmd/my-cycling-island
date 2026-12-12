export const fmtKm = (km: number, digits = 1) =>
  `${km.toLocaleString('zh-TW', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

export const fmtInt = (n: number) => Math.round(n).toLocaleString('zh-TW');

export function fmtDuration(sec: number | null | undefined, opts: { short?: boolean } = {}): string {
  if (sec == null || !isFinite(sec) || sec <= 0) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  if (opts.short) return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s).padStart(2, '0')}s`;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function fmtHours(sec: number): string {
  const h = sec / 3600;
  return h >= 100 ? fmtInt(h) : h.toFixed(1);
}

/** "1:23:45" | "83:10" | "45" (minutes) → seconds */
export function parseDuration(input: string): number | null {
  const s = input.trim();
  if (!s) return null;
  const parts = s.split(':').map((p) => p.trim());
  if (parts.some((p) => p === '' || !/^\d+(\.\d+)?$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.length === 1) return Math.round(nums[0] * 60);
  if (nums.length === 2) return Math.round(nums[0] * 3600 + nums[1] * 60);
  if (nums.length === 3) return Math.round(nums[0] * 3600 + nums[1] * 60 + nums[2]);
  return null;
}

export const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export function fmtDate(date: string, withWeekday = true): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return date;
  const wd = new Date(y, m - 1, d).getDay();
  return `${y}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}${withWeekday ? `（${WEEKDAYS[wd]}）` : ''}`;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function toLocalDateTime(ms: number): { date: string; time: string } {
  const d = new Date(ms);
  return {
    date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
}

export const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** URL-safe 隨機分享代碼（不可猜測） */
export function shareToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

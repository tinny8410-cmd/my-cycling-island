import { rideTypeMeta } from './constants';
import { fmtDate, fmtDuration, fmtInt, fmtKm } from './format';

export interface ShareCardData {
  title: string;
  date: string;
  ride_type: Parameters<typeof rideTypeMeta>[0];
  distance_km: number;
  duration_sec: number;
  avg_speed_kmh: number | null;
  elevation_gain_m: number | null;
  route: [number, number][] | null;
  cover_url: string | null;
  owner_name?: string | null;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((res) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 產生 1080×1350 的分享圖片（適合 Instagram / LINE） */
export async function renderShareCard(d: ShareCardData): Promise<Blob> {
  await document.fonts?.ready;
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const meta = rideTypeMeta(d.ride_type);
  const display = '"Baloo 2", "Noto Sans TC", sans-serif';
  const body = '"Noto Sans TC", sans-serif';

  ctx.fillStyle = '#f6efe0';
  ctx.fillRect(0, 0, W, H);

  // 封面
  const coverH = 640;
  ctx.save();
  roundRect(ctx, 48, 48, W - 96, coverH, 44);
  ctx.clip();
  const img = d.cover_url ? await loadImage(d.cover_url) : null;
  if (img) {
    const s = Math.max((W - 96) / img.width, coverH / img.height);
    const iw = img.width * s, ih = img.height * s;
    ctx.drawImage(img, 48 + (W - 96 - iw) / 2, 48 + (coverH - ih) / 2, iw, ih);
  } else {
    const g = ctx.createLinearGradient(0, 48, W, coverH);
    g.addColorStop(0, '#d6eaee');
    g.addColorStop(1, '#e0ecd4');
    ctx.fillStyle = g;
    ctx.fillRect(48, 48, W - 96, coverH);
    ctx.font = `220px ${body}`;
    ctx.textAlign = 'center';
    ctx.fillText(meta.emoji, W / 2, 48 + coverH / 2 + 80);
  }
  ctx.restore();

  // 路線縮圖（右下角貼紙）
  if (d.route && d.route.length > 1) {
    const box = { x: W - 48 - 300, y: 48 + coverH - 300 + 40, w: 280, h: 280 };
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.18)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = '#fbf8f1';
    roundRect(ctx, box.x, box.y, box.w, box.h, 32);
    ctx.fill();
    ctx.restore();
    const xs = d.route.map((p) => p[0]), ys = d.route.map((p) => p[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const kx = Math.cos(((minY + maxY) / 2) * (Math.PI / 180));
    const sw = (maxX - minX) * kx || 1e-6, sh = maxY - minY || 1e-6;
    const sc = Math.min((box.w - 60) / sw, (box.h - 60) / sh);
    const ox = box.x + (box.w - sw * sc) / 2, oy = box.y + (box.h - sh * sc) / 2;
    const P = (p: [number, number]) => [ox + (p[0] - minX) * kx * sc, oy + (maxY - p[1]) * sc] as const;
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.strokeStyle = '#d9663f';
    ctx.lineWidth = 7;
    ctx.beginPath();
    d.route.forEach((p, i) => { const [x, y] = P(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
    for (const [p, col] of [[d.route[0], '#6c9150'], [d.route[d.route.length - 1], '#bf6e50']] as const) {
      const [x, y] = P(p as [number, number]);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  // 標題
  let y = 48 + coverH + 90;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#5f9fb2';
  ctx.font = `700 30px ${body}`;
  ctx.fillText(`${fmtDate(d.date)}  ·  ${meta.emoji} ${meta.label}`, 72, y);
  y += 78;
  ctx.fillStyle = '#36332d';
  ctx.font = `800 64px ${display}`;
  let title = d.title;
  while (ctx.measureText(title).width > W - 144 && title.length > 2) title = title.slice(0, -2) + '…';
  ctx.fillText(title, 72, y);

  // 數據
  y += 60;
  const stats = [
    ['距離', fmtKm(d.distance_km), 'km'],
    ['時間', fmtDuration(d.duration_sec, { short: true }), ''],
    ['均速', d.avg_speed_kmh != null ? d.avg_speed_kmh.toFixed(1) : '—', 'km/h'],
    ['爬升', d.elevation_gain_m != null ? fmtInt(d.elevation_gain_m) : '—', 'm'],
  ];
  const cw = (W - 144 - 3 * 20) / 4;
  stats.forEach(([label, v, u], i) => {
    const x = 72 + i * (cw + 20);
    ctx.fillStyle = '#efe5cf';
    roundRect(ctx, x, y, cw, 150, 28);
    ctx.fill();
    ctx.fillStyle = '#7d786d';
    ctx.font = `700 26px ${body}`;
    ctx.fillText(label, x + 24, y + 46);
    ctx.fillStyle = '#36332d';
    ctx.font = `800 50px ${display}`;
    ctx.fillText(v, x + 24, y + 108);
    ctx.fillStyle = '#7d786d';
    ctx.font = `700 22px ${body}`;
    ctx.fillText(u, x + 24 + Math.min(cw - 80, measure(ctx, v, `800 50px ${display}`) + 8), y + 108);
  });

  // 頁尾
  ctx.fillStyle = '#7d786d';
  ctx.font = `700 28px ${display}`;
  ctx.fillText('🏝️ My Cycling Island', 72, H - 60);
  ctx.textAlign = 'right';
  ctx.font = `500 26px ${body}`;
  ctx.fillText(d.owner_name ? `${d.owner_name} 的單車島嶼日記` : '每一次出發，都是一段新的探索。', W - 72, H - 60);

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('圖片產生失敗'))), 'image/png'));
}

function measure(ctx: CanvasRenderingContext2D, text: string, font: string) {
  const prev = ctx.font;
  ctx.font = font;
  const w = ctx.measureText(text).width;
  ctx.font = prev;
  return w;
}

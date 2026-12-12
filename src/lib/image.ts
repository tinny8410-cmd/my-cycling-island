export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

/** 壓縮照片：長邊 ≤ maxSide，轉為 JPEG；同時移除 EXIF（含 GPS 位置資訊） */
export async function compressImage(file: Blob, maxSide = 1800, quality = 0.85): Promise<{ blob: Blob; width: number; height: number }> {
  if (!file.type.startsWith('image/')) throw new Error('只能上傳圖片檔案。');
  if (file.size > MAX_PHOTO_BYTES) throw new Error('照片超過 25 MB，請先縮小後再上傳。');
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions).catch(() => null);
  if (!bmp) throw new Error('無法讀取這張圖片（格式可能不支援，例如部分 HEIC）。');
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const width = Math.round(bmp.width * scale);
  const height = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0, width, height);
  bmp.close?.();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
  if (!blob) throw new Error('圖片壓縮失敗。');
  return { blob, width, height };
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

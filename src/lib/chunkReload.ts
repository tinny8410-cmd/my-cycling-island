/**
 * 網站更新後，舊頁面要載入的程式檔（含雜湊檔名）已不存在。
 * 偵測到這種錯誤時自動重新載入一次，換成新版；60 秒內不重複，避免無限重整。
 */
const KEY = 'mci-chunk-reload';

export function isChunkError(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(m);
}

export function reloadForNewVersion(): boolean {
  const last = Number(sessionStorage.getItem(KEY) || 0);
  if (Date.now() - last < 60_000) return false;
  sessionStorage.setItem(KEY, String(Date.now()));
  location.reload();
  return true;
}

export function installChunkReload() {
  window.addEventListener('vite:preloadError', (ev) => {
    if (reloadForNewVersion()) ev.preventDefault();
  });
  window.addEventListener('unhandledrejection', (ev) => {
    if (isChunkError(ev.reason)) reloadForNewVersion();
  });
}

/** React.lazy 的包裝：程式檔不存在時重新載入新版，而不是顯示錯誤 */
export function retryImport<T>(load: () => Promise<T>): () => Promise<T> {
  return () => load().catch((e) => {
    if (isChunkError(e) && reloadForNewVersion()) return new Promise<T>(() => {});
    throw e;
  });
}

import type {
  AchievementRecord, BackupFile, IslandProgressRecord, Profile, PublicRide, Ride, RideInput, RidePhoto, RideRoute, RouteInput, ShareSettings,
} from '@/lib/types';

/**
 * 資料存取介面。本機模式（IndexedDB）與雲端模式（Supabase）都實作同一介面，
 * UI 只依賴此介面，因此可以無痛切換或擴充其他後端。
 */
export interface DataStore {
  readonly mode: 'local' | 'supabase';

  listRides(): Promise<Ride[]>;
  getRide(id: string): Promise<Ride | null>;
  /** 新增或更新騎乘。route = undefined 表示不更動路線；null 表示移除路線 */
  saveRide(input: RideInput, route?: RouteInput | null): Promise<Ride>;
  deleteRide(id: string): Promise<void>;

  getRoute(rideId: string): Promise<RideRoute | null>;
  /** 所有路線的簡化預覽（Routes 頁面使用） */
  listRoutePreviews(): Promise<{ ride_id: string; preview: [number, number][]; bbox: RideRoute['bbox'] }[]>;
  findRouteByFingerprint(fp: string): Promise<string | null>;

  listPhotos(rideId: string): Promise<RidePhoto[]>;
  addPhoto(rideId: string, blob: Blob, meta: { caption: string; width: number; height: number }): Promise<RidePhoto>;
  updatePhoto(id: string, patch: { caption?: string; sort_order?: number }): Promise<void>;
  deletePhoto(id: string): Promise<void>;
  /** 每筆騎乘的封面網址（列表使用） */
  coverUrls(rides: Ride[]): Promise<Record<string, string>>;

  getShare(rideId: string): Promise<ShareSettings | null>;
  /** publicRoute：已依隱私設定裁切過的公開路線 */
  saveShare(settings: ShareSettings, publicRoute: [number, number][] | null): Promise<ShareSettings>;
  getPublicRide(token: string): Promise<PublicRide | null>;
  /** 本機模式無法提供他人可開啟的公開連結 */
  readonly canPublish: boolean;

  getProfile(): Promise<Profile>;
  saveProfile(p: Profile): Promise<void>;

  listAchievementRecords(): Promise<AchievementRecord[]>;
  upsertAchievementRecords(recs: AchievementRecord[]): Promise<void>;
  listIslandProgress(): Promise<IslandProgressRecord[]>;
  upsertIslandProgress(recs: IslandProgressRecord[]): Promise<void>;

  exportBackup(includePhotos: boolean): Promise<BackupFile>;
  importBackup(data: BackupFile, mode: 'merge' | 'replace'): Promise<{ rides: number; photos: number }>;
}

export function validateBackup(data: unknown): data is BackupFile {
  const d = data as BackupFile;
  return !!d && d.app === 'my-cycling-island' && d.version === 1 && Array.isArray(d.rides) && Array.isArray(d.routes) && Array.isArray(d.photos);
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result as string);
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(url: string): Promise<Blob> {
  const [head, body] = url.split(',');
  const mime = /data:([^;]+)/.exec(head)?.[1] ?? 'image/jpeg';
  const bin = atob(body);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

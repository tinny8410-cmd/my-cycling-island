import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AchievementRecord, BackupFile, IslandProgressRecord, Profile, PublicRide, Ride, RideInput, RidePhoto, RideRoute, RouteInput, ShareSettings,
} from '@/lib/types';
import { DEFAULT_PROFILE } from '@/lib/constants';
import { uid } from '@/lib/format';
import { blobToDataUrl, dataUrlToBlob, type DataStore } from './store';

interface StoredPhoto extends Omit<RidePhoto, 'url'> { blob: Blob }

interface Schema extends DBSchema {
  rides: { key: string; value: Ride };
  routes: { key: string; value: RideRoute; indexes: { fingerprint: string } };
  photos: { key: string; value: StoredPhoto; indexes: { ride_id: string } };
  shares: { key: string; value: ShareSettings & { public_route: [number, number][] | null }; indexes: { token: string } };
  kv: { key: string; value: unknown };
  achievements: { key: string; value: AchievementRecord };
  island: { key: string; value: IslandProgressRecord };
}

/** 本機模式：所有資料存在此瀏覽器的 IndexedDB，不會上傳到任何伺服器 */
export class LocalStore implements DataStore {
  readonly mode = 'local' as const;
  readonly canPublish = false;
  private dbp: Promise<IDBPDatabase<Schema>>;
  private urlCache = new Map<string, string>();

  constructor(name = 'my-cycling-island') {
    this.dbp = openDB<Schema>(name, 1, {
      upgrade(db) {
        db.createObjectStore('rides', { keyPath: 'id' });
        db.createObjectStore('routes', { keyPath: 'ride_id' }).createIndex('fingerprint', 'fingerprint');
        db.createObjectStore('photos', { keyPath: 'id' }).createIndex('ride_id', 'ride_id');
        db.createObjectStore('shares', { keyPath: 'ride_id' }).createIndex('token', 'token');
        db.createObjectStore('kv');
        db.createObjectStore('achievements', { keyPath: 'code' });
        db.createObjectStore('island', { keyPath: 'landmark' });
      },
    });
  }

  async listRides() {
    return (await this.dbp).getAll('rides');
  }

  async getRide(id: string) {
    return (await (await this.dbp).get('rides', id)) ?? null;
  }

  async saveRide(input: RideInput, route?: RouteInput | null): Promise<Ride> {
    const db = await this.dbp;
    const now = new Date().toISOString();
    const existing = input.id ? await db.get('rides', input.id) : undefined;
    const id = existing?.id ?? input.id ?? uid();
    const hasRoute = route === undefined ? !!existing?.has_route : route !== null;
    const ride: Ride = {
      ...input,
      id,
      has_route: hasRoute,
      is_public: existing?.is_public ?? false,
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };
    const tx = db.transaction(['rides', 'routes'], 'readwrite');
    await tx.objectStore('rides').put(ride);
    if (route === null) await tx.objectStore('routes').delete(id);
    else if (route) await tx.objectStore('routes').put({ ...route, ride_id: id });
    await tx.done;
    return ride;
  }

  async deleteRide(id: string) {
    const db = await this.dbp;
    const tx = db.transaction(['rides', 'routes', 'photos', 'shares'], 'readwrite');
    const photoKeys = await tx.objectStore('photos').index('ride_id').getAllKeys(id);
    for (const k of photoKeys) {
      await tx.objectStore('photos').delete(k);
      this.revoke(k);
    }
    await tx.objectStore('routes').delete(id);
    await tx.objectStore('shares').delete(id);
    await tx.objectStore('rides').delete(id);
    await tx.done;
  }

  async getRoute(rideId: string) {
    return (await (await this.dbp).get('routes', rideId)) ?? null;
  }

  async listRoutePreviews() {
    const all = await (await this.dbp).getAll('routes');
    return all.map((r) => ({ ride_id: r.ride_id, preview: r.preview, bbox: r.bbox }));
  }

  async findRouteByFingerprint(fp: string) {
    const r = await (await this.dbp).getFromIndex('routes', 'fingerprint', fp);
    return r?.ride_id ?? null;
  }

  private toPhoto(p: StoredPhoto): RidePhoto {
    let url = this.urlCache.get(p.id);
    if (!url) {
      url = URL.createObjectURL(p.blob);
      this.urlCache.set(p.id, url);
    }
    const { blob: _b, ...rest } = p;
    return { ...rest, url };
  }

  private revoke(id: string) {
    const u = this.urlCache.get(id);
    if (u) URL.revokeObjectURL(u);
    this.urlCache.delete(id);
  }

  async listPhotos(rideId: string) {
    const list = await (await this.dbp).getAllFromIndex('photos', 'ride_id', rideId);
    return list.sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)).map((p) => this.toPhoto(p));
  }

  async addPhoto(rideId: string, blob: Blob, meta: { caption: string; width: number; height: number }) {
    const db = await this.dbp;
    const count = (await db.getAllKeysFromIndex('photos', 'ride_id', rideId)).length;
    const p: StoredPhoto = { id: uid(), ride_id: rideId, caption: meta.caption, sort_order: count, width: meta.width, height: meta.height, created_at: new Date().toISOString(), blob };
    await db.put('photos', p);
    return this.toPhoto(p);
  }

  async updatePhoto(id: string, patch: { caption?: string; sort_order?: number }) {
    const db = await this.dbp;
    const p = await db.get('photos', id);
    if (p) await db.put('photos', { ...p, ...patch });
  }

  async deletePhoto(id: string) {
    const db = await this.dbp;
    const p = await db.get('photos', id);
    await db.delete('photos', id);
    this.revoke(id);
    if (p) {
      const ride = await db.get('rides', p.ride_id);
      if (ride?.cover_photo_id === id) await db.put('rides', { ...ride, cover_photo_id: null, updated_at: new Date().toISOString() });
    }
  }

  async coverUrls(rides: Ride[]) {
    const db = await this.dbp;
    const out: Record<string, string> = {};
    for (const r of rides) {
      if (!r.cover_photo_id) continue;
      const p = await db.get('photos', r.cover_photo_id);
      if (p) out[r.id] = this.toPhoto(p).url;
    }
    return out;
  }

  async getShare(rideId: string) {
    const s = await (await this.dbp).get('shares', rideId);
    if (!s) return null;
    const { public_route: _p, ...rest } = s;
    return rest;
  }

  async saveShare(settings: ShareSettings, publicRoute: [number, number][] | null) {
    const db = await this.dbp;
    await db.put('shares', { ...settings, public_route: publicRoute });
    const ride = await db.get('rides', settings.ride_id);
    if (ride) await db.put('rides', { ...ride, is_public: settings.is_public });
    return settings;
  }

  /** 本機模式僅能在同一瀏覽器預覽分享頁 */
  async getPublicRide(token: string): Promise<PublicRide | null> {
    const db = await this.dbp;
    const s = await db.getFromIndex('shares', 'token', token);
    if (!s || !s.is_public) return null;
    const r = await db.get('rides', s.ride_id);
    if (!r) return null;
    const photos = s.show_photos ? await this.listPhotos(r.id) : [];
    const profile = await this.getProfile();
    const cover = photos.find((p) => p.id === r.cover_photo_id) ?? photos[0];
    return {
      token, title: r.title, date: r.date, ride_type: r.ride_type, distance_km: r.distance_km, duration_sec: r.duration_sec,
      moving_time_sec: r.moving_time_sec, avg_speed_kmh: r.avg_speed_kmh, elevation_gain_m: r.elevation_gain_m,
      reflection: s.show_reflection ? r.reflection : null,
      route: s.show_route ? s.public_route : null,
      cover_url: s.show_photos ? cover?.url ?? null : null,
      photos: photos.map((p) => ({ url: p.url, caption: p.caption })),
      owner_name: profile.display_name || null,
    };
  }

  async getProfile(): Promise<Profile> {
    const p = (await (await this.dbp).get('kv', 'profile')) as Partial<Profile> | undefined;
    return { ...DEFAULT_PROFILE, ...(p ?? {}) };
  }

  async saveProfile(p: Profile) {
    await (await this.dbp).put('kv', p, 'profile');
  }

  async listAchievementRecords() {
    return (await this.dbp).getAll('achievements');
  }

  async upsertAchievementRecords(recs: AchievementRecord[]) {
    const db = await this.dbp;
    const tx = db.transaction('achievements', 'readwrite');
    for (const r of recs) await tx.store.put(r);
    await tx.done;
  }

  async listIslandProgress() {
    return (await this.dbp).getAll('island');
  }

  async upsertIslandProgress(recs: IslandProgressRecord[]) {
    const db = await this.dbp;
    const tx = db.transaction('island', 'readwrite');
    for (const r of recs) await tx.store.put(r);
    await tx.done;
  }

  async exportBackup(includePhotos: boolean): Promise<BackupFile> {
    const db = await this.dbp;
    const photos = includePhotos ? await db.getAll('photos') : [];
    return {
      app: 'my-cycling-island',
      version: 1,
      exported_at: new Date().toISOString(),
      profile: await this.getProfile(),
      rides: await db.getAll('rides'),
      routes: await db.getAll('routes'),
      photos: await Promise.all(photos.map(async ({ blob, ...p }) => ({ ...p, data_url: await blobToDataUrl(blob) }))),
      shares: (await db.getAll('shares')).map(({ public_route: _p, ...s }) => s),
    };
  }

  async importBackup(data: BackupFile, mode: 'merge' | 'replace') {
    const db = await this.dbp;
    if (mode === 'replace') {
      for (const s of ['rides', 'routes', 'photos', 'shares', 'achievements', 'island'] as const) await db.clear(s);
      this.urlCache.forEach((u) => URL.revokeObjectURL(u));
      this.urlCache.clear();
    }
    await this.saveProfile({ ...DEFAULT_PROFILE, ...data.profile });
    for (const r of data.rides) await db.put('rides', { ...r, is_public: false });
    for (const r of data.routes) await db.put('routes', r);
    for (const p of data.photos) {
      const { data_url, ...rest } = p;
      await db.put('photos', { ...rest, blob: await dataUrlToBlob(data_url) });
    }
    // 匯入時所有分享一律重設為私人，需重新確認才公開
    for (const s of data.shares ?? []) await db.put('shares', { ...s, is_public: false, public_route: null });
    return { rides: data.rides.length, photos: data.photos.length };
  }
}

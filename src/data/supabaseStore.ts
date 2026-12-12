import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AchievementRecord, BackupFile, IslandProgressRecord, Profile, PublicRide, Ride, RideInput, RidePhoto, RideRoute, RouteInput, ShareSettings,
} from '@/lib/types';
import { DEFAULT_PROFILE } from '@/lib/constants';
import { uid } from '@/lib/format';
import { blobToDataUrl, dataUrlToBlob, type DataStore } from './store';

const BUCKET = 'ride-photos';
const SIGNED_TTL = 60 * 60 * 6;

export function createSupabase(url: string, key: string): SupabaseClient {
  return createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } });
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data;
}

const RIDE_COLUMNS =
  'id,title,date,start_time,ride_type,start_location,end_location,areas,distance_km,duration_sec,moving_time_sec,avg_speed_kmh,avg_speed_manual,max_speed_kmh,elevation_gain_m,avg_hr,max_hr,reflection,mood,weather,notes,cover_photo_id,source,has_route,is_public,created_at,updated_at';

function normalizeRide(r: Record<string, unknown>): Ride {
  const num = (v: unknown) => (v == null ? null : Number(v));
  return {
    ...(r as unknown as Ride),
    start_time: r.start_time ? String(r.start_time).slice(0, 5) : null,
    distance_km: Number(r.distance_km),
    avg_speed_kmh: num(r.avg_speed_kmh),
    max_speed_kmh: num(r.max_speed_kmh),
    areas: (r.areas as string[]) ?? [],
  };
}

/** 雲端模式：Supabase PostgreSQL + Storage，資料受 RLS 保護 */
export class SupabaseStore implements DataStore {
  readonly mode = 'supabase' as const;
  readonly canPublish = true;
  constructor(private sb: SupabaseClient, private userId: string) {}

  async listRides() {
    const data = check(await this.sb.from('rides').select(RIDE_COLUMNS).order('date', { ascending: false }));
    return (data as Record<string, unknown>[]).map(normalizeRide);
  }

  async getRide(id: string) {
    const data = check(await this.sb.from('rides').select(RIDE_COLUMNS).eq('id', id).maybeSingle());
    return data ? normalizeRide(data as Record<string, unknown>) : null;
  }

  async saveRide(input: RideInput, route?: RouteInput | null) {
    const id = input.id ?? uid();
    const row: Record<string, unknown> = { ...input, id, user_id: this.userId };
    if (route !== undefined) row.has_route = route !== null;
    const saved = check(await this.sb.from('rides').upsert(row).select(RIDE_COLUMNS).single());
    if (route === null) check(await this.sb.from('ride_routes').delete().eq('ride_id', id));
    else if (route) check(await this.sb.from('ride_routes').upsert({ ...route, ride_id: id, user_id: this.userId }));
    return normalizeRide(saved as Record<string, unknown>);
  }

  async deleteRide(id: string) {
    const photos = check(await this.sb.from('ride_photos').select('storage_path').eq('ride_id', id)) as { storage_path: string }[];
    if (photos.length) await this.sb.storage.from(BUCKET).remove(photos.map((p) => p.storage_path));
    check(await this.sb.from('rides').delete().eq('id', id));
  }

  async getRoute(rideId: string) {
    const data = check(await this.sb.from('ride_routes').select('ride_id,points,preview,bbox,fingerprint,gpx_filename,gpx_raw').eq('ride_id', rideId).maybeSingle());
    return (data as RideRoute | null) ?? null;
  }

  async listRoutePreviews() {
    const data = check(await this.sb.from('ride_routes').select('ride_id,preview,bbox'));
    return data as { ride_id: string; preview: [number, number][]; bbox: RideRoute['bbox'] }[];
  }

  async findRouteByFingerprint(fp: string) {
    const data = check(await this.sb.from('ride_routes').select('ride_id').eq('fingerprint', fp).maybeSingle());
    return (data as { ride_id: string } | null)?.ride_id ?? null;
  }

  private async sign(paths: string[]): Promise<Record<string, string>> {
    if (!paths.length) return {};
    const { data, error } = await this.sb.storage.from(BUCKET).createSignedUrls(paths, SIGNED_TTL);
    if (error) throw new Error(error.message);
    const out: Record<string, string> = {};
    for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
    return out;
  }

  async listPhotos(rideId: string) {
    const rows = check(await this.sb.from('ride_photos').select('*').eq('ride_id', rideId).order('sort_order').order('created_at')) as (Omit<RidePhoto, 'url'> & { storage_path: string })[];
    const urls = await this.sign(rows.map((r) => r.storage_path));
    return rows.map(({ storage_path, ...r }) => ({ ...r, url: urls[storage_path] ?? '' }));
  }

  async addPhoto(rideId: string, blob: Blob, meta: { caption: string; width: number; height: number }) {
    const id = uid();
    const path = `${this.userId}/${rideId}/${id}.jpg`;
    const up = await this.sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
    if (up.error) throw new Error(up.error.message);
    const { count } = await this.sb.from('ride_photos').select('id', { count: 'exact', head: true }).eq('ride_id', rideId);
    const row = check(
      await this.sb.from('ride_photos').insert({ id, ride_id: rideId, user_id: this.userId, storage_path: path, caption: meta.caption, width: meta.width, height: meta.height, sort_order: count ?? 0 }).select('*').single(),
    ) as Omit<RidePhoto, 'url'> & { storage_path: string };
    const urls = await this.sign([path]);
    const { storage_path: _s, ...rest } = row;
    return { ...rest, url: urls[path] ?? '' };
  }

  async updatePhoto(id: string, patch: { caption?: string; sort_order?: number }) {
    check(await this.sb.from('ride_photos').update(patch).eq('id', id));
  }

  async deletePhoto(id: string) {
    const row = check(await this.sb.from('ride_photos').select('storage_path,ride_id').eq('id', id).maybeSingle()) as { storage_path: string; ride_id: string } | null;
    if (!row) return;
    await this.sb.storage.from(BUCKET).remove([row.storage_path]);
    check(await this.sb.from('ride_photos').delete().eq('id', id));
    await this.sb.from('rides').update({ cover_photo_id: null }).eq('id', row.ride_id).eq('cover_photo_id', id);
  }

  async coverUrls(rides: Ride[]) {
    const ids = rides.map((r) => r.cover_photo_id).filter(Boolean) as string[];
    if (!ids.length) return {};
    const rows = check(await this.sb.from('ride_photos').select('id,ride_id,storage_path').in('id', ids)) as { id: string; ride_id: string; storage_path: string }[];
    const urls = await this.sign(rows.map((r) => r.storage_path));
    const out: Record<string, string> = {};
    for (const r of rows) if (urls[r.storage_path]) out[r.ride_id] = urls[r.storage_path];
    return out;
  }

  async getShare(rideId: string) {
    const data = check(await this.sb.from('share_settings').select('ride_id,token,is_public,hide_radius_m,show_reflection,show_photos,show_route,published_at').eq('ride_id', rideId).maybeSingle());
    return (data as ShareSettings | null) ?? null;
  }

  async saveShare(settings: ShareSettings, publicRoute: [number, number][] | null) {
    check(await this.sb.from('share_settings').upsert({ ...settings, user_id: this.userId, public_route: publicRoute }));
    return settings;
  }

  async getPublicRide(token: string) {
    return fetchPublicRide(this.sb, token);
  }

  async getProfile(): Promise<Profile> {
    const data = check(await this.sb.from('profiles').select('display_name,settings').eq('id', this.userId).maybeSingle()) as { display_name: string; settings: Partial<Profile> } | null;
    return { ...DEFAULT_PROFILE, ...(data?.settings ?? {}), display_name: data?.display_name ?? DEFAULT_PROFILE.display_name };
  }

  async saveProfile(p: Profile) {
    const { display_name, ...settings } = p;
    check(await this.sb.from('profiles').upsert({ id: this.userId, display_name, settings }));
  }

  async listAchievementRecords() {
    return check(await this.sb.from('achievements').select('code,unlocked_at,seen')) as AchievementRecord[];
  }

  async upsertAchievementRecords(recs: AchievementRecord[]) {
    if (recs.length) check(await this.sb.from('achievements').upsert(recs.map((r) => ({ ...r, user_id: this.userId }))));
  }

  async listIslandProgress() {
    return check(await this.sb.from('island_progress').select('landmark,unlocked_at,seen')) as IslandProgressRecord[];
  }

  async upsertIslandProgress(recs: IslandProgressRecord[]) {
    if (recs.length) check(await this.sb.from('island_progress').upsert(recs.map((r) => ({ ...r, user_id: this.userId }))));
  }

  async exportBackup(includePhotos: boolean): Promise<BackupFile> {
    const rides = await this.listRides();
    const routes = check(await this.sb.from('ride_routes').select('ride_id,points,preview,bbox,fingerprint,gpx_filename,gpx_raw')) as RideRoute[];
    const photos: BackupFile['photos'] = [];
    if (includePhotos) {
      const rows = check(await this.sb.from('ride_photos').select('*')) as (Omit<RidePhoto, 'url'> & { storage_path: string })[];
      for (const { storage_path, ...p } of rows) {
        const { data } = await this.sb.storage.from(BUCKET).download(storage_path);
        if (data) photos.push({ ...p, data_url: await blobToDataUrl(data) });
      }
    }
    const shares = check(await this.sb.from('share_settings').select('ride_id,token,is_public,hide_radius_m,show_reflection,show_photos,show_route,published_at')) as ShareSettings[];
    return { app: 'my-cycling-island', version: 1, exported_at: new Date().toISOString(), profile: await this.getProfile(), rides, routes, photos, shares };
  }

  async importBackup(data: BackupFile, mode: 'merge' | 'replace') {
    if (mode === 'replace') {
      const ids = (check(await this.sb.from('rides').select('id')) as { id: string }[]).map((r) => r.id);
      for (const id of ids) await this.deleteRide(id);
      await this.sb.from('achievements').delete().eq('user_id', this.userId);
      await this.sb.from('island_progress').delete().eq('user_id', this.userId);
    }
    await this.saveProfile({ ...DEFAULT_PROFILE, ...data.profile });
    for (const r of data.rides) {
      const { has_route: _h, is_public: _p, created_at: _c, updated_at: _u, ...input } = r;
      const route = data.routes.find((x) => x.ride_id === r.id);
      const { ride_id: _rid, ...routeInput } = route ?? ({} as RideRoute);
      await this.saveRide({ ...input, cover_photo_id: null }, route ? routeInput : undefined);
    }
    let n = 0;
    for (const p of data.photos) {
      if (!data.rides.some((r) => r.id === p.ride_id)) continue;
      const added = await this.addPhoto(p.ride_id, await dataUrlToBlob(p.data_url), { caption: p.caption, width: p.width, height: p.height });
      n++;
      const ride = data.rides.find((r) => r.id === p.ride_id);
      if (ride?.cover_photo_id === p.id) await this.sb.from('rides').update({ cover_photo_id: added.id }).eq('id', p.ride_id);
    }
    return { rides: data.rides.length, photos: n };
  }
}

/** 公開頁面（未登入也可使用）：只透過 RPC 取得白名單欄位 */
export async function fetchPublicRide(sb: SupabaseClient, token: string): Promise<PublicRide | null> {
  const { data, error } = await sb.rpc('get_shared_ride', { p_token: token });
  if (error) throw new Error(error.message);
  if (!data) return null;
  const d = data as Omit<PublicRide, 'photos' | 'cover_url'> & { photos: { id: string; path: string; caption: string }[]; cover_photo_id: string | null };
  const paths = d.photos.map((p) => p.path);
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data: signed } = await sb.storage.from(BUCKET).createSignedUrls(paths, SIGNED_TTL);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  }
  const photos = d.photos.map((p) => ({ id: p.id, url: urls[p.path] ?? '', caption: p.caption })).filter((p) => p.url);
  const cover = photos.find((p) => p.id === d.cover_photo_id) ?? photos[0];
  return {
    token: d.token, title: d.title, date: d.date, ride_type: d.ride_type, distance_km: Number(d.distance_km), duration_sec: d.duration_sec,
    moving_time_sec: d.moving_time_sec, avg_speed_kmh: d.avg_speed_kmh == null ? null : Number(d.avg_speed_kmh), elevation_gain_m: d.elevation_gain_m,
    reflection: d.reflection, route: d.route, cover_url: cover?.url ?? null,
    photos: photos.map(({ url, caption }) => ({ url, caption })), owner_name: d.owner_name,
  };
}

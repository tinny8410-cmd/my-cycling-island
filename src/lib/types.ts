export type RideType =
  | 'leisure'
  | 'commute'
  | 'riverside'
  | 'climb'
  | 'long'
  | 'training'
  | 'gravel'
  | 'other';

export type Mood = 'great' | 'good' | 'okay' | 'tired' | 'tough';
export type Weather = 'sunny' | 'cloudy' | 'overcast' | 'rain' | 'windy' | 'hot' | 'cold';

/** [lon, lat, elevation(m)|null, timestamp(ms)|null] */
export type TrackPoint = [number, number, number | null, number | null];

export interface Ride {
  id: string;
  title: string;
  /** YYYY-MM-DD (local date) */
  date: string;
  /** HH:mm or null */
  start_time: string | null;
  ride_type: RideType;
  start_location: string;
  end_location: string;
  /** 經過的行政區 / 地區（Explorer 成就使用） */
  areas: string[];
  distance_km: number;
  duration_sec: number;
  moving_time_sec: number | null;
  avg_speed_kmh: number | null;
  /** true = 使用者手動覆寫平均速度；false = 由距離/時間自動計算 */
  avg_speed_manual: boolean;
  max_speed_kmh: number | null;
  elevation_gain_m: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  reflection: string;
  mood: Mood | null;
  weather: Weather | null;
  notes: string;
  cover_photo_id: string | null;
  source: 'manual' | 'gpx';
  has_route: boolean;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}

export type RideInput = Omit<Ride, 'id' | 'created_at' | 'updated_at' | 'has_route' | 'is_public'> & {
  id?: string;
};

export interface RideRoute {
  ride_id: string;
  points: TrackPoint[];
  /** 簡化後的路線（≤ 300 點），列表與預覽使用 */
  preview: [number, number][];
  bbox: [number, number, number, number];
  fingerprint: string;
  gpx_filename: string | null;
  /** 原始 GPX 文字（使用者選擇保留時） */
  gpx_raw: string | null;
}

export type RouteInput = Omit<RideRoute, 'ride_id'>;

export interface RidePhoto {
  id: string;
  ride_id: string;
  caption: string;
  sort_order: number;
  width: number;
  height: number;
  /** 可直接顯示的 URL（blob: 或 signed URL） */
  url: string;
  created_at: string;
}

export interface ShareSettings {
  ride_id: string;
  token: string;
  is_public: boolean;
  /** 隱藏起終點附近的半徑（公尺）；0 = 不隱藏 */
  hide_radius_m: number;
  show_reflection: boolean;
  show_photos: boolean;
  show_route: boolean;
  published_at: string | null;
}

export interface PublicRide {
  token: string;
  title: string;
  date: string;
  ride_type: RideType;
  distance_km: number;
  duration_sec: number;
  moving_time_sec: number | null;
  avg_speed_kmh: number | null;
  elevation_gain_m: number | null;
  reflection: string | null;
  route: [number, number][] | null;
  cover_url: string | null;
  photos: { url: string; caption: string }[];
  owner_name: string | null;
}

export interface Milestone {
  id: LandmarkId;
  label: string;
  km: number;
}

export type LandmarkId =
  | 'first_road'
  | 'bike_station'
  | 'monument'
  | 'forest'
  | 'lighthouse'
  | 'memorial_plaza'
  | 'mountain_hut'
  | 'campsite';

export type RenderMode = 'auto' | 'high' | 'low' | '2d';

export interface Profile {
  display_name: string;
  milestones: Milestone[];
  render_mode: RenderMode;
  default_hide_radius_m: number;
  keep_gpx_raw: boolean;
  climb_goal_m: number;
}

export interface AchievementRecord {
  code: string;
  unlocked_at: string;
  seen: boolean;
}

export interface IslandProgressRecord {
  /** 里程地標 id，或雙北景點 `spot:<id>` */
  landmark: LandmarkId | `spot:${string}`;
  unlocked_at: string;
  seen: boolean;
}

export interface BackupFile {
  app: 'my-cycling-island';
  version: 1;
  exported_at: string;
  profile: Profile;
  rides: Ride[];
  routes: RideRoute[];
  photos: (Omit<RidePhoto, 'url'> & { data_url: string })[];
  shares: ShareSettings[];
}

-- ============================================================
-- My Cycling Island — 資料庫結構、RLS 權限與公開分享函式
-- 在 Supabase Dashboard → SQL Editor 執行，或使用 `supabase db push`
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- 共用：updated_at ----------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- 1. profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '騎士',
  settings jsonb not null default '{}'::jsonb,   -- 里程碑門檻、渲染模式、隱私預設等
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();

-- 新使用者註冊時自動建立 profile
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- 2. rides ----------
create table if not exists public.rides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  date date not null,
  start_time time,
  ride_type text not null default 'leisure',
  start_location text not null default '',
  end_location text not null default '',
  areas text[] not null default '{}',
  distance_km numeric(8,2) not null check (distance_km >= 0 and distance_km < 2000),
  duration_sec integer not null default 0 check (duration_sec >= 0),
  moving_time_sec integer check (moving_time_sec >= 0),
  avg_speed_kmh numeric(5,1),
  avg_speed_manual boolean not null default false,
  max_speed_kmh numeric(5,1),
  elevation_gain_m integer,
  avg_hr smallint,
  max_hr smallint,
  reflection text not null default '',
  mood text,
  weather text,
  notes text not null default '',
  cover_photo_id uuid,
  source text not null default 'manual' check (source in ('manual','gpx')),
  has_route boolean not null default false,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rides_user_date on public.rides (user_id, date desc);
create trigger rides_touch before update on public.rides for each row execute function public.touch_updated_at();

-- ---------- 3. ride_routes ----------
create table if not exists public.ride_routes (
  ride_id uuid primary key references public.rides(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  points jsonb not null,           -- [[lon,lat,ele,timeMs], ...]
  preview jsonb not null,          -- 簡化後 [[lon,lat], ...]
  bbox double precision[] not null,
  fingerprint text not null,
  gpx_filename text,
  gpx_raw text,                    -- 選擇保留時的原始 GPX
  created_at timestamptz not null default now()
);
create unique index if not exists ride_routes_user_fp on public.ride_routes (user_id, fingerprint);

-- ---------- 4. ride_photos ----------
create table if not exists public.ride_photos (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  storage_path text not null unique,  -- {user_id}/{ride_id}/{photo_id}.jpg
  caption text not null default '',
  sort_order integer not null default 0,
  width integer not null default 0,
  height integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists ride_photos_ride on public.ride_photos (ride_id, sort_order);

-- ---------- 5. achievements ----------
create table if not exists public.achievements (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  code text not null,
  unlocked_at date not null,
  seen boolean not null default false,
  primary key (user_id, code)
);

-- ---------- 6. island_progress ----------
create table if not exists public.island_progress (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  landmark text not null,
  unlocked_at date not null,
  seen boolean not null default false,
  primary key (user_id, landmark)
);

-- ---------- 7. share_settings ----------
create table if not exists public.share_settings (
  ride_id uuid primary key references public.rides(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  token text not null unique check (char_length(token) >= 16),
  is_public boolean not null default false,
  hide_radius_m integer not null default 300 check (hide_radius_m between 0 and 5000),
  show_reflection boolean not null default false,
  show_photos boolean not null default true,
  show_route boolean not null default true,
  public_route jsonb,              -- 已依隱私半徑裁切的公開路線
  published_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger share_touch before update on public.share_settings for each row execute function public.touch_updated_at();

-- 同步 rides.is_public
create or replace function public.sync_ride_public() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.rides set is_public = new.is_public where id = new.ride_id and user_id = new.user_id;
  return new;
end $$;
create trigger share_sync after insert or update of is_public on public.share_settings
  for each row execute function public.sync_ride_public();

-- ============================================================
-- Row Level Security：使用者只能讀寫自己的資料
-- ============================================================
alter table public.profiles        enable row level security;
alter table public.rides           enable row level security;
alter table public.ride_routes     enable row level security;
alter table public.ride_photos     enable row level security;
alter table public.achievements    enable row level security;
alter table public.island_progress enable row level security;
alter table public.share_settings  enable row level security;

create policy "own profile" on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());

create policy "own rides" on public.rides for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own routes" on public.ride_routes for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.rides r where r.id = ride_id and r.user_id = auth.uid()));

create policy "own photos" on public.ride_photos for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.rides r where r.id = ride_id and r.user_id = auth.uid()));

create policy "own achievements" on public.achievements for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own island" on public.island_progress for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own shares" on public.share_settings for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.rides r where r.id = ride_id and r.user_id = auth.uid()));

-- 注意：沒有任何 anon 可讀的資料表 policy。
-- 公開頁面只能透過下方的 get_shared_ride(token) 取得「單一、已公開」的白名單欄位。

-- ============================================================
-- 公開分享：只回傳已公開紀錄的白名單欄位
-- （不含備註、心情、心率、使用者帳號、其他紀錄、完整 GPS 軌跡）
-- ============================================================
create or replace function public.get_shared_ride(p_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'token', s.token,
    'title', r.title,
    'date', r.date,
    'ride_type', r.ride_type,
    'distance_km', r.distance_km,
    'duration_sec', r.duration_sec,
    'moving_time_sec', r.moving_time_sec,
    'avg_speed_kmh', r.avg_speed_kmh,
    'elevation_gain_m', r.elevation_gain_m,
    'reflection', case when s.show_reflection then r.reflection else null end,
    'route', case when s.show_route then s.public_route else null end,
    'cover_photo_id', case when s.show_photos then r.cover_photo_id else null end,
    'photos', case when s.show_photos then coalesce((
        select jsonb_agg(jsonb_build_object('id', p.id, 'path', p.storage_path, 'caption', p.caption) order by p.sort_order, p.created_at)
        from public.ride_photos p where p.ride_id = r.id), '[]'::jsonb)
      else '[]'::jsonb end,
    'owner_name', pr.display_name
  )
  from public.share_settings s
  join public.rides r on r.id = s.ride_id and r.user_id = s.user_id
  left join public.profiles pr on pr.id = r.user_id
  where s.token = p_token and s.is_public = true
  limit 1;
$$;
revoke all on function public.get_shared_ride(text) from public;
grant execute on function public.get_shared_ride(text) to anon, authenticated;

-- ============================================================
-- Storage：照片與 GPX 備份
-- ============================================================
insert into storage.buckets (id, name, public) values ('ride-photos', 'ride-photos', false)
  on conflict (id) do nothing;

-- 判斷某張照片是否屬於已公開、且允許顯示照片的紀錄
create or replace function public.is_public_photo(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.ride_photos p
    join public.share_settings s on s.ride_id = p.ride_id
    where p.storage_path = p_path and s.is_public and s.show_photos
  );
$$;
grant execute on function public.is_public_photo(text) to anon, authenticated;

create policy "photos: owner full access" on storage.objects for all to authenticated
  using (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "photos: read when shared" on storage.objects for select to anon, authenticated
  using (bucket_id = 'ride-photos' and public.is_public_photo(name));

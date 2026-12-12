export const config = {
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '',
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '',
  mapStyleUrl: (import.meta.env.VITE_MAP_STYLE_URL as string | undefined)?.trim() || 'https://tiles.openfreemap.org/styles/liberty',
  terrainTilesUrl:
    (import.meta.env.VITE_TERRAIN_TILES_URL as string | undefined)?.trim() ??
    'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
  router: ((import.meta.env.VITE_ROUTER as string | undefined) ?? 'browser') as 'browser' | 'hash',
};

export const cloudEnabled = () => !!(config.supabaseUrl && config.supabaseAnonKey);

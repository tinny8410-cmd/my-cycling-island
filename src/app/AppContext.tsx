import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { AchievementRecord, IslandProgressRecord, LandmarkId, Profile, Ride } from '@/lib/types';
import type { DataStore } from '@/data/store';
import { LocalStore } from '@/data/localStore';
import { cloudEnabled, config } from '@/lib/config';
import { DEFAULT_PROFILE } from '@/lib/constants';
import { evaluateAchievements, type AchievementState } from '@/lib/achievements';
import { computeIsland, type IslandState } from '@/lib/island';

export type CelebrationKind = 'achievement' | 'landmark' | 'spot';
export interface Celebration { kind: CelebrationKind | 'summary'; code: string; items?: { kind: CelebrationKind; code: string }[] }

interface Ctx {
  store: DataStore | null;
  sb: SupabaseClient | null;
  session: Session | null;
  authReady: boolean;
  loading: boolean;
  error: string | null;
  rides: Ride[];
  profile: Profile;
  achievements: AchievementState[];
  island: IslandState;
  celebrations: Celebration[];
  dismissCelebration: () => void;
  refresh: () => Promise<void>;
  saveProfile: (p: Profile) => Promise<void>;
  signOut: () => Promise<void>;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp must be used inside <AppProvider>');
  return c;
}

/** 本機模式單例 */
let localSingleton: LocalStore | null = null;
const getLocal = () => {
  if (!localSingleton) {
    localSingleton = new LocalStore();
    // 請瀏覽器把本機資料標為「持續保存」，降低空間不足或久未開啟時被自動清除的機會
    navigator.storage?.persist?.().catch(() => {});
  }
  return localSingleton;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [sb, setSb] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!cloudEnabled());
  const [store, setStore] = useState<DataStore | null>(cloudEnabled() ? null : getLocal());
  const [rides, setRides] = useState<Ride[]>([]);
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [celebrations, setCelebrations] = useState<Celebration[]>([]);
  const firstLoad = useRef(true);

  // ---- Supabase Auth ----
  useEffect(() => {
    if (!cloudEnabled()) return;
    let unsub = () => {};
    (async () => {
      const { createSupabase } = await import('@/data/supabaseStore');
      const client = createSupabase(config.supabaseUrl, config.supabaseAnonKey);
      setSb(client);
      const { data } = await client.auth.getSession();
      setSession(data.session);
      setAuthReady(true);
      const sub = client.auth.onAuthStateChange((_e, s) => setSession(s));
      unsub = () => sub.data.subscription.unsubscribe();
    })().catch((e) => {
      setError(`無法連線 Supabase：${(e as Error).message}`);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!cloudEnabled() || !sb) return;
    if (!session) {
      setStore(null);
      setRides([]);
      return;
    }
    (async () => {
      const { SupabaseStore } = await import('@/data/supabaseStore');
      setStore(new SupabaseStore(sb, session.user.id));
    })();
  }, [sb, session?.user.id]);

  const refresh = useCallback(async () => {
    if (!store) {
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const [r, p] = await Promise.all([store.listRides(), store.getProfile()]);
      setRides(r);
      setProfile(p);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [store]);

  useEffect(() => {
    setLoading(true);
    firstLoad.current = true;
    refresh();
  }, [refresh]);

  const achievements = useMemo(() => evaluateAchievements(rides, profile), [rides, profile]);
  const island = useMemo(() => computeIsland(rides, profile.milestones), [rides, profile.milestones]);

  // ---- 同步成就與島嶼進度，偵測「新解鎖」以播放動畫 ----
  useEffect(() => {
    if (!store || loading) return;
    let cancelled = false;
    (async () => {
      const [achRecs, islRecs] = await Promise.all([store.listAchievementRecords(), store.listIslandProgress()]);
      if (cancelled) return;
      const achMap = new Map(achRecs.map((r) => [r.code, r]));
      const islMap = new Map(islRecs.map((r) => [r.landmark, r]));
      // 第一次使用（尚無任何紀錄）時，已達成者直接標記為已看過，避免一次跳出大量動畫
      const silent = firstLoad.current && achRecs.length === 0 && islRecs.length === 0 && rides.length > 3;
      firstLoad.current = false;
      const newAch: AchievementRecord[] = [];
      for (const a of achievements) {
        if (!a.unlocked) continue;
        const ex = achMap.get(a.def.code);
        if (!ex || ex.unlocked_at !== a.unlocked_at) newAch.push({ code: a.def.code, unlocked_at: a.unlocked_at!, seen: ex?.seen ?? silent });
      }
      const newIsl: IslandProgressRecord[] = [];
      for (const id of island.unlocked) {
        const ex = islMap.get(id);
        const at = island.unlockedAt[id]!;
        if (!ex || ex.unlocked_at !== at) newIsl.push({ landmark: id, unlocked_at: at, seen: ex?.seen ?? silent });
      }
      for (const [id, at] of island.spots) {
        const key = `spot:${id}` as const;
        const ex = islMap.get(key);
        if (!ex || ex.unlocked_at !== at) newIsl.push({ landmark: key, unlocked_at: at, seen: ex?.seen ?? silent });
      }
      await store.upsertAchievementRecords(newAch);
      await store.upsertIslandProgress(newIsl);
      const pending: Celebration[] = [
        ...[...achMap.values(), ...newAch].filter((r) => !r.seen && achievements.find((a) => a.def.code === r.code)?.unlocked).map((r) => ({ kind: 'achievement' as const, code: r.code })),
        ...[...islMap.values(), ...newIsl].filter((r) => !r.seen && !r.landmark.startsWith('spot:') && island.unlocked.has(r.landmark as LandmarkId)).map((r) => ({ kind: 'landmark' as const, code: r.landmark })),
        ...[...islMap.values(), ...newIsl].filter((r) => !r.seen && r.landmark.startsWith('spot:') && island.spots.has(r.landmark.slice(5))).map((r) => ({ kind: 'spot' as const, code: r.landmark.slice(5) })),
      ];
      const uniq = pending.filter((c, i) => pending.findIndex((x) => x.kind === c.kind && x.code === c.code) === i);
      if (cancelled) return;
      // 一次解鎖太多（例如匯入備份或示範資料）時，合併成一張總結卡片
      setCelebrations(uniq.length > 3 ? [{ kind: 'summary', code: 'summary', items: uniq.map(({ kind, code }) => ({ kind: kind as CelebrationKind, code })) }] : uniq);
    })().catch((e) => console.warn('progress sync failed', e));
    return () => {
      cancelled = true;
    };
  }, [store, loading, achievements, island]);

  const dismissCelebration = useCallback(() => {
    setCelebrations((list) => {
      const [first, ...rest] = list;
      const markSeen = (c: Celebration) => {
        if (!store) return;
        if (c.kind === 'achievement') {
          const a = achievements.find((x) => x.def.code === c.code);
          if (a?.unlocked_at) store.upsertAchievementRecords([{ code: c.code, unlocked_at: a.unlocked_at, seen: true }]);
        } else if (c.kind === 'landmark') {
          const at = island.unlockedAt[c.code as keyof IslandState['unlockedAt']];
          if (at) store.upsertIslandProgress([{ landmark: c.code as IslandProgressRecord['landmark'], unlocked_at: at, seen: true }]);
        } else if (c.kind === 'spot') {
          const at = island.spots.get(c.code);
          if (at) store.upsertIslandProgress([{ landmark: `spot:${c.code}`, unlocked_at: at, seen: true }]);
        }
      };
      if (first) (first.kind === 'summary' ? first.items ?? [] : [first]).forEach(markSeen);
      return rest;
    });
  }, [store, achievements, island]);

  const saveProfile = useCallback(
    async (p: Profile) => {
      if (!store) return;
      await store.saveProfile(p);
      setProfile(p);
    },
    [store],
  );

  const signOut = useCallback(async () => {
    await sb?.auth.signOut();
  }, [sb]);

  const value: Ctx = {
    store, sb, session, authReady, loading, error, rides, profile, achievements, island, celebrations,
    dismissCelebration, refresh, saveProfile, signOut,
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

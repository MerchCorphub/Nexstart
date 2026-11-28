import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';
import type { Athlete, FeatureFlags, Profile, Role } from './types';

interface Ctx {
  profile: Profile | null;
  athlete: Athlete | null;
  flags: FeatureFlags;
  loading: boolean;
  refresh: () => Promise<void>;
  is: (...r: Role[]) => boolean;
  home: string;
}
const defaultFlags: FeatureFlags = { nexconnect: false, nexcareer: false, payments_simulated: true, multi_sport_assessments: false };
const AuthCtx = createContext<Ctx>({ profile: null, athlete: null, flags: defaultFlags, loading: true, refresh: async () => {}, is: () => false, home: '/' });

export function homeFor(p: Profile | null): string {
  if (!p) return '/';
  if (p.roles.includes('admin') || p.roles.includes('super_admin')) return '/admin';
  if (p.roles.includes('analyst')) return '/analyst';
  if (p.roles.includes('athlete')) return '/app';
  if (p.roles.includes('guardian')) return '/guardian';
  return '/';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [athlete, setAthlete] = useState<Athlete | null>(null);
  const [flags, setFlags] = useState<FeatureFlags>(defaultFlags);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      const [p, f] = await Promise.all([api.getSession(), api.getFlags().catch(() => defaultFlags)]);
      setProfile(p); setFlags({ ...defaultFlags, ...f });
      setAthlete(p?.roles.includes('athlete') ? await api.getMyAthlete() : null);
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { refresh(); return api.onAuthChange(() => { refresh(); }); }, [refresh]);
  const is = (...r: Role[]) => !!profile && r.some((x) => profile.roles.includes(x));
  return <AuthCtx.Provider value={{ profile, athlete, flags, loading, refresh, is, home: homeFor(profile) }}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);

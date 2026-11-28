import type { Api } from './contract';
import { demoApi } from './demo';
import { makeSupabaseApi } from './supabase';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Supabase when configured; otherwise demo mode with fictional data stored only in this browser. */
export const api: Api = url && key ? makeSupabaseApi(url, key) : demoApi;
export { ApiError } from './contract';
export type { Api } from './contract';

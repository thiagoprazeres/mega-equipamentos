import { AsyncLocalStorage } from 'node:async_hooks';

interface RuntimeConfig {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  DATABASE_URL?: string;
  HYPERDRIVE?: { connectionString: string };
}

export const runtimeConfig = new AsyncLocalStorage<RuntimeConfig>();

export function getSupabaseConfig(config = runtimeConfig.getStore()) {
  const supabaseUrl = config?.SUPABASE_URL?.trim();
  const supabaseAnonKey = config?.SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnonKey) throw new Error('Supabase configuration missing.');
  return { supabaseUrl, supabaseAnonKey };
}

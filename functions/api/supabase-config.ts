import { getSupabaseConfig } from '../../src/server/runtime-config';

export const onRequestGet: PagesFunction<Env> = ({ env }) => {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    return Response.json(getSupabaseConfig(env), { headers });
  } catch {
    return Response.json({ error: 'Supabase não configurado.' }, { status: 503, headers });
  }
};

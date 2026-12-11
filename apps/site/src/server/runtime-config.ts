const DEFAULT_SUPABASE_URL = 'https://uahrrptcjdxnuhvoruwp.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVhaHJycHRjamR4bnVodm9ydXdwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkyOTk0NzAsImV4cCI6MjA5NDg3NTQ3MH0.4Jhed4EkRuPhObqe0kvKxeeNHLC7CYe3u-dZDl3n2yk';

export function getSupabaseUrl(): string {
  return process.env['SUPABASE_URL']?.trim() || DEFAULT_SUPABASE_URL;
}

export function getSupabaseAnonKey(): string {
  return process.env['SUPABASE_ANON_KEY']?.trim() || DEFAULT_SUPABASE_ANON_KEY;
}

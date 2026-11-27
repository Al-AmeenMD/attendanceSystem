export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !anonKey || !serviceKey) return false;
  if (url.includes('your-project-ref.supabase.co')) return false;
  if (anonKey === 'your-supabase-anon-key') return false;
  if (serviceKey === 'your-supabase-service-role-key') return false;

  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getDeviceSecret(): string {
  return (
    process.env.DEVICE_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    'dev-fallback-device-hmac-secret-change-in-production'
  );
}

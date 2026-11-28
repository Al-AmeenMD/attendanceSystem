import { createClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { DEFAULT_WEEKLY_SCHEDULE } from '@/lib/attendance/time';
import type { LocationRow } from '@/types/database';

export function createAdminSupabaseClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

export async function getOrSeedPrimaryLocation(): Promise<LocationRow> {
  const admin = createAdminSupabaseClient();

  const { data: existing, error } = await admin
    .from('locations')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to query locations table: ${error.message}`);
  }

  if (existing) {
    return existing as LocationRow;
  }

  const qrToken = randomBytes(24).toString('hex');
  const { data: created, error: insertError } = await admin
    .from('locations')
    .insert({
      name: 'Main Tech Hub',
      slug: 'main-hub',
      qr_token: qrToken,
      timezone: 'Africa/Lagos',
      work_start_time: '10:00:00',
      weekly_schedule: DEFAULT_WEEKLY_SCHEDULE,
      allow_off_day_checkins: false,
      grace_period_minutes: 15,
      wifi_check_enabled: false,
      allowed_ips: [],
      gps_check_enabled: false,
      device_binding_enabled: true,
    })
    .select('*')
    .single();

  if (insertError || !created) {
    throw new Error(`Failed to seed primary location: ${insertError?.message ?? 'Unknown error'}`);
  }

  return created as LocationRow;
}

export async function writeAuditLog(params: {
  actorStaffId: string | null;
  actorEmail: string | null;
  action: string;
  details: Record<string, unknown>;
  ipAddress: string | null;
}): Promise<void> {
  const admin = createAdminSupabaseClient();
  await admin.from('audit_logs').insert({
    actor_staff_id: params.actorStaffId,
    actor_email: params.actorEmail,
    action: params.action,
    details: params.details,
    ip_address: params.ipAddress,
  });
}

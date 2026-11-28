import { headers } from 'next/headers';
import { ScanClient } from '@/components/scan/ScanClient';
import { SetupChecklist } from '@/components/SetupChecklist';
import { getAuthContext } from '@/lib/auth/session';
import { getLocalWorkDate } from '@/lib/attendance/time';
import { detectEmbeddedWebView } from '@/lib/attendance/webview';
import { createAdminSupabaseClient, getOrSeedPrimaryLocation } from '@/lib/supabase/admin';
import type { AttendanceLogRow } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function ScanPage({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const params = await searchParams;
  const authCtx = await getAuthContext();

  if (authCtx.status === 'unconfigured') {
    return <SetupChecklist />;
  }

  const reqHeaders = await headers();
  const userAgent = reqHeaders.get('user-agent');
  const webView = detectEmbeddedWebView(userAgent);

  const location = await getOrSeedPrimaryLocation();
  const qrToken = params.t?.trim() ?? null;
  const tokenValid = Boolean(qrToken && qrToken === location.qr_token);

  let todayLog: AttendanceLogRow | null = null;
  if (authCtx.status === 'authorized' && authCtx.staff) {
    const workDate = getLocalWorkDate(new Date(), location.timezone);
    const admin = createAdminSupabaseClient();
    const { data } = await admin
      .from('attendance_logs')
      .select('*')
      .eq('staff_id', authCtx.staff.id)
      .eq('work_date', workDate)
      .maybeSingle();
    todayLog = (data as AttendanceLogRow | null) ?? null;
  }

  return (
    <ScanClient
      qrToken={qrToken}
      tokenValid={tokenValid}
      webView={webView}
      authStatus={authCtx.status}
      signedInEmail={authCtx.authUser?.email ?? null}
      staff={authCtx.staff}
      location={{
        name: location.name,
        timezone: location.timezone,
        work_start_time: location.work_start_time,
        weekly_schedule: location.weekly_schedule,
        allow_off_day_checkins: location.allow_off_day_checkins ?? false,
        grace_period_minutes: location.grace_period_minutes,
        wifi_check_enabled: location.wifi_check_enabled,
        gps_check_enabled: location.gps_check_enabled,
        geofence_radius_meters: location.geofence_radius_meters,
        device_binding_enabled: location.device_binding_enabled,
      }}
      initialTodayLog={todayLog}
    />
  );
}

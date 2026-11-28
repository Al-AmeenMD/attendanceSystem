import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthContext } from '@/lib/auth/session';
import { DAY_ORDER, parseWorkStartTimeSeconds } from '@/lib/attendance/time';
import { classifyIpEntry, extractClientIp } from '@/lib/attendance/verification';
import {
  createAdminSupabaseClient,
  getOrSeedPrimaryLocation,
  writeAuditLog,
} from '@/lib/supabase/admin';

const DayScheduleSchema = z.object({
  enabled: z.boolean(),
  start_time: z.string().regex(/^\d{2}:\d{2}$/),
  end_time: z.string().regex(/^\d{2}:\d{2}$/),
});

const SettingsSchema = z.object({
  name: z.string().min(2).max(100),
  timezone: z.string().min(2).max(80),
  weeklySchedule: z.object({
    mon: DayScheduleSchema,
    tue: DayScheduleSchema,
    wed: DayScheduleSchema,
    thu: DayScheduleSchema,
    fri: DayScheduleSchema,
    sat: DayScheduleSchema,
    sun: DayScheduleSchema,
  }),
  allowOffDayCheckins: z.boolean(),
  gracePeriodMinutes: z.number().int().min(0).max(240),
  wifiCheckEnabled: z.boolean(),
  allowedIps: z.array(z.string()),
  gpsCheckEnabled: z.boolean(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  geofenceRadiusMeters: z.number().int().min(10).max(10000),
  deviceBindingEnabled: z.boolean(),
});

export async function PATCH(request: Request) {
  const authCtx = await getAuthContext();
  if (authCtx.status !== 'authorized' || authCtx.staff?.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = SettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid settings payload.', issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  try {
    Intl.DateTimeFormat('en-US', { timeZone: parsed.data.timezone });
  } catch {
    return NextResponse.json(
      { error: `Invalid IANA timezone: ${parsed.data.timezone}` },
      { status: 400 }
    );
  }

  for (const { key, label } of DAY_ORDER) {
    const day = parsed.data.weeklySchedule[key];
    if (
      day.enabled &&
      parseWorkStartTimeSeconds(day.end_time) <= parseWorkStartTimeSeconds(day.start_time)
    ) {
      return NextResponse.json(
        { error: `${label}'s closing time must be later than its start time.` },
        { status: 400 }
      );
    }
  }

  const normalizedIps: string[] = [];
  for (const raw of parsed.data.allowedIps) {
    if (!raw.trim()) continue;
    const classified = classifyIpEntry(raw);
    if (!classified.valid) {
      return NextResponse.json(
        {
          error: `"${raw}" is not a valid IPv4, IPv6, or CIDR range (examples: 197.210.10.5 or 2c0f:f5c0:100:2::/64).`,
        },
        { status: 400 }
      );
    }
    if (!normalizedIps.includes(classified.normalized)) {
      normalizedIps.push(classified.normalized);
    }
  }

  if (parsed.data.wifiCheckEnabled && normalizedIps.length === 0) {
    return NextResponse.json(
      {
        error:
          'Add at least one allowed Office IPv4/IPv6 address before enabling the Wi-Fi IP check.',
      },
      { status: 400 }
    );
  }

  if (
    parsed.data.gpsCheckEnabled &&
    (parsed.data.latitude === null || parsed.data.longitude === null)
  ) {
    return NextResponse.json(
      {
        error:
          'Set the office GPS latitude and longitude before enabling the GPS Geofence check.',
      },
      { status: 400 }
    );
  }

  const before = await getOrSeedPrimaryLocation();
  const admin = createAdminSupabaseClient();

  const fallbackWorkStart = `${parsed.data.weeklySchedule.mon.start_time}:00`;

  const { data: updated, error } = await admin
    .from('locations')
    .update({
      name: parsed.data.name.trim(),
      timezone: parsed.data.timezone,
      work_start_time: fallbackWorkStart,
      weekly_schedule: parsed.data.weeklySchedule,
      allow_off_day_checkins: parsed.data.allowOffDayCheckins,
      grace_period_minutes: parsed.data.gracePeriodMinutes,
      wifi_check_enabled: parsed.data.wifiCheckEnabled,
      allowed_ips: normalizedIps,
      gps_check_enabled: parsed.data.gpsCheckEnabled,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      geofence_radius_meters: parsed.data.geofenceRadiusMeters,
      device_binding_enabled: parsed.data.deviceBindingEnabled,
    })
    .eq('id', before.id)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? 'Failed to save settings.' },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorStaffId: authCtx.staff.id,
    actorEmail: authCtx.staff.email,
    action: 'SETTINGS_UPDATED',
    details: {
      before: {
        wifi_check_enabled: before.wifi_check_enabled,
        allowed_ips: before.allowed_ips,
        gps_check_enabled: before.gps_check_enabled,
        latitude: before.latitude,
        longitude: before.longitude,
        geofence_radius_meters: before.geofence_radius_meters,
        device_binding_enabled: before.device_binding_enabled,
        weekly_schedule: before.weekly_schedule,
        allow_off_day_checkins: before.allow_off_day_checkins,
        grace_period_minutes: before.grace_period_minutes,
      },
      after: {
        wifi_check_enabled: updated.wifi_check_enabled,
        allowed_ips: updated.allowed_ips,
        gps_check_enabled: updated.gps_check_enabled,
        latitude: updated.latitude,
        longitude: updated.longitude,
        geofence_radius_meters: updated.geofence_radius_meters,
        device_binding_enabled: updated.device_binding_enabled,
        weekly_schedule: updated.weekly_schedule,
        allow_off_day_checkins: updated.allow_off_day_checkins,
        grace_period_minutes: updated.grace_period_minutes,
      },
    },
    ipAddress: extractClientIp(request.headers),
  });

  return NextResponse.json({ ok: true, location: updated });
}

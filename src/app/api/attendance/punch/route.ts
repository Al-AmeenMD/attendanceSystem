import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthContext } from '@/lib/auth/session';
import {
  DEVICE_COOKIE_MAX_AGE_SECONDS,
  DEVICE_COOKIE_NAME,
  evaluateDeviceBinding,
} from '@/lib/attendance/device';
import {
  evaluateArrivalStatus,
  getLocalWorkDate,
  getShiftState,
  resolveDaySchedule,
} from '@/lib/attendance/time';
import { evaluateLocationGuard, extractClientIp } from '@/lib/attendance/verification';
import { createAdminSupabaseClient, getOrSeedPrimaryLocation } from '@/lib/supabase/admin';
import { getDeviceSecret } from '@/lib/supabase/config';
import type { AttendanceLogRow } from '@/types/database';

const PunchSchema = z.object({
  qrToken: z.string().min(8),
  gps: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracyMeters: z.number().nonnegative().nullable().optional(),
    })
    .nullable()
    .optional(),
  forceEarlyCheckout: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const authCtx = await getAuthContext();
    if (authCtx.status === 'unconfigured') {
      return NextResponse.json(
        { error: 'Supabase is not configured yet. Check .env.local.' },
        { status: 503 }
      );
    }
    if (authCtx.status === 'unauthenticated') {
      return NextResponse.json({ error: 'Please sign in with Google first.' }, { status: 401 });
    }
    if (authCtx.status !== 'authorized' || !authCtx.staff) {
      return NextResponse.json(
        { error: 'Your Google account is not authorized on the hub allowlist.' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = PunchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid check-in request. Please scan the office QR code again.' },
        { status: 400 }
      );
    }

    const location = await getOrSeedPrimaryLocation();
    if (parsed.data.qrToken !== location.qr_token) {
      return NextResponse.json(
        {
          error:
            'This QR code is invalid or has been replaced. Please scan the current printed QR poster at the office.',
        },
        { status: 403 }
      );
    }

    const cookieStore = await cookies();
    const existingDeviceCookie = cookieStore.get(DEVICE_COOKIE_NAME)?.value;
    const deviceEval = evaluateDeviceBinding({
      enabled: location.device_binding_enabled,
      staffBoundHash: authCtx.staff.bound_device_hash,
      cookieValue: existingDeviceCookie,
      secret: getDeviceSecret(),
    });

    if (!deviceEval.allowed) {
      return NextResponse.json({ error: deviceEval.reason }, { status: 403 });
    }

    const clientIp = extractClientIp(request.headers);
    const locationEval = evaluateLocationGuard(location, {
      clientIp,
      gps: parsed.data.gps ?? null,
    });

    if (!locationEval.allowed) {
      return NextResponse.json(
        {
          error: locationEval.errors.join(' '),
          details: locationEval,
        },
        { status: 403 }
      );
    }

    const now = new Date();
    const workDate = getLocalWorkDate(now, location.timezone);
    const todaySchedule = resolveDaySchedule(
      now,
      location.timezone,
      location.weekly_schedule,
      location.work_start_time
    );
    const admin = createAdminSupabaseClient();

    const { data: existingLogData, error: fetchError } = await admin
      .from('attendance_logs')
      .select('*')
      .eq('staff_id', authCtx.staff.id)
      .eq('work_date', workDate)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json({ error: fetchError.message }, { status: 500 });
    }

    const existingLog = (existingLogData as AttendanceLogRow | null) ?? null;

    if (!existingLog && !todaySchedule.enabled && !location.allow_off_day_checkins) {
      return NextResponse.json(
        {
          error: `Attendance check-in is closed on ${todaySchedule.dayLabel}s. An Admin can enable off-day check-ins in Security & Schedule if needed.`,
        },
        { status: 403 }
      );
    }

    const shiftStatus = getShiftState(existingLog, now);

    if (shiftStatus.state === 'SHIFT_COMPLETED') {
      return NextResponse.json(
        { error: "You have already completed today's check-in and check-out shift." },
        { status: 409 }
      );
    }

    if (
      shiftStatus.state === 'CHECKED_IN_COOLDOWN' &&
      !parsed.data.forceEarlyCheckout
    ) {
      return NextResponse.json(
        {
          error: `You just checked in! Wait ${Math.ceil(
            shiftStatus.cooldownRemainingSeconds / 60
          )} min(s) before checking out to avoid accidental double-scans.`,
          cooldownRemainingSeconds: shiftStatus.cooldownRemainingSeconds,
        },
        { status: 409 }
      );
    }

    // Bind device hash on staff record if newly bound
    if (deviceEval.action === 'BIND_NEW_DEVICE') {
      const ua = request.headers.get('user-agent') ?? '';
      const deviceLabel = /iPhone|iPad/i.test(ua)
        ? 'iPhone / iOS'
        : /Android/i.test(ua)
          ? 'Android Phone'
          : 'Browser';

      await admin
        .from('staff')
        .update({
          bound_device_hash: deviceEval.newDeviceHash,
          bound_device_at: now.toISOString(),
          bound_device_label: deviceLabel,
        })
        .eq('id', authCtx.staff.id);
    }

    let savedLog: AttendanceLogRow;
    let actionType: 'check_in' | 'check_out';

    if (!existingLog) {
      actionType = 'check_in';
      const arrivalStatus = todaySchedule.enabled
        ? evaluateArrivalStatus(
            now,
            location.timezone,
            todaySchedule.start_time,
            location.grace_period_minutes
          )
        : 'on_time';

      const { data: inserted, error: insertErr } = await admin
        .from('attendance_logs')
        .insert({
          staff_id: authCtx.staff.id,
          location_id: location.id,
          work_date: workDate,
          check_in_at: now.toISOString(),
          arrival_status: arrivalStatus,
          check_in_ip: clientIp,
          check_in_lat: parsed.data.gps?.latitude ?? null,
          check_in_lng: parsed.data.gps?.longitude ?? null,
          verification_snapshot: {
            action: 'check_in',
            wifi_check_enabled: location.wifi_check_enabled,
            wifi_passed: locationEval.wifiPassed,
            gps_check_enabled: location.gps_check_enabled,
            gps_passed: locationEval.gpsPassed,
            gps_distance_meters: locationEval.distanceMeters,
            gps_accuracy_meters: parsed.data.gps?.accuracyMeters ?? null,
            device_binding_enabled: location.device_binding_enabled,
            device_status: deviceEval.action,
          },
        })
        .select('*')
        .single();

      if (insertErr || !inserted) {
        return NextResponse.json(
          { error: insertErr?.message ?? 'Failed to record check-in.' },
          { status: 500 }
        );
      }
      savedLog = inserted as AttendanceLogRow;
    } else {
      actionType = 'check_out';
      const { data: updated, error: updateErr } = await admin
        .from('attendance_logs')
        .update({
          check_out_at: now.toISOString(),
          check_out_ip: clientIp,
          check_out_lat: parsed.data.gps?.latitude ?? null,
          check_out_lng: parsed.data.gps?.longitude ?? null,
          verification_snapshot: {
            ...(existingLog.verification_snapshot ?? {}),
            checkout_wifi_passed: locationEval.wifiPassed,
            checkout_gps_passed: locationEval.gpsPassed,
            checkout_distance_meters: locationEval.distanceMeters,
          },
        })
        .eq('id', existingLog.id)
        .select('*')
        .single();

      if (updateErr || !updated) {
        return NextResponse.json(
          { error: updateErr?.message ?? 'Failed to record check-out.' },
          { status: 500 }
        );
      }
      savedLog = updated as AttendanceLogRow;
    }

    const response = NextResponse.json({
      ok: true,
      action: actionType,
      log: savedLog,
    });

    if (deviceEval.action === 'BIND_NEW_DEVICE' && deviceEval.newCookieValue) {
      response.cookies.set(DEVICE_COOKIE_NAME, deviceEval.newCookieValue, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: DEVICE_COOKIE_MAX_AGE_SECONDS,
      });
    }

    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

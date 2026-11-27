import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthContext } from '@/lib/auth/session';
import { localDateTimeToUtcIso } from '@/lib/attendance/time';
import { extractClientIp } from '@/lib/attendance/verification';
import {
  createAdminSupabaseClient,
  getOrSeedPrimaryLocation,
  writeAuditLog,
} from '@/lib/supabase/admin';
import type { AttendanceLogRow } from '@/types/database';

const PatchAttendanceSchema = z.object({
  checkInTime: z.string().regex(/^\d{2}:\d{2}$/), // HH:MM in hub local timezone
  checkOutTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .optional(),
  arrivalStatus: z.enum(['on_time', 'late']),
  notes: z.string().max(500).nullable().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authCtx = await getAuthContext();
  if (authCtx.status !== 'authorized' || authCtx.staff?.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = PatchAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid shift time or status payload.', issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  const location = await getOrSeedPrimaryLocation();

  const { data: beforeRow, error: findErr } = await admin
    .from('attendance_logs')
    .select('*, staff:staff_id(email, full_name)')
    .eq('id', id)
    .maybeSingle();

  if (findErr || !beforeRow) {
    return NextResponse.json({ error: 'Attendance record not found.' }, { status: 404 });
  }

  const existing = beforeRow as AttendanceLogRow & {
    staff?: { email: string; full_name: string } | null;
  };

  const checkInIso = localDateTimeToUtcIso(
    existing.work_date,
    parsed.data.checkInTime,
    location.timezone
  );

  const checkOutIso = parsed.data.checkOutTime
    ? localDateTimeToUtcIso(existing.work_date, parsed.data.checkOutTime, location.timezone)
    : null;

  if (checkOutIso && new Date(checkOutIso).getTime() < new Date(checkInIso).getTime()) {
    return NextResponse.json(
      { error: 'Check-out time cannot be earlier than check-in time.' },
      { status: 400 }
    );
  }

  const cleanNotes = parsed.data.notes?.trim() ? parsed.data.notes.trim() : null;

  const { data: updated, error: updateErr } = await admin
    .from('attendance_logs')
    .update({
      check_in_at: checkInIso,
      check_out_at: checkOutIso,
      arrival_status: parsed.data.arrivalStatus,
      notes: cleanNotes,
      manually_edited: true,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (updateErr || !updated) {
    return NextResponse.json(
      { error: updateErr?.message ?? 'Failed to update shift.' },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorStaffId: authCtx.staff.id,
    actorEmail: authCtx.staff.email,
    action: 'ATTENDANCE_EDITED',
    details: {
      attendance_id: id,
      staff_email: existing.staff?.email ?? null,
      staff_name: existing.staff?.full_name ?? null,
      work_date: existing.work_date,
      before: {
        check_in_at: existing.check_in_at,
        check_out_at: existing.check_out_at,
        arrival_status: existing.arrival_status,
        notes: existing.notes,
      },
      after: {
        check_in_at: updated.check_in_at,
        check_out_at: updated.check_out_at,
        arrival_status: updated.arrival_status,
        notes: updated.notes,
      },
    },
    ipAddress: extractClientIp(request.headers),
  });

  return NextResponse.json({ ok: true, log: updated });
}

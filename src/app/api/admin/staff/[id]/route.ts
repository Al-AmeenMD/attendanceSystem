import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthContext } from '@/lib/auth/session';
import { extractClientIp } from '@/lib/attendance/verification';
import { createAdminSupabaseClient, writeAuditLog } from '@/lib/supabase/admin';

const UpdateStaffSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  department: z.string().min(1).max(80).optional(),
  role: z.enum(['staff', 'admin']).optional(),
  isActive: z.boolean().optional(),
  resetDeviceLock: z.boolean().optional(),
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
  const parsed = UpdateStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid staff update payload.' }, { status: 400 });
  }

  // Prevent an admin from accidentally deactivating or demoting themselves
  if (id === authCtx.staff.id) {
    if (parsed.data.isActive === false) {
      return NextResponse.json(
        { error: 'You cannot deactivate your own admin account.' },
        { status: 400 }
      );
    }
    if (parsed.data.role === 'staff') {
      return NextResponse.json(
        { error: 'You cannot remove admin privileges from your own account.' },
        { status: 400 }
      );
    }
  }

  const admin = createAdminSupabaseClient();
  const { data: before } = await admin.from('staff').select('*').eq('id', id).maybeSingle();
  if (!before) {
    return NextResponse.json({ error: 'Staff member not found.' }, { status: 404 });
  }

  const updates: Record<string, unknown> = {};
  if (parsed.data.fullName !== undefined) updates.full_name = parsed.data.fullName.trim();
  if (parsed.data.department !== undefined) updates.department = parsed.data.department.trim();
  if (parsed.data.role !== undefined) updates.role = parsed.data.role;
  if (parsed.data.isActive !== undefined) updates.is_active = parsed.data.isActive;
  if (parsed.data.resetDeviceLock === true) {
    updates.bound_device_hash = null;
    updates.bound_device_at = null;
    updates.bound_device_label = null;
  }

  const { data: updated, error } = await admin
    .from('staff')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? 'Update failed.' }, { status: 500 });
  }

  await writeAuditLog({
    actorStaffId: authCtx.staff.id,
    actorEmail: authCtx.staff.email,
    action: parsed.data.resetDeviceLock ? 'DEVICE_LOCK_RESET' : 'STAFF_UPDATED',
    details: {
      target_staff_id: id,
      target_email: updated.email,
      changes: parsed.data,
    },
    ipAddress: extractClientIp(request.headers),
  });

  return NextResponse.json({ ok: true, staff: updated });
}

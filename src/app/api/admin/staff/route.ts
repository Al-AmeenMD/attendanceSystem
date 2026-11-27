import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthContext } from '@/lib/auth/session';
import { extractClientIp } from '@/lib/attendance/verification';
import { createAdminSupabaseClient, writeAuditLog } from '@/lib/supabase/admin';

const CreateStaffSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(120),
  department: z.string().min(1).max(80).default('General'),
  role: z.enum(['staff', 'admin']).default('staff'),
});

export async function POST(request: Request) {
  const authCtx = await getAuthContext();
  if (authCtx.status !== 'authorized' || authCtx.staff?.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = CreateStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please provide a valid full name and Gmail/Google email address.' },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const admin = createAdminSupabaseClient();

  const { data: created, error } = await admin
    .from('staff')
    .insert({
      email: normalizedEmail,
      full_name: parsed.data.fullName.trim(),
      department: parsed.data.department.trim() || 'General',
      role: parsed.data.role,
      is_active: true,
    })
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: `${normalizedEmail} is already on the staff allowlist.` },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await writeAuditLog({
    actorStaffId: authCtx.staff.id,
    actorEmail: authCtx.staff.email,
    action: 'STAFF_ADDED',
    details: {
      staff_id: created.id,
      email: created.email,
      full_name: created.full_name,
      department: created.department,
      role: created.role,
    },
    ipAddress: extractClientIp(request.headers),
  });

  return NextResponse.json({ ok: true, staff: created });
}

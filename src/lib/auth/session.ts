import type { User } from '@supabase/supabase-js';
import { createAdminSupabaseClient, writeAuditLog } from '@/lib/supabase/admin';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import type { StaffRow } from '@/types/database';

export type AuthStatus =
  | 'unconfigured'
  | 'unauthenticated'
  | 'not_allowlisted'
  | 'deactivated'
  | 'authorized';

export interface AuthContextResult {
  status: AuthStatus;
  authUser: User | null;
  staff: StaffRow | null;
}

export async function getAuthContext(): Promise<AuthContextResult> {
  if (!isSupabaseConfigured()) {
    return { status: 'unconfigured', authUser: null, staff: null };
  }

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return { status: 'unauthenticated', authUser: null, staff: null };
  }

  const normalizedEmail = user.email.trim().toLowerCase();
  const admin = createAdminSupabaseClient();

  const { data: existingStaff } = await admin
    .from('staff')
    .select('*')
    .eq('email', normalizedEmail)
    .maybeSingle();

  let staff = (existingStaff as StaffRow | null) ?? null;

  // Auto-provision BOOTSTRAP_ADMIN_EMAIL on first sign-in so initial setup needs zero manual SQL inserts
  const bootstrapEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  if (!staff && bootstrapEmail && normalizedEmail === bootstrapEmail) {
    const displayName =
      (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
      (typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
      'Hub Administrator';

    const { data: inserted } = await admin
      .from('staff')
      .insert({
        auth_user_id: user.id,
        email: normalizedEmail,
        full_name: displayName,
        department: 'Management',
        role: 'admin',
        is_active: true,
      })
      .select('*')
      .single();

    if (inserted) {
      staff = inserted as StaffRow;
      await writeAuditLog({
        actorStaffId: staff.id,
        actorEmail: staff.email,
        action: 'BOOTSTRAP_ADMIN_PROVISIONED',
        details: { email: staff.email },
        ipAddress: null,
      });
    }
  }

  if (!staff) {
    return { status: 'not_allowlisted', authUser: user, staff: null };
  }

  // Link Supabase auth_user_id on first sign-in
  if (staff.auth_user_id !== user.id) {
    const { data: updated } = await admin
      .from('staff')
      .update({ auth_user_id: user.id })
      .eq('id', staff.id)
      .select('*')
      .single();
    if (updated) {
      staff = updated as StaffRow;
    }
  }

  if (!staff.is_active) {
    return { status: 'deactivated', authUser: user, staff };
  }

  return { status: 'authorized', authUser: user, staff };
}

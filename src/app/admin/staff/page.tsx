import { StaffManagerClient } from '@/components/admin/StaffManagerClient';
import { getAuthContext } from '@/lib/auth/session';
import { createAdminSupabaseClient, getOrSeedPrimaryLocation } from '@/lib/supabase/admin';
import type { StaffRow } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AdminStaffPage() {
  const authCtx = await getAuthContext();
  const location = await getOrSeedPrimaryLocation();
  const admin = createAdminSupabaseClient();

  const { data } = await admin
    .from('staff')
    .select('*')
    .order('is_active', { ascending: false })
    .order('full_name', { ascending: true });

  const staffList = (data ?? []) as StaffRow[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Staff Gmail Allowlist &amp; Device Locks</h1>
        <p className="mt-1 text-xs text-slate-500">
          Only active Google accounts listed here can sign in and scan the office QR code. Reset a
          staff member&apos;s Device Lock whenever they switch phones.
        </p>
      </div>

      <StaffManagerClient
        initialStaff={staffList}
        currentAdminId={authCtx.staff?.id ?? ''}
        deviceBindingEnabled={location.device_binding_enabled}
      />
    </div>
  );
}

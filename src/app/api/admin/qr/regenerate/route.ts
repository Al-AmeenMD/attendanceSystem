import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { extractClientIp } from '@/lib/attendance/verification';
import {
  createAdminSupabaseClient,
  getOrSeedPrimaryLocation,
  writeAuditLog,
} from '@/lib/supabase/admin';

export async function POST(request: Request) {
  const authCtx = await getAuthContext();
  if (authCtx.status !== 'authorized' || authCtx.staff?.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }

  const location = await getOrSeedPrimaryLocation();
  const newQrToken = randomBytes(24).toString('hex');
  const admin = createAdminSupabaseClient();

  const { data: updated, error } = await admin
    .from('locations')
    .update({ qr_token: newQrToken })
    .eq('id', location.id)
    .select('*')
    .single();

  if (error || !updated) {
    return NextResponse.json(
      { error: error?.message ?? 'Failed to regenerate QR code.' },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorStaffId: authCtx.staff.id,
    actorEmail: authCtx.staff.email,
    action: 'QR_REGENERATED',
    details: {
      location_id: location.id,
      previous_token_prefix: location.qr_token.slice(0, 8),
      new_token_prefix: newQrToken.slice(0, 8),
    },
    ipAddress: extractClientIp(request.headers),
  });

  return NextResponse.json({ ok: true, qrToken: updated.qr_token });
}

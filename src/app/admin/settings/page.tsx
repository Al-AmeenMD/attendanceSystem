import { headers } from 'next/headers';
import { SettingsFormClient } from '@/components/admin/SettingsFormClient';
import {
  detectIpVersion,
  extractClientIp,
  suggestIpv6SubnetCidr,
} from '@/lib/attendance/verification';
import { getOrSeedPrimaryLocation } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage() {
  const location = await getOrSeedPrimaryLocation();
  const reqHeaders = await headers();
  const currentAdminIp = extractClientIp(reqHeaders);
  const currentAdminIpVersion = detectIpVersion(currentAdminIp);
  const suggestedIpv6Cidr = currentAdminIp ? suggestIpv6SubnetCidr(currentAdminIp) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Security Toggles &amp; Office Settings</h1>
        <p className="mt-1 text-xs text-slate-500">
          Toggle Office Wi-Fi IP and GPS Geofencing independently (strict AND when both are ON, or
          switch both OFF for QR-only check-ins).
        </p>
      </div>

      <SettingsFormClient
        location={location}
        currentAdminIp={currentAdminIp}
        currentAdminIpVersion={currentAdminIpVersion}
        suggestedIpv6Cidr={suggestedIpv6Cidr}
      />
    </div>
  );
}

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
        <h1 className="text-xl font-semibold tracking-tight text-[#141413]">Security &amp; Schedule</h1>
        <p className="mt-1 text-xs text-[#5C5A54]">
          Configure Wi-Fi IP rules, GPS geofencing, device binding, and office resumption hours.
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

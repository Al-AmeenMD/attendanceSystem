import { createAdminSupabaseClient, getOrSeedPrimaryLocation } from '@/lib/supabase/admin';
import type { AuditLogRow } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AdminAuditPage() {
  const location = await getOrSeedPrimaryLocation();
  const admin = createAdminSupabaseClient();

  const { data } = await admin
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  const logs = (data ?? []) as AuditLogRow[];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-[#141413]">Audit Log</h1>
        <p className="mt-1 text-xs text-[#5C5A54]">
          Immutable record of security toggle edits, QR regenerations, device resets, and manual
          shift overrides.
        </p>
      </div>

      <div className="overflow-hidden border border-[#E6E3DC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6E3DC] bg-[#F5F3EE]/60 font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
              <tr>
                <th className="px-4 py-2.5">Timestamp ({location.timezone})</th>
                <th className="px-4 py-2.5">Actor</th>
                <th className="px-4 py-2.5">Event</th>
                <th className="px-4 py-2.5">IP</th>
                <th className="px-4 py-2.5">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] tabular-nums">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-xs text-[#8C8980]">
                    No audit events recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => {
                  const formattedTime = new Intl.DateTimeFormat('en-US', {
                    timeZone: location.timezone,
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                  }).format(new Date(entry.created_at));

                  return (
                    <tr key={entry.id} className="align-top transition-colors hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3 font-mono whitespace-nowrap text-[#5C5A54]">
                        {formattedTime}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#141413]">
                        {entry.actor_email ?? 'system'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="rounded bg-[#F2EFE9] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#141413]">
                          {entry.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[#8C8980]">
                        {entry.ip_address ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <details className="group">
                          <summary className="cursor-pointer font-mono text-[11px] text-[#5C5A54] hover:text-[#141413]">
                            View diff
                          </summary>
                          <pre className="mt-2 max-h-48 max-w-lg overflow-auto border border-[#E6E3DC] bg-[#FAF9F6] p-2.5 font-mono text-[11px] text-[#141413]">
                            {JSON.stringify(entry.details, null, 2)}
                          </pre>
                        </details>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

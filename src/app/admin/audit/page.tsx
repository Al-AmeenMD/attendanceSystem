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
        <h1 className="text-xl font-bold text-slate-900">Security &amp; Override Audit Trail</h1>
        <p className="mt-1 text-xs text-slate-500">
          Append-only record of security toggle updates, QR code regenerations, device lock resets,
          and manual shift overrides.
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Timestamp ({location.timezone})</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">IP Address</th>
                <th className="px-4 py-3">Details (Before / After)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    No audit events logged yet.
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
                    <tr key={entry.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        {formattedTime}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-800">
                        {entry.actor_email ?? 'System'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex rounded-full bg-slate-900 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {entry.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500">
                        {entry.ip_address ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <pre className="max-h-40 max-w-xl overflow-auto rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-700">
                          {JSON.stringify(entry.details, null, 2)}
                        </pre>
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

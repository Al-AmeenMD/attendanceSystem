import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { GoogleSignInButton, SignOutButton } from '@/components/auth/AuthButtons';
import { SetupChecklist } from '@/components/SetupChecklist';
import { getAuthContext } from '@/lib/auth/session';
import { formatDuration, formatTimeInTimezone } from '@/lib/attendance/time';
import { createAdminSupabaseClient, getOrSeedPrimaryLocation } from '@/lib/supabase/admin';
import type { AttendanceLogRow } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const authCtx = await getAuthContext();

  if (authCtx.status === 'unconfigured') {
    return <SetupChecklist />;
  }

  if (authCtx.status === 'not_allowlisted' || authCtx.status === 'deactivated') {
    redirect(`/unauthorized?reason=${authCtx.status}`);
  }

  const location = await getOrSeedPrimaryLocation();

  let recentLogs: AttendanceLogRow[] = [];
  if (authCtx.status === 'authorized' && authCtx.staff) {
    const admin = createAdminSupabaseClient();
    const { data } = await admin
      .from('attendance_logs')
      .select('*')
      .eq('staff_id', authCtx.staff.id)
      .order('work_date', { ascending: false })
      .limit(10);
    recentLogs = (data as AttendanceLogRow[] | null) ?? [];
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      {/* Minimal Top Bar */}
      <header className="border-b border-[#E6E3DC] bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#141413]" />
            <span className="text-sm font-semibold tracking-tight text-[#141413]">
              {location.name}
            </span>
          </div>
          <div className="flex items-center gap-3">
            {authCtx.staff?.role === 'admin' && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-1 rounded-md bg-[#141413] px-3 py-1.5 text-xs font-medium text-[#FAF9F6] transition hover:bg-[#2A2927]"
              >
                Admin Console
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
            {authCtx.authUser && <SignOutButton />}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        {authCtx.status === 'unauthenticated' ? (
          <div className="mx-auto mt-10 max-w-sm border-t-2 border-[#141413] bg-white p-7 ring-1 ring-[#E6E3DC]">
            <p className="font-mono text-[11px] font-medium tracking-wider text-[#8C8980] uppercase">
              Digital Attendance Ledger
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#141413]">
              {location.name}
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#5C5A54]">
              To clock in or out, scan the printed QR poster at the office entrance. Sign in below
              to review your shift history or manage the hub.
            </p>
            <div className="mt-6">
              <GoogleSignInButton nextPath="/" label="Sign in with Google" />
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Staff Header */}
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E3DC] pb-6">
              <div>
                <p className="font-mono text-[11px] font-medium tracking-wider text-[#8C8980] uppercase">
                  {authCtx.staff?.department} · {authCtx.staff?.role}
                </p>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[#141413]">
                  {authCtx.staff?.full_name}
                </h1>
                <p className="mt-0.5 font-mono text-xs text-[#8C8980]">{authCtx.staff?.email}</p>
              </div>
              <p className="max-w-xs text-xs leading-relaxed text-[#5C5A54]">
                Scan the printed QR poster at the entrance with your phone camera to check in or out.
              </p>
            </div>

            {/* Personal Shift Ledger */}
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-mono text-[11px] font-semibold tracking-wider text-[#8C8980] uppercase">
                  Recent Shifts ({location.timezone})
                </h2>
                <span className="font-mono text-[11px] text-[#8C8980]">
                  Last {recentLogs.length} entries
                </span>
              </div>

              <div className="overflow-hidden border border-[#E6E3DC] bg-white">
                {recentLogs.length === 0 ? (
                  <p className="px-5 py-10 text-center text-xs text-[#8C8980]">
                    No shifts logged yet. Scan the office QR poster on your next arrival.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E6E3DC] bg-[#F5F3EE]/60 font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Check In</th>
                        <th className="px-4 py-2.5">Check Out</th>
                        <th className="px-4 py-2.5">Duration</th>
                        <th className="px-4 py-2.5 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE6] tabular-nums">
                      {recentLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-[#FAF9F6]">
                          <td className="px-4 py-3 font-mono font-medium text-[#141413]">
                            {log.work_date}
                          </td>
                          <td className="px-4 py-3 text-[#141413]">
                            {formatTimeInTimezone(log.check_in_at, location.timezone)}
                          </td>
                          <td className="px-4 py-3 text-[#5C5A54]">
                            {log.check_out_at
                              ? formatTimeInTimezone(log.check_out_at, location.timezone)
                              : '—'}
                          </td>
                          <td className="px-4 py-3 font-mono text-[#5C5A54]">
                            {formatDuration(log.check_in_at, log.check_out_at)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`text-xs font-medium ${
                                log.arrival_status === 'on_time'
                                  ? 'text-[#15803D]'
                                  : 'text-[#B45309]'
                              }`}
                            >
                              {log.arrival_status === 'on_time' ? 'On time' : 'Late'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

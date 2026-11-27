import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, CheckCircle2, Clock, QrCode, ShieldCheck } from 'lucide-react';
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
      .limit(7);
    recentLogs = (data as AttendanceLogRow[] | null) ?? [];
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">{location.name}</h1>
              <p className="text-xs text-slate-500">Digital QR Attendance Portal</p>
            </div>
          </div>
          {authCtx.authUser && <SignOutButton />}
        </div>

        {authCtx.status === 'unauthenticated' ? (
          <div className="mt-6 space-y-4">
            <p className="text-sm leading-relaxed text-slate-600">
              Scan the printed QR code at the hub entrance with your phone camera to check in or
              out, or sign in below to view your attendance history or access the Admin Dashboard.
            </p>
            <GoogleSignInButton nextPath="/" label="Sign in with Google" />
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
              <div>
                <p className="text-xs text-slate-500">Signed in as</p>
                <p className="text-sm font-bold text-slate-900">{authCtx.staff?.full_name}</p>
                <p className="font-mono text-xs text-slate-500">{authCtx.staff?.email}</p>
              </div>
              {authCtx.staff?.role === 'admin' && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-500"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Open Admin Dashboard
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>

            <div className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-600">
              <strong className="text-slate-900">How to Check In / Out:</strong> Point your phone
              camera at the printed QR poster at the office entrance.
            </div>

            <div>
              <h2 className="mb-3 text-xs font-bold tracking-wider text-slate-500 uppercase">
                Your Recent Shifts
              </h2>
              {recentLogs.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No attendance shifts recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {recentLogs.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">{log.work_date}</p>
                        <p className="text-slate-500">
                          {formatTimeInTimezone(log.check_in_at, location.timezone)} →{' '}
                          {log.check_out_at
                            ? formatTimeInTimezone(log.check_out_at, location.timezone)
                            : 'Open'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-600">
                          {formatDuration(log.check_in_at, log.check_out_at)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            log.arrival_status === 'on_time'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {log.arrival_status === 'on_time' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {log.arrival_status === 'on_time' ? 'On Time' : 'Late'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

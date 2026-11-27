import { CheckCircle2, Clock, LogIn, UserMinus } from 'lucide-react';
import { AttendanceTableClient } from '@/components/admin/AttendanceTableClient';
import { getLocalWorkDate } from '@/lib/attendance/time';
import { createAdminSupabaseClient, getOrSeedPrimaryLocation } from '@/lib/supabase/admin';
import type { AttendanceWithStaff, StaffRow } from '@/types/database';

export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    department?: string;
    status?: string;
  }>;
}) {
  const params = await searchParams;
  const location = await getOrSeedPrimaryLocation();
  const todayWorkDate = getLocalWorkDate(new Date(), location.timezone);

  const sevenDaysAgoDate = getLocalWorkDate(
    new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
    location.timezone
  );

  const from = params.from ?? sevenDaysAgoDate;
  const to = params.to ?? todayWorkDate;
  const department = params.department ?? 'all';
  const status = params.status ?? 'all';

  const admin = createAdminSupabaseClient();

  const [{ data: staffData }, { data: todayData }, { data: filteredLogsData }] =
    await Promise.all([
      admin.from('staff').select('*').eq('is_active', true),
      admin.from('attendance_logs').select('*').eq('work_date', todayWorkDate),
      (() => {
        let q = admin
          .from('attendance_logs')
          .select('*, staff:staff_id(id, email, full_name, department, role)')
          .gte('work_date', from)
          .lte('work_date', to)
          .order('work_date', { ascending: false })
          .order('check_in_at', { ascending: false })
          .limit(500);

        if (status === 'on_time' || status === 'late') {
          q = q.eq('arrival_status', status);
        }
        return q;
      })(),
    ]);

  const activeStaff = (staffData ?? []) as StaffRow[];
  const todayLogs = todayData ?? [];
  let filteredLogs = (filteredLogsData ?? []) as AttendanceWithStaff[];

  if (department !== 'all') {
    filteredLogs = filteredLogs.filter((l) => l.staff?.department === department);
  }

  const departments = Array.from(
    new Set(activeStaff.map((s) => s.department).filter(Boolean))
  ).sort();

  const presentNowCount = todayLogs.filter((l) => !l.check_out_at).length;
  const checkedOutTodayCount = todayLogs.filter((l) => Boolean(l.check_out_at)).length;
  const lateTodayCount = todayLogs.filter((l) => l.arrival_status === 'late').length;
  const yetToArriveCount = Math.max(0, activeStaff.length - todayLogs.length);

  const cards = [
    {
      label: 'In Office Now',
      value: presentNowCount,
      sub: `Today (${todayWorkDate})`,
      icon: LogIn,
      tone: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Checked Out Today',
      value: checkedOutTodayCount,
      sub: 'Completed shift',
      icon: CheckCircle2,
      tone: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: 'Late Today',
      value: lateTodayCount,
      sub: `After ${location.work_start_time.slice(0, 5)} + ${location.grace_period_minutes}m`,
      icon: Clock,
      tone: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Yet to Arrive',
      value: yetToArriveCount,
      sub: `Of ${activeStaff.length} active staff`,
      icon: UserMinus,
      tone: 'text-slate-700 bg-slate-100',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Live Attendance Overview</h1>
        <p className="mt-1 text-xs text-slate-500">
          Monitor who is in the building, resolve missed check-outs, and export payroll CSVs.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{card.label}</span>
                <span className={`rounded-lg p-1.5 ${card.tone}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">{card.value}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">{card.sub}</p>
            </div>
          );
        })}
      </div>

      <AttendanceTableClient
        logs={filteredLogs}
        timezone={location.timezone}
        todayWorkDate={todayWorkDate}
        filters={{ from, to, department, status }}
        departments={departments}
      />
    </div>
  );
}

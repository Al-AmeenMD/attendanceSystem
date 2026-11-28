import { AttendanceTableClient } from '@/components/admin/AttendanceTableClient';
import { format24hTo12h, getLocalWorkDate, resolveDaySchedule } from '@/lib/attendance/time';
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
  const now = new Date();
  const todayWorkDate = getLocalWorkDate(now, location.timezone);
  const todaySchedule = resolveDaySchedule(
    now,
    location.timezone,
    location.weekly_schedule,
    location.work_start_time
  );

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
  const yetToArriveCount = todaySchedule.enabled
    ? Math.max(0, activeStaff.length - todayLogs.length)
    : 0;

  const metrics = [
    {
      label: 'In office now',
      value: presentNowCount,
      meta: todaySchedule.enabled
        ? `${todaySchedule.dayLabel} (${format24hTo12h(todaySchedule.start_time)} – ${format24hTo12h(
            todaySchedule.end_time
          )})`
        : `${todaySchedule.dayLabel} (Closed)`,
    },
    {
      label: 'Checked out',
      value: checkedOutTodayCount,
      meta: 'Completed today',
    },
    {
      label: 'Late arrivals',
      value: lateTodayCount,
      meta: todaySchedule.enabled
        ? `After ${format24hTo12h(todaySchedule.start_time)} +${location.grace_period_minutes}m`
        : 'Off day',
    },
    {
      label: 'Not yet in',
      value: yetToArriveCount,
      meta: todaySchedule.enabled
        ? `Of ${activeStaff.length} active staff`
        : 'Closed today',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[#141413]">Attendance</h1>
          <p className="mt-1 text-xs text-[#5C5A54]">
            Daily check-in ledger, missed check-out resolution, and CSV export.
          </p>
        </div>
        <span className="font-mono text-xs text-[#8C8980]">{todayWorkDate}</span>
      </div>

      {/* Unified Hairline Metric Bar */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[#E6E3DC] border border-[#E6E3DC] bg-white sm:grid-cols-4 sm:divide-y-0">
        {metrics.map((m) => (
          <div key={m.label} className="px-5 py-4">
            <p className="text-xs font-medium text-[#5C5A54]">{m.label}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-[#141413] tabular-nums">
              {m.value}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#8C8980]">{m.meta}</p>
          </div>
        ))}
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

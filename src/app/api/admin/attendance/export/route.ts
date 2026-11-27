import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { formatDuration, formatTimeInTimezone } from '@/lib/attendance/time';
import { createAdminSupabaseClient, getOrSeedPrimaryLocation } from '@/lib/supabase/admin';
import type { AttendanceWithStaff } from '@/types/database';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: Request) {
  const authCtx = await getAuthContext();
  if (authCtx.status !== 'authorized' || authCtx.staff?.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  const department = searchParams.get('department');
  const status = searchParams.get('status');

  const location = await getOrSeedPrimaryLocation();
  const admin = createAdminSupabaseClient();

  let query = admin
    .from('attendance_logs')
    .select('*, staff:staff_id(id, email, full_name, department, role)')
    .order('work_date', { ascending: false })
    .order('check_in_at', { ascending: false })
    .limit(5000);

  if (from) query = query.gte('work_date', from);
  if (to) query = query.lte('work_date', to);
  if (status === 'on_time' || status === 'late') {
    query = query.eq('arrival_status', status);
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let rows = (data ?? []) as AttendanceWithStaff[];
  if (department && department !== 'all') {
    rows = rows.filter((r) => r.staff?.department === department);
  }

  const headers = [
    'Date',
    'Staff Name',
    'Email',
    'Department',
    'Check In',
    'Check Out',
    'Duration',
    'Arrival Status',
    'Check-In IP',
    'Manually Edited',
    'Notes',
  ];

  const lines = [
    headers.join(','),
    ...rows.map((r) =>
      [
        r.work_date,
        r.staff?.full_name ?? 'Unknown',
        r.staff?.email ?? '',
        r.staff?.department ?? '',
        formatTimeInTimezone(r.check_in_at, location.timezone),
        r.check_out_at ? formatTimeInTimezone(r.check_out_at, location.timezone) : 'Missed / Open',
        formatDuration(r.check_in_at, r.check_out_at),
        r.arrival_status === 'on_time' ? 'On Time' : 'Late',
        r.check_in_ip ?? '',
        r.manually_edited ? 'Yes' : 'No',
        r.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    ),
  ];

  // Include UTF-8 BOM so Microsoft Excel opens names & symbols cleanly
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const filename = `hub-attendance-${from ?? 'all'}-to-${to ?? 'latest'}.csv`;

  return new NextResponse(csvContent, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}

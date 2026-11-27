'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Download, X } from 'lucide-react';
import {
  formatDuration,
  formatTimeInputValue,
  formatTimeInTimezone,
} from '@/lib/attendance/time';
import type { ArrivalStatus, AttendanceWithStaff } from '@/types/database';

interface AttendanceTableClientProps {
  logs: AttendanceWithStaff[];
  timezone: string;
  todayWorkDate: string;
  filters: {
    from: string;
    to: string;
    department: string;
    status: string;
  };
  departments: string[];
}

export function AttendanceTableClient({
  logs,
  timezone,
  todayWorkDate,
  filters,
  departments,
}: AttendanceTableClientProps) {
  const router = useRouter();
  const [editingLog, setEditingLog] = useState<AttendanceWithStaff | null>(null);
  const [checkInTime, setCheckInTime] = useState('');
  const [checkOutTime, setCheckOutTime] = useState('');
  const [arrivalStatus, setArrivalStatus] = useState<ArrivalStatus>('on_time');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openEditModal(log: AttendanceWithStaff) {
    setEditingLog(log);
    setCheckInTime(formatTimeInputValue(log.check_in_at, timezone));
    setCheckOutTime(formatTimeInputValue(log.check_out_at, timezone));
    setArrivalStatus(log.arrival_status);
    setNotes(log.notes ?? '');
    setError(null);
  }

  async function handleSaveOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!editingLog) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(`/api/admin/attendance/${editingLog.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          checkInTime,
          checkOutTime: checkOutTime.trim() ? checkOutTime.trim() : null,
          arrivalStatus,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update shift.');
      }
      setEditingLog(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected error');
    } finally {
      setSaving(false);
    }
  }

  const exportParams = new URLSearchParams();
  if (filters.from) exportParams.set('from', filters.from);
  if (filters.to) exportParams.set('to', filters.to);
  if (filters.department && filters.department !== 'all') {
    exportParams.set('department', filters.department);
  }
  if (filters.status && filters.status !== 'all') {
    exportParams.set('status', filters.status);
  }

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <form
        method="GET"
        action="/admin"
        className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E6E3DC] pb-4"
      >
        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
              From
            </label>
            <input
              type="date"
              name="from"
              defaultValue={filters.from}
              className="mt-1 rounded-md border border-[#D8D5CD] bg-white px-2.5 py-1.5 font-mono text-xs text-[#141413]"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
              To
            </label>
            <input
              type="date"
              name="to"
              defaultValue={filters.to}
              className="mt-1 rounded-md border border-[#D8D5CD] bg-white px-2.5 py-1.5 font-mono text-xs text-[#141413]"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
              Department
            </label>
            <select
              name="department"
              defaultValue={filters.department}
              className="mt-1 rounded-md border border-[#D8D5CD] bg-white px-2.5 py-1.5 text-xs text-[#141413]"
            >
              <option value="all">All</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
              Arrival
            </label>
            <select
              name="status"
              defaultValue={filters.status}
              className="mt-1 rounded-md border border-[#D8D5CD] bg-white px-2.5 py-1.5 text-xs text-[#141413]"
            >
              <option value="all">All</option>
              <option value="on_time">On time</option>
              <option value="late">Late</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-md bg-[#141413] px-3.5 py-1.5 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2927]"
          >
            Filter
          </button>
        </div>

        <a
          href={`/api/admin/attendance/export?${exportParams.toString()}`}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D8D5CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] transition hover:bg-[#F5F3EE]"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
          Export CSV
        </a>
      </form>

      {/* Ledger Table */}
      <div className="overflow-hidden border border-[#E6E3DC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6E3DC] bg-[#F5F3EE]/60 font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Staff</th>
                <th className="px-4 py-2.5">In</th>
                <th className="px-4 py-2.5">Out</th>
                <th className="px-4 py-2.5">Duration</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Note / IP</th>
                <th className="px-4 py-2.5 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6] tabular-nums">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-xs text-[#8C8980]">
                    No shifts found for the selected filter range.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const isMissedCheckout = log.work_date < todayWorkDate && !log.check_out_at;

                  return (
                    <tr key={log.id} className="transition-colors hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3 font-mono whitespace-nowrap text-[#5C5A54]">
                        {log.work_date}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#141413]">
                          {log.staff?.full_name ?? 'Unknown'}
                        </p>
                        <p className="text-[11px] text-[#8C8980]">{log.staff?.department}</p>
                      </td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap text-[#141413]">
                        {formatTimeInTimezone(log.check_in_at, timezone)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {log.check_out_at ? (
                          <span className="font-mono text-[#141413]">
                            {formatTimeInTimezone(log.check_out_at, timezone)}
                          </span>
                        ) : isMissedCheckout ? (
                          <span className="font-medium text-[#B45309]">Missed</span>
                        ) : (
                          <span className="font-medium text-[#15803D]">In office</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap text-[#5C5A54]">
                        {isMissedCheckout ? '—' : formatDuration(log.check_in_at, log.check_out_at)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            log.arrival_status === 'on_time'
                              ? 'text-[#15803D]'
                              : 'text-[#B45309]'
                          }`}
                        >
                          {log.arrival_status === 'on_time' ? 'On time' : 'Late'}
                        </span>
                        {log.manually_edited && (
                          <span className="ml-2 font-mono text-[10px] text-[#8C8980]">
                            [edited]
                          </span>
                        )}
                      </td>
                      <td className="max-w-[200px] px-4 py-3">
                        {log.notes && (
                          <p className="truncate text-[#141413]" title={log.notes}>
                            {log.notes}
                          </p>
                        )}
                        {log.check_in_ip && (
                          <p className="font-mono text-[10px] text-[#8C8980]">{log.check_in_ip}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(log)}
                          className="font-medium text-[#5C5A54] underline decoration-[#D8D5CD] underline-offset-4 transition hover:text-[#141413] hover:decoration-[#141413]"
                        >
                          {isMissedCheckout ? 'Close shift' : 'Edit'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit / Close Shift Modal */}
      {editingLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/40 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md border border-[#DFDCD4] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-[#EFECE6] pb-4">
              <div>
                <h3 className="text-base font-semibold text-[#141413]">Edit / Close Shift</h3>
                <p className="mt-0.5 font-mono text-[11px] text-[#8C8980]">
                  {editingLog.staff?.full_name} · {editingLog.work_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLog(null)}
                className="rounded p-1 text-[#8C8980] hover:bg-[#F5F3EE] hover:text-[#141413]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOverride} className="mt-5 space-y-4">
              {error && (
                <div className="border-l-2 border-[#B91C1C] bg-[#FDF2F2] px-3 py-2 text-xs text-[#991B1B]">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                    Check In ({timezone})
                  </label>
                  <input
                    type="time"
                    required
                    value={checkInTime}
                    onChange={(e) => setCheckInTime(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-[#D8D5CD] px-3 py-2 font-mono text-xs text-[#141413]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                      Check Out
                    </label>
                    {checkOutTime && (
                      <button
                        type="button"
                        onClick={() => setCheckOutTime('')}
                        className="font-mono text-[10px] text-[#8C8980] underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="time"
                    value={checkOutTime}
                    onChange={(e) => setCheckOutTime(e.target.value)}
                    className="mt-1.5 w-full rounded-md border border-[#D8D5CD] px-3 py-2 font-mono text-xs text-[#141413]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                  Arrival Status
                </label>
                <select
                  value={arrivalStatus}
                  onChange={(e) => setArrivalStatus(e.target.value as ArrivalStatus)}
                  className="mt-1.5 w-full rounded-md border border-[#D8D5CD] bg-white px-3 py-2 text-xs text-[#141413]"
                >
                  <option value="on_time">On time</option>
                  <option value="late">Late</option>
                </select>
              </div>

              <div>
                <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                  Reason / Note
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Excused - ISP outage, or Closed missed evening scan"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#D8D5CD] px-3 py-2 text-xs text-[#141413]"
                />
                <p className="mt-1 font-mono text-[10px] text-[#8C8980]">
                  Logged to Audit Trail with before/after timestamps.
                </p>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#EFECE6] pt-4">
                <button
                  type="button"
                  onClick={() => setEditingLog(null)}
                  className="rounded-md border border-[#D8D5CD] bg-white px-3.5 py-2 text-xs font-medium text-[#5C5A54] hover:text-[#141413]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-md bg-[#141413] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2927] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save override'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

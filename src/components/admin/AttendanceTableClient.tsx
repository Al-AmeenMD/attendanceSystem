'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, Download, Edit3, X } from 'lucide-react';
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
      {/* Filter & Export Bar */}
      <form
        method="GET"
        action="/admin"
        className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500">From</label>
            <input
              type="date"
              name="from"
              defaultValue={filters.from}
              className="mt-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500">To</label>
            <input
              type="date"
              name="to"
              defaultValue={filters.to}
              className="mt-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500">Department</label>
            <select
              name="department"
              defaultValue={filters.department}
              className="mt-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="all">All Departments</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500">Arrival</label>
            <select
              name="status"
              defaultValue={filters.status}
              className="mt-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="all">All Statuses</option>
              <option value="on_time">On Time</option>
              <option value="late">Late</option>
            </select>
          </div>
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Apply Filters
          </button>
        </div>

        <a
          href={`/api/admin/attendance/export?${exportParams.toString()}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </a>
      </form>

      {/* Attendance Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Staff</th>
                <th className="px-4 py-3">Check In</th>
                <th className="px-4 py-3">Check Out</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Notes / Network</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No attendance shifts match the selected date range and filters.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const isMissedCheckout =
                    log.work_date < todayWorkDate && !log.check_out_at;

                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-medium whitespace-nowrap text-slate-800">
                        {log.work_date}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">
                          {log.staff?.full_name ?? 'Unknown Staff'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {log.staff?.department} · {log.staff?.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium whitespace-nowrap text-slate-800">
                        {formatTimeInTimezone(log.check_in_at, timezone)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {log.check_out_at ? (
                          <span className="font-medium text-slate-800">
                            {formatTimeInTimezone(log.check_out_at, timezone)}
                          </span>
                        ) : isMissedCheckout ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                            <AlertCircle className="h-3 w-3" />
                            Missed Check-Out
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            In Office
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        {isMissedCheckout
                          ? 'Unclosed'
                          : formatDuration(log.check_in_at, log.check_out_at)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            log.arrival_status === 'on_time'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {log.arrival_status === 'on_time' ? 'On Time' : 'Late'}
                        </span>
                        {log.manually_edited && (
                          <span className="ml-1.5 inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                            Edited
                          </span>
                        )}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-slate-500">
                        {log.notes && (
                          <p className="truncate font-medium text-slate-700" title={log.notes}>
                            {log.notes}
                          </p>
                        )}
                        {log.check_in_ip && (
                          <p className="font-mono text-[10px] text-slate-400">
                            IP: {log.check_in_ip}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(log)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Edit3 className="h-3 w-3" />
                          {isMissedCheckout ? 'Close Shift' : 'Edit'}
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Edit / Close Shift</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {editingLog.staff?.full_name} · {editingLog.work_date} ({timezone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLog(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOverride} className="mt-5 space-y-4">
              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Check-In Time
                  </label>
                  <input
                    type="time"
                    required
                    value={checkInTime}
                    onChange={(e) => setCheckInTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-700">
                      Check-Out Time
                    </label>
                    {checkOutTime && (
                      <button
                        type="button"
                        onClick={() => setCheckOutTime('')}
                        className="text-[10px] font-medium text-slate-500 underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="time"
                    value={checkOutTime}
                    onChange={(e) => setCheckOutTime(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Arrival Status</label>
                <select
                  value={arrivalStatus}
                  onChange={(e) => setArrivalStatus(e.target.value as ArrivalStatus)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                >
                  <option value="on_time">On Time</option>
                  <option value="late">Late</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Admin Note / Override Reason
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Closed missed evening scan, or Excused - ISP outage"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
                />
                <p className="mt-1 text-[11px] text-slate-400">
                  Every manual edit is recorded in the Audit Log with before/after values.
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingLog(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Shift Override'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

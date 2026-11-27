'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LockOpen, Smartphone, UserPlus } from 'lucide-react';
import type { StaffRole, StaffRow } from '@/types/database';

export function StaffManagerClient({
  initialStaff,
  currentAdminId,
  deviceBindingEnabled,
}: {
  initialStaff: StaffRow[];
  currentAdminId: string;
  deviceBindingEnabled: boolean;
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [role, setRole] = useState<StaffRole>('staff');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    setAdding(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/admin/staff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, department, role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add staff.');

      setFullName('');
      setEmail('');
      setFeedback({ type: 'ok', text: `Added ${data.staff.email} to the allowlist.` });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to add staff.',
      });
    } finally {
      setAdding(false);
    }
  }

  async function updateStaff(id: string, payload: Record<string, unknown>, successMsg?: string) {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/staff/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Update failed.');
      if (successMsg) setFeedback({ type: 'ok', text: successMsg });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Update failed.',
      });
    } finally {
      setBusyId(null);
    }
  }

  const filtered = initialStaff.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.full_name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Add Staff Card */}
      <form
        onSubmit={handleAddStaff}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
      >
        <div className="mb-4 flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">Add Staff Google Account</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Full name (e.g. Adaobi Okafor)"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
          <input
            type="email"
            required
            placeholder="Google email (e.g. adaobi@gmail.com)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
          <input
            type="text"
            required
            placeholder="Department (e.g. Engineering)"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900"
          />
          <div className="flex gap-2">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              disabled={adding}
              className="flex-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {adding ? 'Adding...' : 'Allowlist'}
            </button>
          </div>
        </div>

        {feedback && (
          <p
            className={`mt-3 rounded-lg px-3 py-2 text-xs font-medium ${
              feedback.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800'
                : 'bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </form>

      {/* Staff Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <p className="text-xs font-semibold text-slate-600">
            {filtered.length} allowlisted account{filtered.length === 1 ? '' : 's'} · Device Lock is{' '}
            <strong>{deviceBindingEnabled ? 'ON' : 'OFF'}</strong>
          </p>
          <input
            type="search"
            placeholder="Search name, Gmail, or department..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs sm:w-64"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Staff Member</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Device Lock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((person) => {
                const isBound = Boolean(person.bound_device_hash);
                const isSelf = person.id === currentAdminId;

                return (
                  <tr key={person.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{person.full_name}</p>
                      <p className="font-mono text-[11px] text-slate-500">{person.email}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{person.department}</td>
                    <td className="px-4 py-3">
                      <select
                        disabled={isSelf || busyId === person.id}
                        value={person.role}
                        onChange={(e) =>
                          updateStaff(
                            person.id,
                            { role: e.target.value },
                            `Updated role for ${person.email}.`
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 disabled:opacity-60"
                      >
                        <option value="staff">Staff</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {isBound ? (
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <Smartphone className="h-3 w-3" />
                            Bound
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {person.bound_device_label ?? 'Phone'}
                          </span>
                        </div>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                          Unbound
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          person.is_active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {person.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {isBound && (
                          <button
                            type="button"
                            disabled={busyId === person.id}
                            onClick={() =>
                              updateStaff(
                                person.id,
                                { resetDeviceLock: true },
                                `Reset device lock for ${person.full_name}. Their next check-in will bind their new phone.`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                          >
                            <LockOpen className="h-3 w-3" />
                            Reset Device Lock
                          </button>
                        )}
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={busyId === person.id}
                            onClick={() =>
                              updateStaff(
                                person.id,
                                { isActive: !person.is_active },
                                `${person.is_active ? 'Deactivated' : 'Reactivated'} ${person.email}.`
                              )
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            {person.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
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
      {/* Add Allowlisted Member */}
      <form
        onSubmit={handleAddStaff}
        className="border border-[#E6E3DC] bg-white p-5"
      >
        <p className="font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
          Add Staff Member
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="rounded-md border border-[#D8D5CD] px-3 py-2 text-xs text-[#141413] placeholder:text-[#A3A096]"
          />
          <input
            type="email"
            required
            placeholder="name@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-md border border-[#D8D5CD] px-3 py-2 font-mono text-xs text-[#141413] placeholder:font-sans placeholder:text-[#A3A096]"
          />
          <input
            type="text"
            required
            placeholder="Department"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded-md border border-[#D8D5CD] px-3 py-2 text-xs text-[#141413] placeholder:text-[#A3A096]"
          />
          <div className="flex gap-2">
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="rounded-md border border-[#D8D5CD] bg-white px-2.5 py-2 text-xs text-[#141413]"
            >
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
            <button
              type="submit"
              disabled={adding}
              className="flex-1 rounded-md bg-[#141413] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2927] disabled:opacity-50"
            >
              {adding ? 'Adding...' : 'Add'}
            </button>
          </div>
        </div>

        {feedback && (
          <p
            className={`mt-3 border-l-2 px-3 py-2 text-xs ${
              feedback.type === 'ok'
                ? 'border-[#15803D] bg-[#F2FBF5] text-[#166534]'
                : 'border-[#B91C1C] bg-[#FDF2F2] text-[#991B1B]'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </form>

      {/* Directory Table */}
      <div className="overflow-hidden border border-[#E6E3DC] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6E3DC] px-4 py-3">
          <p className="font-mono text-[11px] text-[#8C8980]">
            {filtered.length} member{filtered.length === 1 ? '' : 's'} · Device Lock{' '}
            <strong className="text-[#141413]">{deviceBindingEnabled ? 'ON' : 'OFF'}</strong>
          </p>
          <input
            type="search"
            placeholder="Filter by name, Gmail, or team..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-[#D8D5CD] px-3 py-1.5 text-xs text-[#141413] placeholder:text-[#A3A096] sm:w-64"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6E3DC] bg-[#F5F3EE]/60 font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
              <tr>
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Team</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Device Lock</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {filtered.map((person) => {
                const isBound = Boolean(person.bound_device_hash);
                const isSelf = person.id === currentAdminId;

                return (
                  <tr key={person.id} className="transition-colors hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#141413]">{person.full_name}</p>
                      <p className="font-mono text-[11px] text-[#8C8980]">{person.email}</p>
                    </td>
                    <td className="px-4 py-3 text-[#5C5A54]">{person.department}</td>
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
                        className="rounded border border-[#D8D5CD] bg-white px-2 py-1 text-xs text-[#141413] disabled:opacity-50"
                      >
                        <option value="staff">Staff</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      {isBound ? (
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[#15803D]">Bound</span>
                          <span className="font-mono text-[10px] text-[#8C8980]">
                            {person.bound_device_label ?? 'Phone'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[#8C8980]">Unbound</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium ${
                          person.is_active ? 'text-[#141413]' : 'text-[#8C8980]'
                        }`}
                      >
                        {person.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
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
                            className="font-medium text-[#B45309] underline decoration-[#E7CFA3] underline-offset-4 hover:decoration-[#B45309]"
                          >
                            Reset lock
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
                            className="font-medium text-[#5C5A54] underline decoration-[#D8D5CD] underline-offset-4 hover:text-[#141413]"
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

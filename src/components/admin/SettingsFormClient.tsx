'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Crosshair, Plus, X } from 'lucide-react';
import { DAY_ORDER, normalizeWeeklySchedule } from '@/lib/attendance/time';
import { classifyIpEntry, type IpVersion } from '@/lib/attendance/verification';
import type { DayKey, LocationRow, WeeklySchedule } from '@/types/database';

interface SettingsFormClientProps {
  location: LocationRow;
  currentAdminIp: string | null;
  currentAdminIpVersion: IpVersion;
  suggestedIpv6Cidr: string | null;
}

const COMMON_TIMEZONES = [
  'Africa/Lagos',
  'Africa/Accra',
  'Africa/Nairobi',
  'Africa/Johannesburg',
  'Europe/London',
  'UTC',
  'America/New_York',
];

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
        checked ? 'bg-[#141413]' : 'bg-[#D8D5CD]'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-4.5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function SettingsFormClient({
  location,
  currentAdminIp,
  currentAdminIpVersion,
  suggestedIpv6Cidr,
}: SettingsFormClientProps) {
  const router = useRouter();
  const [name, setName] = useState(location.name);
  const [timezone, setTimezone] = useState(location.timezone);
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklySchedule>(() =>
    normalizeWeeklySchedule(location.weekly_schedule, location.work_start_time)
  );
  const [allowOffDayCheckins, setAllowOffDayCheckins] = useState<boolean>(
    location.allow_off_day_checkins ?? false
  );
  const [gracePeriodMinutes, setGracePeriodMinutes] = useState(location.grace_period_minutes);

  const [wifiCheckEnabled, setWifiCheckEnabled] = useState(location.wifi_check_enabled);
  const [allowedIps, setAllowedIps] = useState<string[]>(location.allowed_ips ?? []);
  const [newIpInput, setNewIpInput] = useState('');

  const [gpsCheckEnabled, setGpsCheckEnabled] = useState(location.gps_check_enabled);
  const [latitude, setLatitude] = useState<string>(
    location.latitude !== null ? String(location.latitude) : ''
  );
  const [longitude, setLongitude] = useState<string>(
    location.longitude !== null ? String(location.longitude) : ''
  );
  const [geofenceRadiusMeters, setGeofenceRadiusMeters] = useState(
    location.geofence_radius_meters
  );

  const [deviceBindingEnabled, setDeviceBindingEnabled] = useState(
    location.device_binding_enabled
  );

  const [capturingGps, setCapturingGps] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  function updateDaySchedule(
    dayKey: DayKey,
    patch: Partial<{ enabled: boolean; start_time: string; end_time: string }>
  ) {
    setWeeklySchedule((prev) => ({
      ...prev,
      [dayKey]: {
        ...prev[dayKey],
        ...patch,
      },
    }));
  }

  function addIpEntry(raw: string) {
    const classified = classifyIpEntry(raw);
    if (!classified.valid) {
      setFeedback({
        type: 'err',
        text: `"${raw}" is not a valid IPv4, IPv6, or CIDR block (e.g. 197.210.10.5 or 2c0f:f5c0:100:2::/64).`,
      });
      return;
    }
    if (!allowedIps.includes(classified.normalized)) {
      setAllowedIps((prev) => [...prev, classified.normalized]);
    }
    setNewIpInput('');
    setFeedback(null);
  }

  function removeIpEntry(target: string) {
    setAllowedIps((prev) => prev.filter((item) => item !== target));
  }

  function handleCaptureCurrentGps() {
    if (!('geolocation' in navigator)) {
      setFeedback({ type: 'err', text: 'Geolocation is not supported in this browser.' });
      return;
    }
    setCapturingGps(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setCapturingGps(false);
      },
      (err) => {
        setFeedback({ type: 'err', text: `Unable to read GPS: ${err.message}` });
        setCapturingGps(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          timezone,
          weeklySchedule,
          allowOffDayCheckins,
          gracePeriodMinutes: Number(gracePeriodMinutes),
          wifiCheckEnabled,
          allowedIps,
          gpsCheckEnabled,
          latitude: latitude.trim() === '' ? null : Number(latitude),
          longitude: longitude.trim() === '' ? null : Number(longitude),
          geofenceRadiusMeters: Number(geofenceRadiusMeters),
          deviceBindingEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save settings.');

      setFeedback({ type: 'ok', text: 'Settings saved and recorded in Audit Log.' });
      router.refresh();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSaving(false);
    }
  }

  const policySummary =
    wifiCheckEnabled && gpsCheckEnabled
      ? 'Strict AND — staff must match an allowed Office IP AND be inside the GPS radius.'
      : wifiCheckEnabled
        ? 'Wi-Fi IP only — staff must be connected to an allowed Office IPv4/IPv6 network.'
        : gpsCheckEnabled
          ? `GPS geofence only — staff must be within ${geofenceRadiusMeters}m of office coordinates.`
          : 'Unrestricted (QR only) — both Wi-Fi and GPS checks are off.';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Active Rule Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border border-[#E6E3DC] bg-white px-4 py-3 text-xs">
        <span className="font-mono text-[11px] font-semibold tracking-wider text-[#8C8980] uppercase">
          Active Policy
        </span>
        <span className="font-medium text-[#141413]">{policySummary}</span>
      </div>

      {feedback && (
        <div
          className={`border-l-2 px-4 py-3 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-[#15803D] bg-[#F2FBF5] text-[#166534]'
              : 'border-[#B91C1C] bg-[#FDF2F2] text-[#991B1B]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="divide-y divide-[#E6E3DC] border border-[#E6E3DC] bg-white">
        {/* Row 1: Weekly Operating Schedule */}
        <section className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3">
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Weekly Schedule</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5C5A54]">
              Set working days, resumption times, and closing hours for each day of the week.
            </p>
            <div className="mt-4 space-y-3 border-t border-[#EFECE6] pt-4">
              <div>
                <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                  Late Grace Period (mins)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={gracePeriodMinutes}
                  onChange={(e) => setGracePeriodMinutes(Number(e.target.value))}
                  className="mt-1 w-28 rounded-md border border-[#D8D5CD] px-3 py-1.5 font-mono text-xs text-[#141413]"
                />
              </div>

              <div className="flex items-start justify-between gap-3 pt-1">
                <div>
                  <p className="text-xs font-medium text-[#141413]">Allow off-day check-ins</p>
                  <p className="mt-0.5 text-[11px] text-[#8C8980]">
                    When off, scans on closed days (e.g. Sunday) are blocked.
                  </p>
                </div>
                <Switch
                  checked={allowOffDayCheckins}
                  onChange={setAllowOffDayCheckins}
                  label="Allow check-ins on closed days"
                />
              </div>
            </div>
          </div>

          <div className="md:col-span-2">
            <div className="divide-y divide-[#EFECE6] border border-[#E6E3DC]">
              {DAY_ORDER.map(({ key, label }) => {
                const day = weeklySchedule[key];
                return (
                  <div
                    key={key}
                    className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs ${
                      day.enabled ? 'bg-white' : 'bg-[#FAF9F6] text-[#8C8980]'
                    }`}
                  >
                    <div className="flex w-36 items-center gap-3">
                      <Switch
                        checked={day.enabled}
                        onChange={(next) => updateDaySchedule(key, { enabled: next })}
                        label={`Toggle ${label}`}
                      />
                      <span
                        className={`font-medium ${
                          day.enabled ? 'text-[#141413]' : 'text-[#8C8980]'
                        }`}
                      >
                        {label}
                      </span>
                    </div>

                    {day.enabled ? (
                      <div className="flex items-center gap-2 font-mono">
                        <input
                          type="time"
                          value={day.start_time}
                          onChange={(e) =>
                            updateDaySchedule(key, { start_time: e.target.value })
                          }
                          className="rounded border border-[#D8D5CD] bg-white px-2.5 py-1 text-xs text-[#141413]"
                        />
                        <span className="text-[#8C8980]">to</span>
                        <input
                          type="time"
                          value={day.end_time}
                          onChange={(e) =>
                            updateDaySchedule(key, { end_time: e.target.value })
                          }
                          className="rounded border border-[#D8D5CD] bg-white px-2.5 py-1 text-xs text-[#141413]"
                        />
                      </div>
                    ) : (
                      <span className="font-mono text-[11px] text-[#8C8980]">
                        Closed {allowOffDayCheckins ? '(check-in allowed)' : '(no check-ins)'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Row 2: Office Wi-Fi IP */}
        <section className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3">
          <div>
            <div className="flex items-center justify-between md:block">
              <h2 className="text-sm font-semibold text-[#141413]">Office Wi-Fi IP</h2>
              <div className="md:mt-3">
                <Switch
                  checked={wifiCheckEnabled}
                  onChange={setWifiCheckEnabled}
                  label="Toggle Office Wi-Fi IP check"
                />
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#5C5A54]">
              Accepts multiple IPv4, IPv6, and CIDR ranges for dual-stack routers (Starlink,
              FiberOne, Spectranet).
            </p>
          </div>

          <div className="space-y-4 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#EFECE6] bg-[#FAF9F6] px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-[#8C8980]">Your IP:</span>
                <code className="font-mono font-medium text-[#141413]">
                  {currentAdminIp ?? 'Unavailable'}
                </code>
                {currentAdminIpVersion !== 'invalid' && (
                  <span className="rounded bg-[#E6E3DC] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5C5A54] uppercase">
                    {currentAdminIpVersion}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {currentAdminIp && (
                  <button
                    type="button"
                    onClick={() => addIpEntry(currentAdminIp)}
                    className="inline-flex items-center gap-1 rounded-md bg-[#141413] px-2.5 py-1 text-[11px] font-medium text-[#FAF9F6] hover:bg-[#2A2927]"
                  >
                    <Plus className="h-3 w-3" />
                    Add current IP
                  </button>
                )}
                {suggestedIpv6Cidr && (
                  <button
                    type="button"
                    onClick={() => addIpEntry(suggestedIpv6Cidr)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D8D5CD] bg-white px-2.5 py-1 text-[11px] font-medium text-[#141413] hover:bg-[#F5F3EE]"
                  >
                    <Plus className="h-3 w-3" />
                    Add /64 IPv6 subnet
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="197.210.10.5 or 2c0f:f5c0:100:2::/64"
                value={newIpInput}
                onChange={(e) => setNewIpInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (newIpInput.trim()) addIpEntry(newIpInput);
                  }
                }}
                className="flex-1 rounded-md border border-[#D8D5CD] px-3 py-2 font-mono text-xs text-[#141413] placeholder:text-[#A3A096]"
              />
              <button
                type="button"
                onClick={() => {
                  if (newIpInput.trim()) addIpEntry(newIpInput);
                }}
                className="rounded-md border border-[#D8D5CD] bg-white px-3.5 py-2 text-xs font-medium text-[#141413] hover:bg-[#F5F3EE]"
              >
                Add
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {allowedIps.length === 0 ? (
                <p className="font-mono text-[11px] text-[#8C8980]">No IPs configured yet.</p>
              ) : (
                allowedIps.map((entry) => {
                  const info = classifyIpEntry(entry);
                  return (
                    <span
                      key={entry}
                      className="inline-flex items-center gap-2 rounded-md border border-[#E6E3DC] bg-[#FAF9F6] px-2.5 py-1 font-mono text-xs text-[#141413]"
                    >
                      <span>{entry}</span>
                      <span className="text-[10px] text-[#8C8980] uppercase">
                        {info.version}
                        {info.isCidr ? '/CIDR' : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeIpEntry(entry)}
                        className="text-[#8C8980] hover:text-[#B91C1C]"
                        aria-label={`Remove ${entry}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Row 3: GPS Geofence */}
        <section className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3">
          <div>
            <div className="flex items-center justify-between md:block">
              <h2 className="text-sm font-semibold text-[#141413]">GPS Geofence</h2>
              <div className="md:mt-3">
                <Switch
                  checked={gpsCheckEnabled}
                  onChange={setGpsCheckEnabled}
                  label="Toggle GPS Geofence"
                />
              </div>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#5C5A54]">
              Requires staff devices to be within the configured meter radius of the office.
            </p>
          </div>

          <div className="space-y-3 md:col-span-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                  Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="6.524379"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D8D5CD] px-3 py-2 font-mono text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                  Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="3.379206"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[#D8D5CD] px-3 py-2 font-mono text-xs text-[#141413]"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                  Radius (m)
                </label>
                <input
                  type="number"
                  min={15}
                  max={5000}
                  value={geofenceRadiusMeters}
                  onChange={(e) => setGeofenceRadiusMeters(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-[#D8D5CD] px-3 py-2 font-mono text-xs text-[#141413]"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={capturingGps}
              onClick={handleCaptureCurrentGps}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8D5CD] bg-white px-3 py-1.5 text-xs font-medium text-[#141413] hover:bg-[#F5F3EE]"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {capturingGps ? 'Reading GPS...' : 'Capture current office coordinates'}
            </button>
          </div>
        </section>

        {/* Row 4: Device Binding */}
        <section className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3">
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Device Lock</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#5C5A54]">
              Prevents buddy punching by binding each staff account to their phone browser on first
              check-in.
            </p>
          </div>
          <div className="flex items-center justify-between md:col-span-2">
            <span className="text-xs font-medium text-[#141413]">
              {deviceBindingEnabled
                ? 'Active — reset individual phones in Staff Directory'
                : 'Disabled — staff can punch from any browser'}
            </span>
            <Switch
              checked={deviceBindingEnabled}
              onChange={setDeviceBindingEnabled}
              label="Toggle Device Binding"
            />
          </div>
        </section>

        {/* Row 5: Organisation Identity */}
        <section className="grid grid-cols-1 gap-6 p-6 md:grid-cols-3">
          <div>
            <h2 className="text-sm font-semibold text-[#141413]">Organisation</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#5C5A54]">
              Controls the name printed on posters and timezone used for daily date boundaries.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:col-span-2">
            <div>
              <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                Hub Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D8D5CD] px-3 py-2 text-xs text-[#141413]"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] font-semibold tracking-wider text-[#8C8980] uppercase">
                System Timezone
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#D8D5CD] bg-white px-3 py-2 font-mono text-xs text-[#141413]"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-[#141413] px-5 py-2.5 text-xs font-medium text-[#FAF9F6] transition hover:bg-[#2A2927] disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save changes'}
        </button>
      </div>
    </form>
  );
}

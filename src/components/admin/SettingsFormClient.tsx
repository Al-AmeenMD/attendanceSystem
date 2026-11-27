'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Crosshair, MapPin, Plus, ShieldCheck, Smartphone, Trash2, Wifi } from 'lucide-react';
import { classifyIpEntry, type IpVersion } from '@/lib/attendance/verification';
import type { LocationRow } from '@/types/database';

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

export function SettingsFormClient({
  location,
  currentAdminIp,
  currentAdminIpVersion,
  suggestedIpv6Cidr,
}: SettingsFormClientProps) {
  const router = useRouter();
  const [name, setName] = useState(location.name);
  const [timezone, setTimezone] = useState(location.timezone);
  const [workStartTime, setWorkStartTime] = useState(location.work_start_time.slice(0, 5));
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
          workStartTime,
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

      setFeedback({ type: 'ok', text: 'Security & office settings saved and logged to Audit Trail.' });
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

  const activePolicyDescription =
    wifiCheckEnabled && gpsCheckEnabled
      ? 'STRICT AND: Staff must match an Allowed Office Wi-Fi IP AND be inside the GPS Geofence.'
      : wifiCheckEnabled
        ? 'WI-FI ONLY: Staff must be connected to an Allowed Office IPv4/IPv6 network (no GPS prompt).'
        : gpsCheckEnabled
          ? `GPS ONLY: Staff must be within ${geofenceRadiusMeters}m of the office coordinates.`
          : 'BOTH OFF (QR ONLY): Location checks are disabled — any active allowlisted staff scanning the current QR can check in.';

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {/* Live Policy Banner */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-950">
        <div className="flex items-center gap-2 font-bold">
          <ShieldCheck className="h-4 w-4 text-indigo-600" />
          Active Verification Policy
        </div>
        <p className="mt-1 text-indigo-900">{activePolicyDescription}</p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border p-3.5 text-xs font-medium ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. Office Wi-Fi IP Guard (Dual-Stack IPv4 + IPv6) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-sky-50 p-2.5 text-sky-700">
              <Wifi className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Office Wi-Fi IP Verification</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Supports dual-stack IPv4, IPv6, and CIDR ranges (e.g. Starlink, FiberOne, Spectranet).
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={wifiCheckEnabled}
              onChange={(e) => setWifiCheckEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-slate-900"
            />
            <span className="text-xs font-bold text-slate-800">
              {wifiCheckEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </label>
        </div>

        {/* Detected Admin IP Quick-Add */}
        <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-slate-500">Your current detected IP:</span>
              <code className="rounded bg-white px-2 py-0.5 font-mono font-semibold text-slate-900 shadow-2xs">
                {currentAdminIp ?? 'Unavailable'}
              </code>
              {currentAdminIpVersion !== 'invalid' && (
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800 uppercase">
                  {currentAdminIpVersion}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {currentAdminIp && (
                <button
                  type="button"
                  onClick={() => addIpEntry(currentAdminIp)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add My Current IP
                </button>
              )}
              {suggestedIpv6Cidr && (
                <button
                  type="button"
                  onClick={() => addIpEntry(suggestedIpv6Cidr)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add IPv6 /64 Wi-Fi Subnet
                </button>
              )}
            </div>
          </div>
          {suggestedIpv6Cidr && (
            <p className="mt-2 text-[11px] text-slate-500">
              Dual-stack tip: On IPv6 Wi-Fi routers, phones generate rotating privacy suffixes inside
              the router&apos;s <code className="font-mono">/64</code> subnet (
              <code className="font-mono">{suggestedIpv6Cidr}</code>). Whitelisting the{' '}
              <code className="font-mono">/64</code> covers every phone on that Wi-Fi.
            </p>
          )}
        </div>

        {/* Manual IP / CIDR Input */}
        <div className="mt-4 flex gap-2">
          <input
            type="text"
            placeholder="Add IPv4, IPv6, or CIDR (e.g. 197.210.10.5 or 2c0f:f5c0:100:2::/64)"
            value={newIpInput}
            onChange={(e) => setNewIpInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (newIpInput.trim()) addIpEntry(newIpInput);
              }
            }}
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900"
          />
          <button
            type="button"
            onClick={() => {
              if (newIpInput.trim()) addIpEntry(newIpInput);
            }}
            className="rounded-xl border border-slate-200 bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-200"
          >
            Add IP
          </button>
        </div>

        {/* Active Allowed IP List */}
        <div className="mt-4 flex flex-wrap gap-2">
          {allowedIps.length === 0 ? (
            <p className="text-xs text-slate-400">No allowed office IPs added yet.</p>
          ) : (
            allowedIps.map((entry) => {
              const info = classifyIpEntry(entry);
              return (
                <span
                  key={entry}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                >
                  <code className="font-mono font-semibold text-slate-900">{entry}</code>
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 uppercase">
                    {info.version}
                    {info.isCidr ? ' CIDR' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeIpEntry(entry)}
                    className="text-slate-400 hover:text-rose-600"
                    title="Remove IP"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </span>
              );
            })
          )}
        </div>
      </section>

      {/* 2. GPS Geofence Guard */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-violet-50 p-2.5 text-violet-700">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">GPS Geofence Verification</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Verifies the staff member&apos;s phone GPS coordinates are inside the office radius.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={gpsCheckEnabled}
              onChange={(e) => setGpsCheckEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-slate-900"
            />
            <span className="text-xs font-bold text-slate-800">
              {gpsCheckEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </label>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Office Latitude</label>
            <input
              type="number"
              step="any"
              placeholder="e.g. 6.524379"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Office Longitude</label>
            <input
              type="number"
              step="any"
              placeholder="e.g. 3.379206"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Allowed Radius (meters)
            </label>
            <input
              type="number"
              min={15}
              max={5000}
              value={geofenceRadiusMeters}
              onChange={(e) => setGeofenceRadiusMeters(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={capturingGps}
          onClick={handleCaptureCurrentGps}
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
        >
          <Crosshair className="h-3.5 w-3.5" />
          {capturingGps ? 'Reading GPS...' : 'Use My Current Office GPS Coordinates'}
        </button>
      </section>

      {/* 3. Anti-Buddy-Punching Device Lock & Office Schedule */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Anti-Buddy-Punching Device Binding
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Locks each staff account to their own phone browser on first check-in so one person
                cannot clock in multiple coworkers.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={deviceBindingEnabled}
              onChange={(e) => setDeviceBindingEnabled(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-slate-900"
            />
            <span className="text-xs font-bold text-slate-800">
              {deviceBindingEnabled ? 'Enabled' : 'Disabled'}
            </span>
          </label>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Hub Display Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Office Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Work Start Time</label>
            <input
              type="time"
              required
              value={workStartTime}
              onChange={(e) => setWorkStartTime(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Late Grace Period (mins)
            </label>
            <input
              type="number"
              min={0}
              max={240}
              value={gracePeriodMinutes}
              onChange={(e) => setGracePeriodMinutes(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-slate-900 px-6 py-3 text-xs font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? 'Saving Settings...' : 'Save Security & Office Settings'}
        </button>
      </div>
    </form>
  );
}

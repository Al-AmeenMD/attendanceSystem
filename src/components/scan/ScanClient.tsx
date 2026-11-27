'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  LogOut as CheckOutIcon,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { GoogleSignInButton, SignOutButton, SwitchAccountButton } from '@/components/auth/AuthButtons';
import { formatDuration, formatTimeInTimezone, getShiftState } from '@/lib/attendance/time';
import { buildChromeIntentUrl, type WebViewDetection } from '@/lib/attendance/webview';
import type { AttendanceLogRow, StaffRow } from '@/types/database';

interface PublicLocationSummary {
  name: string;
  timezone: string;
  work_start_time: string;
  grace_period_minutes: number;
  wifi_check_enabled: boolean;
  gps_check_enabled: boolean;
  geofence_radius_meters: number;
  device_binding_enabled: boolean;
}

interface ScanClientProps {
  qrToken: string | null;
  tokenValid: boolean;
  webView: WebViewDetection;
  authStatus: 'unauthenticated' | 'not_allowlisted' | 'deactivated' | 'authorized';
  signedInEmail: string | null;
  staff: StaffRow | null;
  location: PublicLocationSummary;
  initialTodayLog: AttendanceLogRow | null;
}

export function ScanClient({
  qrToken,
  tokenValid,
  webView,
  authStatus,
  signedInEmail,
  staff,
  location,
  initialTodayLog,
}: ScanClientProps) {
  const router = useRouter();
  const [todayLog, setTodayLog] = useState<AttendanceLogRow | null>(initialTodayLog);
  const [now, setNow] = useState<Date>(() => new Date());
  const [submitting, setSubmitting] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmCheckout, setConfirmCheckout] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [bypassWebViewWarning, setBypassWebViewWarning] = useState(false);
  const [currentUrl, setCurrentUrl] = useState<string>('');

  useEffect(() => {
    setCurrentUrl(window.location.href);
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const shift = useMemo(() => getShiftState(todayLog, now), [todayLog, now]);
  const nextScanPath = qrToken ? `/scan?t=${encodeURIComponent(qrToken)}` : '/scan';
  const chromeIntentUrl = currentUrl ? buildChromeIntentUrl(currentUrl) : null;

  const currentLocalTime = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: location.timezone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(now);
  }, [now, location.timezone]);

  const currentLocalDateLabel = useMemo(() => {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: location.timezone,
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    }).format(now);
  }, [now, location.timezone]);

  async function handleCopyLink() {
    if (!currentUrl) return;
    await navigator.clipboard.writeText(currentUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2500);
  }

  async function acquireGpsIfNeeded(): Promise<{
    latitude: number;
    longitude: number;
    accuracyMeters: number | null;
  } | null> {
    if (!location.gps_check_enabled) return null;

    if (!('geolocation' in navigator)) {
      throw new Error('Your browser does not support GPS geolocation.');
    }

    setStatusNote('Checking office GPS geofence...');
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy ?? null,
          });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            reject(
              new Error(
                'Location access was denied. Please allow Location Permission for this site in Chrome/Safari settings and retry.'
              )
            );
          } else {
            reject(
              new Error(
                'Unable to determine your GPS position. Ensure Location Services are turned on and retry.'
              )
            );
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0,
        }
      );
    });
  }

  async function handlePunch(forceEarlyCheckout = false) {
    if (!qrToken) return;
    setSubmitting(true);
    setErrorMessage(null);
    setStatusNote(null);

    try {
      const gps = await acquireGpsIfNeeded();
      setStatusNote('Recording attendance...');

      const res = await fetch('/api/attendance/punch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrToken,
          gps,
          forceEarlyCheckout,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to complete attendance scan.');
      }

      setTodayLog(data.log as AttendanceLogRow);
      setConfirmCheckout(false);
      setStatusNote(
        data.action === 'check_in'
          ? 'Checked in! Have a productive day.'
          : 'Checked out! See you tomorrow.'
      );
      router.refresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Something went wrong.');
      setStatusNote(null);
    } finally {
      setSubmitting(false);
    }
  }

  const showWebViewBlock = webView.isWebView && !bypassWebViewWarning;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-between px-4 py-6">
      {/* Top Header */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">{location.name}</p>
            <p className="text-xs text-slate-500">{currentLocalDateLabel}</p>
          </div>
        </div>
        {staff?.role === 'admin' && (
          <Link
            href="/admin"
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-100"
          >
            Admin Panel
          </Link>
        )}
      </header>

      {/* Main Card */}
      <section className="my-6 space-y-4">
        {/* 1. In-App Camera / Social WebView Guard */}
        {showWebViewBlock && (
          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
              <div>
                <h2 className="text-base font-bold text-amber-950">
                  Open in Chrome or Safari Required
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-amber-900">
                  You opened this QR scan inside{' '}
                  <strong>{webView.appName ?? 'an in-app scanner'}</strong>. Embedded browsers
                  block Google Sign-In and isolate your persistent Device Lock cookie.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {webView.os === 'android' && chromeIntentUrl && (
                <a
                  href={chromeIntentUrl}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white shadow-sm"
                >
                  <ExternalLink className="h-4 w-4" />
                  Open Directly in Chrome
                </a>
              )}

              <button
                type="button"
                onClick={handleCopyLink}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400 bg-white px-4 py-2.5 text-xs font-semibold text-amber-950 hover:bg-amber-100"
              >
                <Copy className="h-4 w-4" />
                {copiedUrl ? 'Link Copied! Paste in Safari or Chrome' : 'Copy Scan Link'}
              </button>

              <p className="text-center text-[11px] text-amber-800">
                Tip: Tap the <strong>⋮</strong> or <strong>⋯</strong> menu in the corner and choose{' '}
                <strong>&ldquo;Open in Browser / Safari / Chrome&rdquo;</strong>.
              </p>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setBypassWebViewWarning(true)}
                  className="text-[11px] font-medium text-amber-700 underline"
                >
                  I am already in my main browser — continue anyway
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. Invalid / Missing QR Token */}
        {!tokenValid ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <QrCode className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">
              {qrToken ? 'Invalid or Outdated QR Code' : 'Scan the Office QR Poster'}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {qrToken
                ? 'This QR code is no longer active (an admin may have printed a new sheet). Please scan the current printed QR poster at the office.'
                : 'Point your phone camera at the printed QR code poster at the hub entrance to check in or check out.'}
            </p>
          </div>
        ) : authStatus === 'unauthenticated' ? (
          /* 3. Sign In Card */
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5 text-center">
              <p className="font-mono text-2xl font-bold tracking-tight text-slate-900">
                {currentLocalTime}
              </p>
              <h1 className="mt-2 text-lg font-bold text-slate-900">Staff Attendance Check-In</h1>
              <p className="mt-1 text-xs text-slate-500">
                Sign in once with your registered Google account. You&apos;ll stay signed in for
                one-tap morning scans.
              </p>
            </div>

            <GoogleSignInButton nextPath={nextScanPath} disabled={showWebViewBlock} />
          </div>
        ) : authStatus !== 'authorized' || !staff ? (
          /* 4. Not Allowlisted / Deactivated */
          <div className="rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
            <h1 className="text-lg font-bold text-slate-900">
              {authStatus === 'deactivated' ? 'Account Inactive' : 'Email Not on Allowlist'}
            </h1>
            {signedInEmail && (
              <p className="mt-2 inline-block rounded-full bg-slate-100 px-3 py-1 font-mono text-xs text-slate-700">
                {signedInEmail}
              </p>
            )}
            <p className="mt-3 text-xs leading-relaxed text-slate-600">
              Ask your Hub Admin to add your Gmail to the Staff Allowlist, or switch to your
              registered Google account.
            </p>
            <div className="mt-5">
              <SwitchAccountButton nextPath={nextScanPath} />
            </div>
          </div>
        ) : (
          /* 5. Authorized Staff Punch Card */
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-medium text-slate-500">{staff.department}</p>
                <h1 className="text-lg font-bold text-slate-900">{staff.full_name}</h1>
              </div>
              <div className="text-right">
                <p className="font-mono text-lg font-bold text-slate-900">{currentLocalTime}</p>
                <p className="text-[11px] text-slate-400">{location.timezone}</p>
              </div>
            </div>

            {/* Active Verification Pills */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {location.wifi_check_enabled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700">
                  <Wifi className="h-3 w-3" /> Office Wi-Fi Required
                </span>
              )}
              {location.gps_check_enabled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-medium text-violet-700">
                  <MapPin className="h-3 w-3" /> GPS Geofence ({location.geofence_radius_meters}m)
                </span>
              )}
              {location.device_binding_enabled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                  <Smartphone className="h-3 w-3" /> Device Lock Active
                </span>
              )}
              {!location.wifi_check_enabled && !location.gps_check_enabled && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                  <ShieldCheck className="h-3 w-3" /> QR Verified Mode
                </span>
              )}
            </div>

            {/* Error Banner */}
            {errorMessage && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium leading-relaxed text-rose-800">
                {errorMessage}
              </div>
            )}

            {/* Status / Success Banner */}
            {statusNote && !errorMessage && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center text-xs font-semibold text-emerald-800">
                {statusNote}
              </div>
            )}

            {/* Shift Action Area */}
            <div className="mt-6">
              {shift.state === 'READY_TO_CHECK_IN' && (
                <button
                  type="button"
                  disabled={submitting || showWebViewBlock}
                  onClick={() => handlePunch(false)}
                  className="flex w-full flex-col items-center justify-center rounded-2xl bg-emerald-600 px-6 py-5 text-white shadow-md transition hover:bg-emerald-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 className="mb-1.5 h-7 w-7" />
                  <span className="text-base font-bold">
                    {submitting ? 'Checking In...' : 'Tap to Check In'}
                  </span>
                  <span className="mt-0.5 text-xs text-emerald-100">
                    Resumption: {location.work_start_time.slice(0, 5)} (+
                    {location.grace_period_minutes}m grace)
                  </span>
                </button>
              )}

              {shift.state === 'CHECKED_IN_COOLDOWN' && todayLog && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-center">
                    <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600" />
                    <p className="mt-1.5 text-sm font-bold text-emerald-950">
                      Checked In at {formatTimeInTimezone(todayLog.check_in_at, location.timezone)}
                    </p>
                    <span
                      className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        todayLog.arrival_status === 'on_time'
                          ? 'bg-emerald-200/70 text-emerald-900'
                          : 'bg-amber-200/80 text-amber-900'
                      }`}
                    >
                      {todayLog.arrival_status === 'on_time' ? 'On Time' : 'Late Arrival'}
                    </span>
                    <p className="mt-2 text-xs text-slate-600">
                      Check-out unlocks in{' '}
                      <span className="font-mono font-semibold">
                        {Math.floor(shift.cooldownRemainingSeconds / 60)}m{' '}
                        {shift.cooldownRemainingSeconds % 60}s
                      </span>{' '}
                      to prevent accidental double-scans.
                    </p>
                  </div>

                  {!confirmCheckout ? (
                    <button
                      type="button"
                      onClick={() => setConfirmCheckout(true)}
                      className="w-full text-center text-xs font-medium text-slate-500 underline hover:text-slate-800"
                    >
                      Leaving right now? Check out early
                    </button>
                  ) : (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-center">
                      <p className="text-xs font-medium text-amber-900">
                        Only 1 shift is recorded per day. End today&apos;s shift now?
                      </p>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmCheckout(false)}
                          className="flex-1 rounded-lg border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handlePunch(true)}
                          className="flex-1 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white"
                        >
                          {submitting ? 'Saving...' : 'Confirm Check Out'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {shift.state === 'READY_TO_CHECK_OUT' && todayLog && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-xs">
                    <div>
                      <span className="text-slate-500">Checked in:</span>{' '}
                      <strong className="text-slate-900">
                        {formatTimeInTimezone(todayLog.check_in_at, location.timezone)}
                      </strong>
                    </div>
                    <div className="flex items-center gap-1 font-medium text-emerald-700">
                      <Clock className="h-3.5 w-3.5" />
                      Active Shift
                    </div>
                  </div>

                  {!confirmCheckout ? (
                    <button
                      type="button"
                      disabled={submitting || showWebViewBlock}
                      onClick={() => setConfirmCheckout(true)}
                      className="flex w-full flex-col items-center justify-center rounded-2xl bg-slate-900 px-6 py-5 text-white shadow-md transition hover:bg-slate-800 disabled:opacity-50"
                    >
                      <CheckOutIcon className="mb-1.5 h-6 w-6" />
                      <span className="text-base font-bold">Check Out for Today</span>
                      <span className="mt-0.5 text-xs text-slate-300">
                        Tap when leaving the office
                      </span>
                    </button>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center">
                      <p className="text-sm font-semibold text-slate-900">
                        Confirm Check-Out for Today?
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        One shift is allowed per day. Once checked out, today&apos;s shift is
                        complete.
                      </p>
                      <div className="mt-4 flex gap-2.5">
                        <button
                          type="button"
                          onClick={() => setConfirmCheckout(false)}
                          className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-700"
                        >
                          Stay Checked In
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handlePunch(false)}
                          className="flex-1 rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white"
                        >
                          {submitting ? 'Checking Out...' : 'Yes, Check Out'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {shift.state === 'SHIFT_COMPLETED' && todayLog && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center">
                  <CheckCircle2 className="mx-auto h-8 w-8 text-indigo-600" />
                  <h2 className="mt-2 text-base font-bold text-slate-900">
                    Today&apos;s Shift Completed
                  </h2>
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white p-3 text-xs shadow-2xs">
                    <div>
                      <p className="text-slate-400">In</p>
                      <p className="mt-0.5 font-semibold text-slate-900">
                        {formatTimeInTimezone(todayLog.check_in_at, location.timezone)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Out</p>
                      <p className="mt-0.5 font-semibold text-slate-900">
                        {formatTimeInTimezone(todayLog.check_out_at, location.timezone)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Duration</p>
                      <p className="mt-0.5 font-semibold text-indigo-700">
                        {formatDuration(todayLog.check_in_at, todayLog.check_out_at)}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="flex items-center justify-between border-t border-slate-200/80 pt-4 text-xs text-slate-500">
        <span>{signedInEmail ?? 'Not signed in'}</span>
        {signedInEmail && <SignOutButton />}
      </footer>
    </main>
  );
}

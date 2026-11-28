'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowUpRight, Check, Copy, ExternalLink } from 'lucide-react';
import { GoogleSignInButton, SignOutButton, SwitchAccountButton } from '@/components/auth/AuthButtons';
import {
  format24hTo12h,
  formatDuration,
  formatTimeInTimezone,
  getShiftState,
  resolveDaySchedule,
} from '@/lib/attendance/time';
import { buildChromeIntentUrl, type WebViewDetection } from '@/lib/attendance/webview';
import type { AttendanceLogRow, StaffRow, WeeklySchedule } from '@/types/database';

interface PublicLocationSummary {
  name: string;
  timezone: string;
  work_start_time: string;
  weekly_schedule?: WeeklySchedule | null;
  allow_off_day_checkins: boolean;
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
  const todaySchedule = useMemo(
    () =>
      resolveDaySchedule(
        now,
        location.timezone,
        location.weekly_schedule,
        location.work_start_time
      ),
    [now, location.timezone, location.weekly_schedule, location.work_start_time]
  );
  const isClosedForCheckIn =
    !todaySchedule.enabled && !location.allow_off_day_checkins && !todayLog;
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
      weekday: 'short',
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

    setStatusNote('Verifying office GPS geofence...');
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
                'Location permission was denied. Allow Location access for this site in Chrome/Safari settings and retry.'
              )
            );
          } else {
            reject(
              new Error(
                'Unable to determine your GPS position. Ensure Location Services are enabled and retry.'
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
      setStatusNote('Recording entry...');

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
          ? 'Arrival logged. Have a productive day.'
          : 'Departure logged. Shift complete.'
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

  const activeGuards = [
    location.wifi_check_enabled ? 'Office Wi-Fi' : null,
    location.gps_check_enabled ? `GPS ${location.geofence_radius_meters}m` : null,
    location.device_binding_enabled ? 'Device Lock' : null,
  ].filter(Boolean);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-between px-4 py-6">
      {/* Top Identity Bar */}
      <header className="flex items-center justify-between">
        <span className="text-sm font-semibold tracking-tight text-[#141413]">
          {location.name}
        </span>
        {staff?.role === 'admin' && (
          <Link
            href="/admin"
            className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#5C5A54] hover:text-[#141413]"
          >
            Admin
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </header>

      <section className="my-6 space-y-4">
        {/* In-App WebView Guard */}
        {showWebViewBlock && (
          <div className="border-l-2 border-[#B45309] bg-[#FEF8EC] p-4 ring-1 ring-[#E7CFA3]">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
              <div>
                <h2 className="text-sm font-semibold text-[#784306]">
                  Open in Chrome or Safari
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#784306]/90">
                  Detected <strong>{webView.appName ?? 'in-app browser'}</strong>. Embedded
                  scanners block Google Sign-In and isolate your persistent Device Lock cookie.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {webView.os === 'android' && chromeIntentUrl && (
                <a
                  href={chromeIntentUrl}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#141413] px-4 py-2.5 text-xs font-semibold text-[#FAF9F6]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open in Chrome
                </a>
              )}
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D8BE8C] bg-white px-4 py-2 text-xs font-medium text-[#784306]"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedUrl ? 'Copied — paste in Safari or Chrome' : 'Copy scan link'}
              </button>
              <button
                type="button"
                onClick={() => setBypassWebViewWarning(true)}
                className="block w-full pt-1 text-center text-[11px] text-[#784306]/80 underline underline-offset-2"
              >
                Continue anyway
              </button>
            </div>
          </div>
        )}

        {/* Timeclock Card */}
        <div className="overflow-hidden border border-[#DFDCD4] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          {/* Dark Carbon Live Clock Header */}
          <div className="bg-[#141413] px-5 py-5 text-[#FAF9F6]">
            <p className="font-mono text-[11px] text-[#A3A096]">{currentLocalDateLabel}</p>
            <p className="mt-1.5 font-mono text-3xl font-medium tracking-tight tabular-nums">
              {currentLocalTime}
            </p>
          </div>

          <div className="p-5">
            {!tokenValid ? (
              <div className="py-3">
                <p className="font-mono text-[11px] font-semibold tracking-wider text-[#B91C1C] uppercase">
                  {qrToken ? 'Expired Poster' : 'No QR Token'}
                </p>
                <h1 className="mt-1.5 text-base font-semibold text-[#141413]">
                  {qrToken ? 'This QR code is no longer active' : 'Scan the entrance QR poster'}
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-[#5C5A54]">
                  {qrToken
                    ? 'An administrator has regenerated the office poster. Please scan the current printed sheet at the entrance.'
                    : 'Point your phone camera at the printed QR poster at the office entrance to check in or out.'}
                </p>
              </div>
            ) : authStatus === 'unauthenticated' ? (
              <div className="space-y-4">
                <div>
                  <h1 className="text-base font-semibold text-[#141413]">Staff Sign-In</h1>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C5A54]">
                    Sign in once with your allowlisted Google account. Your session stays active
                    for one-tap daily scans.
                  </p>
                </div>
                <GoogleSignInButton nextPath={nextScanPath} disabled={showWebViewBlock} />
              </div>
            ) : authStatus !== 'authorized' || !staff ? (
              <div className="space-y-4">
                <div>
                  <p className="font-mono text-[11px] font-semibold tracking-wider text-[#B91C1C] uppercase">
                    {authStatus === 'deactivated' ? 'Account Inactive' : 'Not Allowlisted'}
                  </p>
                  <p className="mt-1.5 font-mono text-xs text-[#141413]">{signedInEmail}</p>
                  <p className="mt-2 text-xs leading-relaxed text-[#5C5A54]">
                    This Gmail is not registered on the hub allowlist. Switch to your registered
                    Google account or ask an Admin to add you.
                  </p>
                </div>
                <SwitchAccountButton nextPath={nextScanPath} />
              </div>
            ) : (
              <div className="space-y-5">
                {/* Staff Identity */}
                <div className="flex items-start justify-between border-b border-[#EFECE6] pb-4">
                  <div>
                    <h1 className="text-base font-semibold text-[#141413]">{staff.full_name}</h1>
                    <p className="mt-0.5 text-xs text-[#5C5A54]">{staff.department}</p>
                  </div>
                  <span className="font-mono text-[11px] text-[#8C8980]">
                    {todaySchedule.enabled
                      ? `${format24hTo12h(todaySchedule.start_time)} – ${format24hTo12h(
                          todaySchedule.end_time
                        )}`
                      : 'Off day'}
                  </span>
                </div>

                {/* Error Message */}
                {errorMessage && (
                  <div className="border-l-2 border-[#B91C1C] bg-[#FDF2F2] px-3.5 py-3 text-xs leading-relaxed text-[#991B1B]">
                    {errorMessage}
                  </div>
                )}

                {/* Success / Progress Message */}
                {statusNote && !errorMessage && (
                  <div className="border-l-2 border-[#15803D] bg-[#F2FBF5] px-3.5 py-2.5 text-xs font-medium text-[#166534]">
                    {statusNote}
                  </div>
                )}

                {/* Shift Action States */}
                {isClosedForCheckIn ? (
                  <div className="border border-[#E6E3DC] bg-[#FAF9F6] p-4">
                    <p className="font-mono text-[11px] font-semibold tracking-wider text-[#8C8980] uppercase">
                      Closed on {todaySchedule.dayLabel}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#5C5A54]">
                      Attendance check-ins are turned off for {todaySchedule.dayLabel}s. If there is
                      a weekend session today, an Admin can enable off-day check-ins in Security
                      &amp; Schedule.
                    </p>
                  </div>
                ) : (
                  shift.state === 'READY_TO_CHECK_IN' && (
                    <button
                      type="button"
                      disabled={submitting || showWebViewBlock}
                      onClick={() => handlePunch(false)}
                      className="flex w-full items-center justify-between rounded-lg bg-[#15803D] px-5 py-4 text-left text-white transition hover:bg-[#166534] active:translate-y-[0.5px] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <div>
                        <p className="text-sm font-semibold">
                          {submitting ? 'Verifying & Recording...' : 'Check In'}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-white/80">
                          {todaySchedule.enabled
                            ? `${todaySchedule.dayLabel}: ${format24hTo12h(
                                todaySchedule.start_time
                              )} (+${location.grace_period_minutes}m grace)`
                            : 'Off-day attendance enabled'}
                        </p>
                      </div>
                      <Check className="h-5 w-5" />
                    </button>
                  )
                )}

                {shift.state === 'CHECKED_IN_COOLDOWN' && todayLog && (
                  <div className="space-y-4">
                    <div className="border border-[#CFE8D6] bg-[#F4FBF6] p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#166534]">Checked In</span>
                        <span className="font-mono text-xs font-semibold text-[#141413] tabular-nums">
                          {formatTimeInTimezone(todayLog.check_in_at, location.timezone)}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-[#5C5A54] tabular-nums">
                        Check-out unlocks in{' '}
                        <strong className="font-mono text-[#141413]">
                          {Math.floor(shift.cooldownRemainingSeconds / 60)}m{' '}
                          {String(shift.cooldownRemainingSeconds % 60).padStart(2, '0')}s
                        </strong>{' '}
                        to prevent accidental double-scans.
                      </p>
                    </div>

                    {!confirmCheckout ? (
                      <button
                        type="button"
                        onClick={() => setConfirmCheckout(true)}
                        className="w-full text-center text-xs text-[#5C5A54] underline underline-offset-2 hover:text-[#141413]"
                      >
                        Leaving immediately? Check out early
                      </button>
                    ) : (
                      <div className="border border-[#E6E3DC] bg-[#FAF9F6] p-4">
                        <p className="text-xs font-medium text-[#141413]">
                          End today&apos;s shift now? Only one shift is recorded per day.
                        </p>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmCheckout(false)}
                            className="flex-1 rounded-md border border-[#D8D5CD] bg-white py-2 text-xs font-medium text-[#5C5A54]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handlePunch(true)}
                            className="flex-1 rounded-md bg-[#141413] py-2 text-xs font-medium text-[#FAF9F6]"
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
                    <div className="flex items-center justify-between border-y border-[#EFECE6] py-3 text-xs">
                      <span className="text-[#5C5A54]">Checked in at</span>
                      <span className="font-mono font-semibold text-[#141413] tabular-nums">
                        {formatTimeInTimezone(todayLog.check_in_at, location.timezone)}
                      </span>
                    </div>

                    {!confirmCheckout ? (
                      <button
                        type="button"
                        disabled={submitting || showWebViewBlock}
                        onClick={() => setConfirmCheckout(true)}
                        className="flex w-full items-center justify-between rounded-lg bg-[#141413] px-5 py-4 text-left text-[#FAF9F6] transition hover:bg-[#2A2927] disabled:opacity-50"
                      >
                        <div>
                          <p className="text-sm font-semibold">Check Out</p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#A3A096]">
                            End today&apos;s shift
                          </p>
                        </div>
                        <ArrowUpRight className="h-5 w-5" />
                      </button>
                    ) : (
                      <div className="border border-[#E6E3DC] bg-[#FAF9F6] p-4">
                        <p className="text-xs font-semibold text-[#141413]">
                          Confirm Check-Out for Today?
                        </p>
                        <p className="mt-1 text-xs text-[#5C5A54]">
                          One shift is allowed per day. This closes your attendance record for today.
                        </p>
                        <div className="mt-3.5 flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmCheckout(false)}
                            className="flex-1 rounded-md border border-[#D8D5CD] bg-white py-2 text-xs font-medium text-[#5C5A54]"
                          >
                            Stay Checked In
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handlePunch(false)}
                            className="flex-1 rounded-md bg-[#141413] py-2 text-xs font-medium text-[#FAF9F6]"
                          >
                            {submitting ? 'Saving...' : 'Yes, Check Out'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {shift.state === 'SHIFT_COMPLETED' && todayLog && (
                  <div className="space-y-3 border border-[#E6E3DC] bg-[#FAF9F6] p-4">
                    <p className="font-mono text-[11px] font-semibold tracking-wider text-[#15803D] uppercase">
                      Shift Complete
                    </p>
                    <div className="grid grid-cols-3 divide-x divide-[#E6E3DC] border-t border-[#E6E3DC] pt-3 tabular-nums">
                      <div className="pr-2">
                        <p className="font-mono text-[10px] text-[#8C8980] uppercase">In</p>
                        <p className="mt-0.5 text-xs font-semibold text-[#141413]">
                          {formatTimeInTimezone(todayLog.check_in_at, location.timezone)}
                        </p>
                      </div>
                      <div className="px-2">
                        <p className="font-mono text-[10px] text-[#8C8980] uppercase">Out</p>
                        <p className="mt-0.5 text-xs font-semibold text-[#141413]">
                          {formatTimeInTimezone(todayLog.check_out_at, location.timezone)}
                        </p>
                      </div>
                      <div className="pl-2">
                        <p className="font-mono text-[10px] text-[#8C8980] uppercase">Total</p>
                        <p className="mt-0.5 font-mono text-xs font-semibold text-[#141413]">
                          {formatDuration(todayLog.check_in_at, todayLog.check_out_at)}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Subtle Verification Footnote */}
                <p className="pt-1 font-mono text-[10px] text-[#8C8980]">
                  Guards:{' '}
                  {activeGuards.length > 0 ? activeGuards.join(' · ') : 'QR Token + Allowlist'}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="flex items-center justify-between border-t border-[#E6E3DC] pt-4 text-xs text-[#8C8980]">
        <span className="truncate font-mono text-[11px]">{signedInEmail ?? 'Not signed in'}</span>
        {signedInEmail && <SignOutButton />}
      </footer>
    </main>
  );
}

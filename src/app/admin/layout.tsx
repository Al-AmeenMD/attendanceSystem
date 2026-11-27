import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  AlertTriangle,
  ClipboardList,
  History,
  QrCode,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { GoogleSignInButton, SignOutButton } from '@/components/auth/AuthButtons';
import { SetupChecklist } from '@/components/SetupChecklist';
import { getAuthContext } from '@/lib/auth/session';
import {
  detectIpVersion,
  extractClientIp,
  isAdminIpDrifted,
} from '@/lib/attendance/verification';
import { getOrSeedPrimaryLocation } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const authCtx = await getAuthContext();

  if (authCtx.status === 'unconfigured') {
    return <SetupChecklist />;
  }

  if (authCtx.status === 'unauthenticated') {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
            <QrCode className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Admin Sign-In Required</h1>
          <p className="mt-2 text-xs text-slate-600">
            Sign in with an allowlisted Administrator Google account to manage attendance, staff,
            and QR security settings.
          </p>
          <div className="mt-6">
            <GoogleSignInButton nextPath="/admin" label="Sign in as Admin" />
          </div>
        </div>
      </main>
    );
  }

  if (authCtx.status === 'not_allowlisted' || authCtx.status === 'deactivated') {
    redirect(`/unauthorized?reason=${authCtx.status}&next=/admin`);
  }

  if (authCtx.staff?.role !== 'admin') {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">Admin Access Only</h1>
          <p className="mt-2 text-xs text-slate-600">
            Your account ({authCtx.staff?.email}) is registered as Staff. Contact a Hub
            Administrator if you need Admin privileges.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white"
          >
            Back to Staff Portal
          </Link>
        </div>
      </main>
    );
  }

  const location = await getOrSeedPrimaryLocation();
  const reqHeaders = await headers();
  const currentIp = extractClientIp(reqHeaders);
  const currentIpVersion = detectIpVersion(currentIp);
  const ipDrifted = isAdminIpDrifted(currentIp, location);

  const navItems = [
    { href: '/admin', label: 'Attendance', icon: ClipboardList },
    { href: '/admin/staff', label: 'Staff Allowlist', icon: Users },
    { href: '/admin/qr', label: 'Print QR Poster', icon: QrCode },
    { href: '/admin/settings', label: 'Security & Settings', icon: Settings },
    { href: '/admin/audit', label: 'Audit Log', icon: History },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Bar */}
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/admin"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white"
            >
              <QrCode className="h-5 w-5" />
            </Link>
            <div>
              <p className="text-sm font-bold text-slate-900">{location.name}</p>
              <p className="text-xs text-slate-500">Admin Console · {location.timezone}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-500 sm:inline">{authCtx.staff.email}</span>
            <SignOutButton />
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-xs font-semibold whitespace-nowrap text-slate-600 transition hover:border-slate-300 hover:text-slate-900"
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* ISP Dynamic IP Rotation / CGNAT Drift Warning Banner */}
      {ipDrifted && (
        <div className="no-print border-b border-amber-200 bg-amber-50">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-amber-950 sm:px-6">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                <strong>Office Wi-Fi IP Mismatch:</strong> Office Wi-Fi check is ON, but your
                current IP{' '}
                <code className="rounded bg-amber-200/60 px-1.5 py-0.5 font-mono">
                  {currentIp ?? 'unknown'} ({currentIpVersion.toUpperCase()})
                </code>{' '}
                is not in <code className="font-mono">allowed_ips</code>. If you are in the office
                and your ISP rotated your IPv4/IPv6 address, update it so staff can check in.
              </p>
            </div>
            <Link
              href="/admin/settings"
              className="rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Update Allowed IPs
            </Link>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

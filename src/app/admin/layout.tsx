import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AlertTriangle, ArrowUpRight } from 'lucide-react';
import { AdminMobileNav, AdminSidebarNav } from '@/components/admin/AdminNav';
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
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-12">
        <div className="border-t-2 border-[#141413] bg-white p-7 ring-1 ring-[#E6E3DC]">
          <p className="font-mono text-[11px] font-medium tracking-wider text-[#8C8980] uppercase">
            Admin Console
          </p>
          <h1 className="mt-2 text-lg font-semibold tracking-tight text-[#141413]">
            Sign in to continue
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5C5A54]">
            Restricted to allowlisted administrators.
          </p>
          <div className="mt-6">
            <GoogleSignInButton nextPath="/admin" label="Sign in with Google" />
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
      <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-12">
        <div className="border-t-2 border-[#B45309] bg-white p-7 ring-1 ring-[#E6E3DC]">
          <p className="font-mono text-[11px] font-medium tracking-wider text-[#B45309] uppercase">
            403 · Staff Role
          </p>
          <h1 className="mt-2 text-lg font-semibold tracking-tight text-[#141413]">
            Admin access required
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[#5C5A54]">
            Signed in as <span className="font-mono text-[#141413]">{authCtx.staff?.email}</span>.
            Ask a hub administrator if you need console permissions.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center rounded-lg bg-[#141413] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#2A2927]"
          >
            Return to Staff Portal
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

  return (
    <div className="min-h-screen bg-[#FAF9F6] lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden w-60 shrink-0 flex-col justify-between border-r border-[#E6E3DC] bg-[#F5F3EE]/70 px-4 py-5 lg:flex">
        <div>
          <Link href="/admin" className="block px-2 pb-5">
            <div className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#141413]" />
              <span className="text-sm font-semibold tracking-tight text-[#141413]">
                {location.name}
              </span>
            </div>
            <p className="mt-1 pl-4.5 font-mono text-[11px] text-[#8C8980]">
              {location.timezone}
            </p>
          </Link>

          <AdminSidebarNav />
        </div>

        <div className="space-y-3 border-t border-[#E6E3DC] pt-4">
          <div className="px-1">
            <p className="truncate text-xs font-medium text-[#141413]">
              {authCtx.staff.full_name}
            </p>
            <p className="truncate font-mono text-[11px] text-[#8C8980]">
              {authCtx.staff.email}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-[#E2DFD7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5C5A54] transition hover:text-[#141413]"
            >
              Portal
              <ArrowUpRight className="h-3 w-3" />
            </Link>
            <SignOutButton />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="no-print border-b border-[#E6E3DC] bg-white lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Link href="/admin" className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[#141413]" />
              <span className="text-sm font-semibold tracking-tight text-[#141413]">
                {location.name}
              </span>
            </Link>
            <SignOutButton />
          </div>
          <AdminMobileNav />
        </header>

        {/* ISP IP Drift Warning Strip */}
        {ipDrifted && (
          <div className="no-print border-b border-[#E7CFA3] bg-[#FEF8EC]">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs text-[#784306] sm:px-8">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />
                <span>
                  <strong>Office IP mismatch:</strong> Your current network{' '}
                  <code className="rounded bg-[#F6E5C0] px-1.5 py-0.5 font-mono text-[11px]">
                    {currentIp ?? 'unknown'} · {currentIpVersion.toUpperCase()}
                  </code>{' '}
                  is not in <code className="font-mono">allowed_ips</code>. Did your ISP rotate IPs?
                </span>
              </div>
              <Link
                href="/admin/settings"
                className="font-semibold underline underline-offset-2 hover:text-[#141413]"
              >
                Update in Security →
              </Link>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-7 sm:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

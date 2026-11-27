import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { SignOutButton, SwitchAccountButton } from '@/components/auth/AuthButtons';
import { SetupChecklist } from '@/components/SetupChecklist';
import { getAuthContext } from '@/lib/auth/session';

export default async function UnauthorizedPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string; next?: string }>;
}) {
  const params = await searchParams;
  const authCtx = await getAuthContext();

  if (authCtx.status === 'unconfigured') {
    return <SetupChecklist />;
  }

  const nextPath =
    params.next && params.next.startsWith('/') && !params.next.startsWith('//')
      ? params.next
      : '/scan';

  const isDeactivated =
    params.reason === 'deactivated' || authCtx.status === 'deactivated';

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
          <ShieldAlert className="h-6 w-6" />
        </div>

        <h1 className="text-xl font-bold text-slate-900">
          {isDeactivated ? 'Account Deactivated' : 'Gmail Not on Hub Allowlist'}
        </h1>

        {authCtx.authUser?.email && (
          <p className="mt-2 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-mono text-slate-700">
            {authCtx.authUser.email}
          </p>
        )}

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          {isDeactivated
            ? 'Your staff profile is currently inactive. Please contact your Hub Administrator if this is a mistake.'
            : 'Only pre-registered staff Google accounts can check in. If you signed in with a secondary personal Gmail by accident, switch to your work-registered Gmail below.'}
        </p>

        <div className="mt-6 space-y-3">
          <SwitchAccountButton nextPath={nextPath} />
          <div className="flex items-center justify-center gap-3 pt-2">
            <SignOutButton />
            <Link
              href="/"
              className="text-xs font-medium text-slate-500 underline hover:text-slate-800"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

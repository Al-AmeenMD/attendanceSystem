import Link from 'next/link';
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
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-4 py-12">
      <div className="border-t-2 border-[#B91C1C] bg-white p-7 ring-1 ring-[#E6E3DC]">
        <p className="font-mono text-[11px] font-medium tracking-wider text-[#B91C1C] uppercase">
          {isDeactivated ? 'Account Inactive' : 'Access Restricted'}
        </p>

        <h1 className="mt-2 text-lg font-semibold tracking-tight text-[#141413]">
          {isDeactivated ? 'Your staff profile is deactivated' : 'Email not on hub allowlist'}
        </h1>

        {authCtx.authUser?.email && (
          <p className="mt-3 inline-block rounded bg-[#F5F3EE] px-2.5 py-1 font-mono text-xs text-[#141413]">
            {authCtx.authUser.email}
          </p>
        )}

        <p className="mt-3 text-xs leading-relaxed text-[#5C5A54]">
          {isDeactivated
            ? 'Contact your Hub Administrator if your access should be restored.'
            : 'Only pre-registered staff Google accounts can check in. If you tapped a secondary personal Gmail by mistake, switch accounts below.'}
        </p>

        <div className="mt-6 space-y-3">
          <SwitchAccountButton nextPath={nextPath} />
          <div className="flex items-center justify-between pt-2">
            <SignOutButton />
            <Link
              href="/"
              className="text-xs font-medium text-[#5C5A54] underline underline-offset-2 hover:text-[#141413]"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}

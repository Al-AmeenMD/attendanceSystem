export function SetupChecklist() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-12">
      <div className="border-t-2 border-[#141413] bg-white p-7 ring-1 ring-[#E6E3DC]">
        <p className="font-mono text-[11px] font-medium tracking-wider text-[#8C8980] uppercase">
          Initial Setup Required
        </p>
        <h1 className="mt-2 text-xl font-semibold tracking-tight text-[#141413]">
          Connect Supabase to begin
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#5C5A54]">
          Configure these three items and reload the page.
        </p>

        <ol className="mt-6 divide-y divide-[#ECE9E2] border-y border-[#ECE9E2] text-xs">
          <li className="py-3.5">
            <p className="font-semibold text-[#141413]">1. Apply SQL Schema &amp; RLS</p>
            <p className="mt-1 text-[#5C5A54]">
              Run{' '}
              <code className="rounded bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-[11px] text-[#141413]">
                supabase/migrations/0001_initial_schema.sql
              </code>{' '}
              in your Supabase SQL Editor.
            </p>
          </li>
          <li className="py-3.5">
            <p className="font-semibold text-[#141413]">2. Enable Google OAuth</p>
            <p className="mt-1 text-[#5C5A54]">
              Turn on Google in Supabase Auth Providers and allow{' '}
              <code className="rounded bg-[#F2EFE9] px-1.5 py-0.5 font-mono text-[11px] text-[#141413]">
                http://localhost:3000/auth/callback
              </code>
              .
            </p>
          </li>
          <li className="py-3.5">
            <p className="font-semibold text-[#141413]">3. Fill in .env.local</p>
            <p className="mt-1 text-[#5C5A54]">
              Copy <code className="font-mono">.env.example</code> to{' '}
              <code className="font-mono">.env.local</code> with your Supabase URL, keys, and{' '}
              <code className="font-mono">BOOTSTRAP_ADMIN_EMAIL</code>.
            </p>
          </li>
        </ol>
      </div>
    </main>
  );
}

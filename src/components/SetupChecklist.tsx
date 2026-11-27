import { AlertCircle, CheckCircle2, Database, KeyRound, ShieldCheck } from 'lucide-react';

export function SetupChecklist() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Connect Supabase to Start</h1>
            <p className="text-sm text-slate-600">
              Complete these 3 quick steps to activate your Tech Hub QR Attendance System.
            </p>
          </div>
        </div>

        <ol className="space-y-5 text-sm text-slate-700">
          <li className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div>
              <p className="font-semibold text-slate-900">
                1. Run the SQL Schema &amp; RLS Migration
              </p>
              <p className="mt-1 text-slate-600">
                Open your Supabase SQL Editor and run{' '}
                <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs font-mono text-slate-800">
                  supabase/migrations/0001_initial_schema.sql
                </code>
                .
              </p>
            </div>
          </li>

          <li className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div>
              <p className="font-semibold text-slate-900">2. Enable Google Sign-In Provider</p>
              <p className="mt-1 text-slate-600">
                In <strong>Supabase → Authentication → Providers → Google</strong>, enable Google
                OAuth and add{' '}
                <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs font-mono text-slate-800">
                  http://localhost:3000/auth/callback
                </code>{' '}
                to Redirect URLs.
              </p>
            </div>
          </li>

          <li className="flex gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div>
              <p className="font-semibold text-slate-900">
                3. Copy <code className="font-mono">.env.example</code> to{' '}
                <code className="font-mono">.env.local</code>
              </p>
              <p className="mt-1 text-slate-600">
                Set <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_URL</code>,{' '}
                <code className="font-mono text-xs">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>,{' '}
                <code className="font-mono text-xs">SUPABASE_SERVICE_ROLE_KEY</code>, and{' '}
                <code className="font-mono text-xs">BOOTSTRAP_ADMIN_EMAIL</code> (your personal
                Gmail).
              </p>
            </div>
          </li>
        </ol>

        <div className="mt-6 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          Once saved, refresh this page and sign in with your Bootstrap Admin Gmail.
        </div>
      </div>
    </main>
  );
}

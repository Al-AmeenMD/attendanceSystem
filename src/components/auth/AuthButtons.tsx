'use client';

import { useState } from 'react';
import { LogIn, LogOut, RefreshCw } from 'lucide-react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

export function GoogleSignInButton({
  nextPath = '/scan',
  label = 'Continue with Google',
  forceAccountSelect = false,
  disabled = false,
}: {
  nextPath?: string;
  label?: string;
  forceAccountSelect?: boolean;
  disabled?: boolean;
}) {
  const [loading, setLoading] = useState(false);

  async function handleSignIn() {
    setLoading(true);
    const supabase = createBrowserSupabaseClient();
    const callbackUrl = new URL('/auth/callback', window.location.origin);
    callbackUrl.searchParams.set('next', nextPath);

    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callbackUrl.toString(),
        queryParams: forceAccountSelect ? { prompt: 'select_account' } : undefined,
      },
    });
  }

  return (
    <button
      type="button"
      onClick={handleSignIn}
      disabled={loading || disabled}
      className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
    >
      <LogIn className="h-4 w-4" />
      {loading ? 'Redirecting to Google...' : label}
    </button>
  );
}

export function SwitchAccountButton({ nextPath = '/scan' }: { nextPath?: string }) {
  const [loading, setLoading] = useState(false);

  async function handleSwitch() {
    setLoading(true);
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    const callbackUrl = new URL('/auth/callback', window.location.origin);
    callbackUrl.searchParams.set('next', nextPath);

    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callbackUrl.toString(),
        queryParams: { prompt: 'select_account' },
      },
    });
  }

  return (
    <button
      type="button"
      onClick={handleSwitch}
      disabled={loading}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
    >
      <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
      {loading ? 'Switching account...' : 'Switch Google Account'}
    </button>
  );
}

export function SignOutButton() {
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    window.location.href = '/';
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
    >
      <LogOut className="h-3.5 w-3.5" />
      {loading ? 'Signing out...' : 'Sign out'}
    </button>
  );
}

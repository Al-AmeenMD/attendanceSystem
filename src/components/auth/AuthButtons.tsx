'use client';

import { useState } from 'react';
import { LogOut, RefreshCw } from 'lucide-react';
import { createBrowserSupabaseClient } from '@/lib/supabase/client';

function GoogleMark() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.22 7.22 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.99-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l3.99 3.1C6.23 6.87 8.88 4.76 12 4.76z"
      />
    </svg>
  );
}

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
      className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#D8D5CD] bg-white px-4 py-3 text-sm font-medium text-[#141413] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-[#B9B5AA] hover:bg-[#F5F3EE] active:translate-y-[0.5px] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <GoogleMark />
      <span>{loading ? 'Redirecting to Google...' : label}</span>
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
      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#141413] px-4 py-2.5 text-sm font-medium text-[#FAF9F6] transition hover:bg-[#2A2927] disabled:opacity-60"
    >
      <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
      <span>{loading ? 'Switching account...' : 'Switch Google Account'}</span>
    </button>
  );
}

export function SignOutButton({ fullWidth = false }: { fullWidth?: boolean }) {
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
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border border-[#E2DFD7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#5C5A54] transition hover:border-[#CCC8BE] hover:text-[#141413] disabled:opacity-50 ${
        fullWidth ? 'w-full' : ''
      }`}
    >
      <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
      <span>{loading ? 'Signing out...' : 'Sign out'}</span>
    </button>
  );
}

import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { OAUTH_COOKIE_NAME, resolvePublicOrigin } from '@/lib/auth/oauth';
import { getAuthContext } from '@/lib/auth/session';
import { createServerSupabaseClient } from '@/lib/supabase/server';

interface StoredOAuthState {
  state: string;
  rawNonce: string;
  next: string;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const returnedState = searchParams.get('state');
  const origin = resolvePublicOrigin(request);

  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(OAUTH_COOKIE_NAME)?.value;

  let stored: StoredOAuthState | null = null;
  if (rawCookie) {
    try {
      stored = JSON.parse(rawCookie) as StoredOAuthState;
    } catch {
      stored = null;
    }
  }

  const safeNext =
    stored?.next && stored.next.startsWith('/') && !stored.next.startsWith('//')
      ? stored.next
      : '/scan';

  const clearCookie = (res: NextResponse) => {
    res.cookies.delete(OAUTH_COOKIE_NAME);
    return res;
  };

  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  if (
    !code ||
    !stored ||
    !returnedState ||
    returnedState !== stored.state ||
    !googleClientId ||
    !googleClientSecret
  ) {
    return clearCookie(NextResponse.redirect(`${origin}${safeNext}`));
  }

  const redirectUri = `${origin}/api/auth/google/callback`;
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: googleClientId,
      client_secret: googleClientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    return clearCookie(NextResponse.redirect(`${origin}${safeNext}`));
  }

  const tokenData = (await tokenRes.json()) as {
    id_token?: string;
    access_token?: string;
  };

  if (!tokenData.id_token) {
    return clearCookie(NextResponse.redirect(`${origin}${safeNext}`));
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: tokenData.id_token,
    access_token: tokenData.access_token,
    nonce: stored.rawNonce,
  });

  if (error) {
    return clearCookie(NextResponse.redirect(`${origin}${safeNext}`));
  }

  const authCtx = await getAuthContext();
  if (authCtx.status === 'not_allowlisted' || authCtx.status === 'deactivated') {
    const unauthorizedUrl = new URL('/unauthorized', origin);
    unauthorizedUrl.searchParams.set('reason', authCtx.status);
    unauthorizedUrl.searchParams.set('next', safeNext);
    return clearCookie(NextResponse.redirect(unauthorizedUrl));
  }

  if (safeNext === '/scan' && authCtx.staff?.role === 'admin') {
    return clearCookie(NextResponse.redirect(`${origin}/admin`));
  }

  return clearCookie(NextResponse.redirect(`${origin}${safeNext}`));
}

import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { OAUTH_COOKIE_NAME, resolvePublicOrigin } from '@/lib/auth/oauth';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawNext = searchParams.get('next') ?? '/scan';
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/scan';
  const forceAccountSelect = searchParams.get('prompt') === 'select_account';
  const origin = resolvePublicOrigin(request);

  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

  // Fallback to Supabase hosted OAuth if Google Client ID/Secret aren't in env yet
  if (!googleClientId || !googleClientSecret) {
    const supabase = await createServerSupabaseClient();
    const callbackUrl = new URL('/auth/callback', origin);
    callbackUrl.searchParams.set('next', safeNext);

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callbackUrl.toString(),
        queryParams: forceAccountSelect ? { prompt: 'select_account' } : undefined,
      },
    });

    if (error || !data.url) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
    return NextResponse.redirect(data.url);
  }

  // First-party OAuth redirect so Google displays THIS domain instead of *.supabase.co
  const state = randomBytes(24).toString('hex');
  const rawNonce = randomBytes(24).toString('hex');
  const hashedNonce = createHash('sha256').update(rawNonce).digest('hex');

  const redirectUri = `${origin}/api/auth/google/callback`;
  const googleAuthUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  googleAuthUrl.searchParams.set('client_id', googleClientId);
  googleAuthUrl.searchParams.set('redirect_uri', redirectUri);
  googleAuthUrl.searchParams.set('response_type', 'code');
  googleAuthUrl.searchParams.set('scope', 'openid email profile');
  googleAuthUrl.searchParams.set('state', state);
  googleAuthUrl.searchParams.set('nonce', hashedNonce);
  if (forceAccountSelect) {
    googleAuthUrl.searchParams.set('prompt', 'select_account');
  }

  const response = NextResponse.redirect(googleAuthUrl.toString());
  response.cookies.set(
    OAUTH_COOKIE_NAME,
    JSON.stringify({ state, rawNonce, next: safeNext }),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 10, // 10 minutes
    }
  );

  return response;
}

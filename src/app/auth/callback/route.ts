import { NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/auth/session';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createServerSupabaseClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const rawNext = searchParams.get('next') ?? '/scan';
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/scan';

  if (!isSupabaseConfigured()) {
    return NextResponse.redirect(`${origin}/`);
  }

  if (code) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const authCtx = await getAuthContext();
      if (authCtx.status === 'not_allowlisted' || authCtx.status === 'deactivated') {
        const unauthorizedUrl = new URL('/unauthorized', origin);
        unauthorizedUrl.searchParams.set('reason', authCtx.status);
        unauthorizedUrl.searchParams.set('next', safeNext);
        return NextResponse.redirect(unauthorizedUrl);
      }

      if (safeNext === '/scan' && authCtx.staff?.role === 'admin') {
        return NextResponse.redirect(`${origin}/admin`);
      }

      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  return NextResponse.redirect(`${origin}${safeNext}`);
}

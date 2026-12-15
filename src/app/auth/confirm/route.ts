import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createServerSupabase } from '@/lib/supabase/server';

/**
 * Landing point for Supabase email links (sign-up confirmation).
 * Handles both the PKCE `code` flow and the `token_hash` flow, then sends the
 * commander to onboarding. If the session can't be established in this browser
 * (e.g. the link was opened on another device) the email is still confirmed,
 * so we fall back to the sign-in page.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const supabase = await createServerSupabase();

  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  }

  if (ok) return NextResponse.redirect(new URL('/onboarding', origin));

  const login = new URL('/login', origin);
  login.searchParams.set('confirmed', '1');
  return NextResponse.redirect(login);
}

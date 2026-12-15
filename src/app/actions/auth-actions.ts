'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import type { ActionState } from './game-actions';

function credentials(formData: FormData) {
  return {
    email: String(formData.get('email') ?? '').trim(),
    password: String(formData.get('password') ?? ''),
  };
}

export async function signIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.signInWithPassword(credentials(formData));
  if (error) return { ok: false, error: error.message };
  redirect('/');
}

/** Public origin of the current request (works behind Vercel's proxy). */
async function requestOrigin() {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? (host?.startsWith('localhost') ? 'http' : 'https');
  return process.env.NEXT_PUBLIC_SITE_URL || `${proto}://${host}`;
}

export async function signUp(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signUp({
    ...credentials(formData),
    options: { emailRedirectTo: `${await requestOrigin()}/auth/confirm` },
  });
  if (error) return { ok: false, error: error.message };
  if (!data.session) {
    return { ok: true, message: 'Check your inbox to confirm your account, then sign in.' };
  }
  redirect('/onboarding');
}

export async function signOut() {
  const supabase = await createServerSupabase();
  await supabase.auth.signOut();
  redirect('/login');
}

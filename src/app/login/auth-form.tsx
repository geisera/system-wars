'use client';

import { useActionState } from 'react';
import { signIn, signUp } from '@/app/actions/auth-actions';
import type { ActionState } from '@/app/actions/game-actions';

const initial: ActionState = { ok: false };

export function AuthForm() {
  const [signInState, signInAction, signingIn] = useActionState(signIn, initial);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, initial);
  const state = signUpState.message || signUpState.error ? signUpState : signInState;

  return (
    <form className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input name="email" type="email" required autoComplete="email"
          className="rounded border border-slate-700 bg-slate-900 px-3 py-2" />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Password
        <input name="password" type="password" required minLength={6} autoComplete="current-password"
          className="rounded border border-slate-700 bg-slate-900 px-3 py-2" />
      </label>
      <div className="flex gap-2">
        <button formAction={signInAction} disabled={signingIn || signingUp}
          className="flex-1 rounded bg-sky-600 px-4 py-2 font-medium text-white hover:bg-sky-500 disabled:opacity-50">
          Sign in
        </button>
        <button formAction={signUpAction} disabled={signingIn || signingUp}
          className="flex-1 rounded border border-slate-600 px-4 py-2 hover:bg-slate-800 disabled:opacity-50">
          Enlist
        </button>
      </div>
      {state.error && <p className="text-sm text-rose-400">{state.error}</p>}
      {state.message && <p className="text-sm text-emerald-400">{state.message}</p>}
    </form>
  );
}

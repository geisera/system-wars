'use client';

import { useActionState } from 'react';
import { signIn, signUp } from '@/app/actions/auth-actions';
import type { ActionState } from '@/app/actions/game-actions';
import { Alert, btn, cx, input, label } from '@/components/ui';

const initial: ActionState = { ok: false };

export function AuthForm() {
  const [signInState, signInAction, signingIn] = useActionState(signIn, initial);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, initial);
  const state = signUpState.message || signUpState.error ? signUpState : signInState;

  return (
    <form className="space-y-6">
      <div>
        <label htmlFor="email" className={label}>
          Email address
        </label>
        <div className="mt-2">
          <input id="email" name="email" type="email" required autoComplete="email" className={input} />
        </div>
      </div>
      <div>
        <label htmlFor="password" className={label}>
          Password
        </label>
        <div className="mt-2">
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete="current-password"
            className={input}
          />
        </div>
      </div>
      <div className="flex gap-3">
        <button formAction={signInAction} disabled={signingIn || signingUp} className={cx(btn.primary, btn.sm, 'flex-1')}>
          Sign in
        </button>
        <button formAction={signUpAction} disabled={signingIn || signingUp} className={cx(btn.secondary, btn.sm, 'flex-1')}>
          Enlist
        </button>
      </div>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.message && <Alert tone="success">{state.message}</Alert>}
    </form>
  );
}

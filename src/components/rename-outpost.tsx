'use client';

import { useActionState, useState } from 'react';
import { renameOutpost, type ActionState } from '@/app/actions/game-actions';
import { OUTPOST_NAME } from '@/game/config/naming';
import { btn, cx, input } from './ui';

/** Outpost title with an inline rename form for the owner. */
export function RenameOutpost({ villageId, name }: { villageId: string; name: string }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(async (prev: ActionState, formData: FormData) => {
    const result = await renameOutpost(prev, formData);
    if (result.ok) setEditing(false);
    return result;
  }, { ok: false } as ActionState);

  if (!editing) {
    return (
      <div className="flex min-w-0 items-center gap-x-3">
        <h1 className="text-2xl/7 font-bold text-white sm:truncate sm:text-3xl sm:tracking-tight">{name}</h1>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="shrink-0 rounded-md p-1.5 text-gray-400 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-indigo-500"
        >
          <span className="sr-only">Rename outpost</span>
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-5">
            <path d="m5.433 13.917 1.262-3.155A4 4 0 0 1 7.58 9.42l6.92-6.918a2.121 2.121 0 0 1 3 3l-6.92 6.918c-.383.383-.84.685-1.343.886l-3.154 1.262a.5.5 0 0 1-.65-.65Z" />
            <path d="M3.5 5.75c0-.69.56-1.25 1.25-1.25H10A.75.75 0 0 0 10 3H4.75A2.75 2.75 0 0 0 2 5.75v9.5A2.75 2.75 0 0 0 4.75 18h9.5A2.75 2.75 0 0 0 17 15.25V10a.75.75 0 0 0-1.5 0v5.25c0 .69-.56 1.25-1.25 1.25h-9.5c-.69 0-1.25-.56-1.25-1.25v-9.5Z" />
          </svg>
        </button>
        {state.ok && state.message && (
          <span role="status" className="text-sm text-green-400">
            {state.message}
          </span>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="flex w-full max-w-lg flex-col gap-2">
      <input type="hidden" name="villageId" value={villageId} />
      <label htmlFor="outpost-name" className="sr-only">
        Outpost name
      </label>
      <div className="flex gap-2">
        <input
          id="outpost-name"
          name="name"
          type="text"
          required
          autoFocus
          minLength={OUTPOST_NAME.minLength}
          maxLength={OUTPOST_NAME.maxLength}
          defaultValue={name}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false);
          }}
          className={cx(input, 'text-lg font-semibold sm:text-lg/7')}
        />
        <button type="submit" disabled={pending} className={cx(btn.primary, btn.sm, 'shrink-0')}>
          {pending ? 'Saving…' : 'Save'}
        </button>
        <button type="button" disabled={pending} onClick={() => setEditing(false)} className={cx(btn.secondary, btn.sm, 'shrink-0')}>
          Cancel
        </button>
      </div>
      <p className="text-xs text-gray-500">
        {OUTPOST_NAME.minLength}–{OUTPOST_NAME.maxLength} characters. Visible to all commanders on the sector map.
      </p>
      {state.error && <p className="text-sm text-red-400">{state.error}</p>}
    </form>
  );
}

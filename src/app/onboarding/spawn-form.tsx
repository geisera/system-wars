'use client';

import { useActionState } from 'react';
import { spawnOutpost, type ActionState } from '@/app/actions/game-actions';

const QUADRANTS = [
  { value: 'NW', label: 'North-West' },
  { value: 'NE', label: 'North-East' },
  { value: 'SW', label: 'South-West' },
  { value: 'SE', label: 'South-East' },
  { value: 'RANDOM', label: 'Random' },
];

export function SpawnForm({ defaultName }: { defaultName: string }) {
  const [state, action, pending] = useActionState(spawnOutpost, { ok: false } as ActionState);
  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Commander name
        <input name="displayName" defaultValue={defaultName} maxLength={32}
          className="rounded border border-slate-700 bg-slate-900 px-3 py-2" />
      </label>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-2 text-sm">Quadrant</legend>
        {QUADRANTS.map((q) => (
          <label key={q.value}
            className="flex cursor-pointer items-center gap-2 rounded border border-slate-700 px-3 py-2 has-[:checked]:border-sky-500 has-[:checked]:bg-sky-950">
            <input type="radio" name="quadrant" value={q.value} defaultChecked={q.value === 'RANDOM'} />
            {q.label}
          </label>
        ))}
      </fieldset>
      <button disabled={pending}
        className="rounded bg-sky-600 px-4 py-2 font-medium text-white hover:bg-sky-500 disabled:opacity-50">
        {pending ? 'Deploying…' : 'Deploy outpost'}
      </button>
      {state.error && <p className="text-sm text-rose-400">{state.error}</p>}
    </form>
  );
}

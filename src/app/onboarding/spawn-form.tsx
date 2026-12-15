'use client';

import { useActionState } from 'react';
import { spawnOutpost, type ActionState } from '@/app/actions/game-actions';
import { Alert, btn, cx, input, label } from '@/components/ui';

const QUADRANTS = [
  { value: 'NW', label: 'North-West', hint: 'Upper-left rim' },
  { value: 'NE', label: 'North-East', hint: 'Upper-right rim' },
  { value: 'SW', label: 'South-West', hint: 'Lower-left rim' },
  { value: 'SE', label: 'South-East', hint: 'Lower-right rim' },
  { value: 'RANDOM', label: 'Random', hint: 'Any quadrant' },
];

export function SpawnForm({ defaultName }: { defaultName: string }) {
  const [state, action, pending] = useActionState(spawnOutpost, { ok: false } as ActionState);
  return (
    <form action={action} className="space-y-8">
      <div>
        <label htmlFor="displayName" className={label}>
          Commander name
        </label>
        <div className="mt-2">
          <input id="displayName" name="displayName" defaultValue={defaultName} maxLength={32} className={input} />
        </div>
      </div>
      <fieldset>
        <legend className="text-sm/6 font-semibold text-white">Quadrant</legend>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {QUADRANTS.map((q) => (
            <label
              key={q.value}
              className="group relative flex cursor-pointer rounded-lg bg-gray-800/50 p-4 outline -outline-offset-1 outline-white/10 has-checked:outline-2 has-checked:-outline-offset-2 has-checked:outline-indigo-500 has-focus-visible:outline-3 has-focus-visible:-outline-offset-1"
            >
              <input
                type="radio"
                name="quadrant"
                value={q.value}
                defaultChecked={q.value === 'RANDOM'}
                className="absolute inset-0 appearance-none focus:outline-none"
              />
              <div className="flex-1">
                <span className="block text-sm font-medium text-white">{q.label}</span>
                <span className="mt-1 block text-sm text-gray-400">{q.hint}</span>
              </div>
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="invisible size-5 text-indigo-500 group-has-checked:visible">
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
                  clipRule="evenodd"
                />
              </svg>
            </label>
          ))}
        </div>
      </fieldset>
      <button disabled={pending} className={cx(btn.primary, btn.md, 'w-full')}>
        {pending ? 'Deploying…' : 'Deploy outpost'}
      </button>
      {state.error && <Alert tone="error">{state.error}</Alert>}
    </form>
  );
}

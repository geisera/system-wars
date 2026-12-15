'use client';

import { useActionState, useState } from 'react';
import { recruitUnits, type ActionState } from '@/app/actions/game-actions';
import { RESOURCES, RESOURCE_LABELS, UNITS } from '@/game/config/entities';
import { formatDuration } from '@/game/math/formulas';
import { Alert, btn, cx } from './ui';

export function RecruitForm({
  villageId,
  unitKey,
  unitSeconds,
  maxAffordable,
}: {
  villageId: string;
  unitKey: string;
  unitSeconds: number;
  maxAffordable: number;
}) {
  const unit = UNITS[unitKey];
  const [count, setCount] = useState(1);
  const [state, action, pending] = useActionState(recruitUnits, { ok: false } as ActionState);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="villageId" value={villageId} />
      <input type="hidden" name="unitKey" value={unitKey} />
      <label htmlFor={`recruit-${unitKey}`} className="block text-sm/6 font-medium text-white">
        Recruit {unit.name}
      </label>
      <div className="flex gap-2">
        <div className="flex min-w-0 flex-1 items-center rounded-md bg-white/5 pr-1.5 outline-1 -outline-offset-1 outline-white/10 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-indigo-500">
          <input
            id={`recruit-${unitKey}`}
            name="count"
            type="number"
            min={1}
            value={count}
            onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
            className="block min-w-0 grow bg-transparent py-1.5 pr-3 pl-3 font-mono text-base text-white focus:outline-none sm:text-sm/6"
          />
          <button
            type="button"
            onClick={() => setCount(Math.max(1, maxAffordable))}
            className="shrink-0 rounded-sm px-1.5 font-mono text-xs text-gray-400 inset-ring inset-ring-white/10 hover:text-white"
          >
            max {maxAffordable}
          </button>
        </div>
        <button disabled={pending} className={cx(btn.primary, btn.sm, 'shrink-0')}>
          {pending ? 'Queuing…' : 'Recruit'}
        </button>
      </div>
      <p className="font-mono text-xs/5 text-gray-400">
        {RESOURCES.map((r) => `${RESOURCE_LABELS[r]} ${(unit.cost[r] * count).toLocaleString()}`).join(' · ')} · Berthing{' '}
        {unit.popCost * count} · {formatDuration(unitSeconds * count)}
      </p>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.ok && state.message && <Alert tone="success">{state.message}</Alert>}
    </form>
  );
}

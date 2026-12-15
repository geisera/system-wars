'use client';

import { useActionState, useState } from 'react';
import { recruitUnits, type ActionState } from '@/app/actions/game-actions';
import { RESOURCES, RESOURCE_LABELS, UNITS } from '@/game/config/entities';
import { formatDuration } from '@/game/math/formulas';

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
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="villageId" value={villageId} />
      <input type="hidden" name="unitKey" value={unitKey} />
      <div className="flex items-center gap-3">
        <input
          name="count"
          type="number"
          min={1}
          value={count}
          onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
          className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono"
        />
        <button
          type="button"
          onClick={() => setCount(Math.max(1, maxAffordable))}
          className="text-xs text-sky-400 hover:underline"
        >
          max ({maxAffordable})
        </button>
        <button
          disabled={pending}
          className="rounded bg-sky-700 px-3 py-1 text-sm font-medium text-white hover:bg-sky-600 disabled:opacity-50"
        >
          {pending ? 'Queuing…' : `Recruit ${unit.name}`}
        </button>
      </div>
      <p className="font-mono text-xs text-slate-400">
        {RESOURCES.map((r) => `${RESOURCE_LABELS[r]} ${(unit.cost[r] * count).toLocaleString()}`).join(' · ')} · Berthing{' '}
        {unit.popCost * count} · {formatDuration(unitSeconds * count)}
      </p>
      {state.error && <p className="text-sm text-rose-400">{state.error}</p>}
      {state.ok && state.message && <p className="text-sm text-emerald-400">{state.message}</p>}
    </form>
  );
}

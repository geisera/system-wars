'use client';

import { useState, useTransition } from 'react';
import { queueFacilityUpgrade } from '@/app/actions/game-actions';

export function UpgradeButton({
  villageId,
  buildingKey,
  label,
  disabled,
}: {
  villageId: string;
  buildingKey: string;
  label: string;
  disabled?: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        disabled={disabled || pending}
        onClick={() =>
          startTransition(async () => {
            const result = await queueFacilityUpgrade(villageId, buildingKey);
            setError(result.ok ? null : (result.error ?? 'Failed'));
          })
        }
        className="rounded bg-sky-700 px-3 py-1 text-xs font-medium text-white hover:bg-sky-600 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
      >
        {pending ? 'Queuing…' : label}
      </button>
      {error && <span className="max-w-48 text-right text-xs text-rose-400">{error}</span>}
    </div>
  );
}

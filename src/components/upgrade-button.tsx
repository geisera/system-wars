'use client';

import { useState, useTransition } from 'react';
import { queueFacilityUpgrade } from '@/app/actions/game-actions';
import { btn, cx } from './ui';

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
        className={cx(btn.primary, btn.xs, 'whitespace-nowrap')}
      >
        {pending ? 'Queuing…' : label}
      </button>
      {error && <span className="max-w-48 text-right text-xs text-red-400">{error}</span>}
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatDuration } from '@/game/math/formulas';

/** Counts down to a server timestamp; refreshes the route shortly after it elapses. */
export function Countdown({
  to,
  refreshOnDone = true,
  doneLabel = 'resolving…',
}: {
  to: string;
  refreshOnDone?: boolean;
  doneLabel?: string;
}) {
  const router = useRouter();
  const target = new Date(to).getTime();
  const [now, setNow] = useState(() => Date.now());
  const refreshed = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const remaining = Math.max(0, (target - now) / 1000);

  useEffect(() => {
    if (refreshOnDone && remaining <= 0 && !refreshed.current) {
      refreshed.current = true;
      const id = setTimeout(() => router.refresh(), 1500);
      return () => clearTimeout(id);
    }
  }, [remaining, refreshOnDone, router]);

  return (
    <span className="font-mono tabular-nums" suppressHydrationWarning>
      {remaining > 0 ? formatDuration(remaining) : doneLabel}
    </span>
  );
}

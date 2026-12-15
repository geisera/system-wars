'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabase } from '@/lib/supabase/client';
import { ResourceBag } from '@/game/config/entities';

interface OutpostHudProps {
  villageId: string;
  initialResources: ResourceBag;
  hourlyRates: ResourceBag;
  storageCap: number;
  lastUpdatedAt: string;
  berthingUsed: number;
  berthingCap: number;
}

export function OutpostHud({
  villageId,
  initialResources,
  hourlyRates,
  storageCap,
  lastUpdatedAt,
  berthingUsed,
  berthingCap,
}: OutpostHudProps) {
  const router = useRouter();
  const [liveResources, setLiveResources] = useState<ResourceBag>(initialResources);

  // 1. Interpolate resource counters locally every second without polling
  useEffect(() => {
    const baseMs = new Date(lastUpdatedAt).getTime();
    const tick = () => {
      const elapsedHours = Math.max(0, (Date.now() - baseMs) / 3_600_000);
      setLiveResources({
        compute: Math.min(storageCap, Math.floor(initialResources.compute + hourlyRates.compute * elapsedHours)),
        hyperite: Math.min(storageCap, Math.floor(initialResources.hyperite + hourlyRates.hyperite * elapsedHours)),
        duranium: Math.min(storageCap, Math.floor(initialResources.duranium + hourlyRates.duranium * elapsedHours)),
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [initialResources, hourlyRates, storageCap, lastUpdatedAt]);

  // 2. Subscribe to Supabase Realtime to refresh Server Components when pg_cron resolves an event
  useEffect(() => {
    const supabase = createBrowserSupabase();
    const channel = supabase
      .channel(`outpost-${villageId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'villages', filter: `id=eq.${villageId}` },
        () => router.refresh()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'village_units', filter: `village_id=eq.${villageId}` },
        () => router.refresh()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [villageId, router]);

  const fmt = (n: number) => Math.floor(n).toLocaleString();

  const stats = [
    { name: 'Compute', value: liveResources.compute, cap: storageCap, rate: hourlyRates.compute, dot: 'bg-cyan-400' },
    { name: 'Hyperite', value: liveResources.hyperite, cap: storageCap, rate: hourlyRates.hyperite, dot: 'bg-fuchsia-400' },
    { name: 'Duranium', value: liveResources.duranium, cap: storageCap, rate: hourlyRates.duranium, dot: 'bg-amber-400' },
    { name: 'Berthing', value: berthingUsed, cap: berthingCap, rate: null, dot: 'bg-emerald-400' },
  ];

  return (
    <dl className="grid grid-cols-2 gap-px border-b border-white/10 bg-white/10 lg:grid-cols-4">
      {stats.map((stat) => (
        <div
          key={stat.name}
          className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 bg-gray-900 px-4 py-5 sm:px-6 xl:px-8"
        >
          <dt className="flex items-center gap-x-2 text-sm/6 font-medium text-gray-400">
            <span aria-hidden="true" className={`size-2 rounded-full ${stat.dot}`} />
            {stat.name}
          </dt>
          <dd className="text-xs font-medium text-gray-400">
            {stat.rate !== null ? `+${fmt(stat.rate)}/h` : `${fmt(Math.max(0, stat.cap - stat.value))} free`}
          </dd>
          <dd className="w-full flex-none font-mono text-2xl/9 font-medium tracking-tight text-white tabular-nums">
            {fmt(stat.value)}
            <span className="text-sm font-normal text-gray-500"> / {fmt(stat.cap)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

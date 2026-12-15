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

  return (
    <div className="flex flex-wrap gap-6 border-b border-slate-800 bg-slate-950 px-6 py-3 font-mono text-sm">
      <div title={`+${fmt(hourlyRates.compute)}/h`}>
        <span className="text-sky-300">Compute</span> {fmt(liveResources.compute)} / {fmt(storageCap)}
      </div>
      <div title={`+${fmt(hourlyRates.hyperite)}/h`}>
        <span className="text-fuchsia-300">Hyperite</span> {fmt(liveResources.hyperite)} / {fmt(storageCap)}
      </div>
      <div title={`+${fmt(hourlyRates.duranium)}/h`}>
        <span className="text-amber-300">Duranium</span> {fmt(liveResources.duranium)} / {fmt(storageCap)}
      </div>
      <div>
        <span className="text-emerald-300">Berthing</span> {fmt(berthingUsed)} / {fmt(berthingCap)}
      </div>
    </div>
  );
}

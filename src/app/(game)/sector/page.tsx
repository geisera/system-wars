import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { SectorGrid, type TroopMovement } from '@/components/sector-grid';
import { getOwnVillages, type SectorOutpost } from '@/lib/game/queries';
import { WORLD_CONFIG } from '@/game/config/entities';

const RADIUS = 12; // 25x25 viewport

export default function SectorPage({ searchParams }: PageProps<'/sector'>) {
  return (
    <Suspense fallback={<p className="mx-auto max-w-7xl px-4 py-8 text-sm/6 text-gray-500 sm:px-6 lg:px-8">Scanning sector…</p>}>
      <SectorView searchParams={searchParams} />
    </Suspense>
  );
}

function clampCoord(value: unknown, fallback: number) {
  const n = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(WORLD_CONFIG.mapSize - 1 - RADIUS, Math.max(RADIUS, n));
}

async function SectorView({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { supabase, villages } = await getOwnVillages();
  if (villages.length === 0) redirect('/onboarding');

  const home = villages[0];
  const cx = clampCoord(sp.x, home.x);
  const cy = clampCoord(sp.y, home.y);

  const villageIds = villages.map((v) => v.id);
  const [{ data: outposts, error }, { data: unitRows }, { data: marchRows }] = await Promise.all([
    supabase.rpc('get_sector_outposts', { p_center_x: cx, p_center_y: cy, p_radius: RADIUS }),
    supabase.from('village_units').select('village_id, unit_key, count').in('village_id', villageIds),
    supabase
      .from('game_events')
      .select('id, village_id, target_village_id, event_type, payload, execute_at')
      .in('village_id', villageIds)
      .eq('queue_type', 'march')
      .in('status', ['pending', 'processing'])
      .order('execute_at', { ascending: true }),
  ]);
  if (error) throw new Error(error.message);

  const garrisons: Record<string, Record<string, number>> = {};
  for (const row of unitRows ?? []) {
    garrisons[row.village_id] ??= {};
    garrisons[row.village_id][row.unit_key] = row.count;
  }

  const names = Object.fromEntries(villages.map((v) => [v.id, v.name]));
  const movements: TroopMovement[] = (marchRows ?? []).map((e) => ({
    id: e.id,
    kind: e.event_type,
    executeAt: e.execute_at,
    originName: names[e.village_id] ?? 'Outpost',
    targetId: e.target_village_id,
    target: (e.payload?.target as TroopMovement['target']) ?? null,
    units: (e.payload?.units as Record<string, number>) ?? {},
  }));

  return (
    <SectorGrid
      movements={movements}
      center={{ x: cx, y: cy }}
      radius={RADIUS}
      outposts={(outposts ?? []) as SectorOutpost[]}
      origins={villages.map((v) => ({ id: v.id, name: v.name, x: v.x, y: v.y, units: garrisons[v.id] ?? {} }))}
    />
  );
}

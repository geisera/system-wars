import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { SectorGrid } from '@/components/sector-grid';
import { getOwnVillages, type SectorOutpost } from '@/lib/game/queries';
import { WORLD_CONFIG } from '@/game/config/entities';

const RADIUS = 12; // 25x25 viewport

export default function SectorPage({ searchParams }: PageProps<'/sector'>) {
  return (
    <Suspense fallback={<p className="px-6 py-4 text-slate-500">Scanning sector…</p>}>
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

  const [{ data: outposts, error }, { data: unitRows }] = await Promise.all([
    supabase.rpc('get_sector_outposts', { p_center_x: cx, p_center_y: cy, p_radius: RADIUS }),
    supabase
      .from('village_units')
      .select('village_id, unit_key, count')
      .in('village_id', villages.map((v) => v.id)),
  ]);
  if (error) throw new Error(error.message);

  const garrisons: Record<string, Record<string, number>> = {};
  for (const row of unitRows ?? []) {
    garrisons[row.village_id] ??= {};
    garrisons[row.village_id][row.unit_key] = row.count;
  }

  return (
    <SectorGrid
      center={{ x: cx, y: cy }}
      radius={RADIUS}
      outposts={(outposts ?? []) as SectorOutpost[]}
      origins={villages.map((v) => ({ id: v.id, name: v.name, x: v.x, y: v.y, units: garrisons[v.id] ?? {} }))}
    />
  );
}

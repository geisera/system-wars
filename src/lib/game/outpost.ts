import 'server-only';

import { notFound } from 'next/navigation';
import { BUILDING_ORDER, UNITS } from '@/game/config/entities';
import { getBuildingPopTotal, getLevels, getOutpostEconomy } from '@/game/math/formulas';
import { getOwnVillages, type GameEventRow } from './queries';

/** Loads an owned outpost with its facilities, garrison, queues and derived economy. */
export async function loadOutpost(id: string) {
  const { supabase, villages } = await getOwnVillages();
  const village = villages.find((v) => v.id === id);
  if (!village) notFound();

  const [{ data: buildingRows }, { data: unitRows }, { data: eventRows }] = await Promise.all([
    supabase.from('village_buildings').select('building_key, level').eq('village_id', id),
    supabase.from('village_units').select('unit_key, count').eq('village_id', id),
    supabase
      .from('game_events')
      .select('id, village_id, target_village_id, queue_type, event_type, payload, execute_at, created_at, status')
      .eq('village_id', id)
      .in('status', ['pending', 'processing'])
      .order('execute_at', { ascending: true }),
  ]);

  const levels = getLevels(buildingRows);
  const units: Record<string, number> = Object.fromEntries((unitRows ?? []).map((u) => [u.unit_key, u.count]));
  const events = (eventRows ?? []) as GameEventRow[];
  const economy = getOutpostEconomy(levels, village.bonus_type);

  const buildEvents = events.filter((e) => e.queue_type === 'build');
  const recruitEvents = events.filter((e) => e.event_type === 'RECRUIT_COMPLETE');
  const marchEvents = events.filter((e) => e.queue_type === 'march');

  const queuedTarget: Record<string, number> = {};
  for (const e of buildEvents) {
    const key = e.payload.building_key as string;
    queuedTarget[key] = Math.max(queuedTarget[key] ?? 0, Number(e.payload.target_level));
  }

  // Berthing used mirrors fn_village_pop_used in Postgres.
  const berthing = { facilities: 0, garrison: 0, training: 0, deployed: 0 };
  for (const key of BUILDING_ORDER) {
    berthing.facilities += getBuildingPopTotal(key, Math.max(levels[key] ?? 0, queuedTarget[key] ?? 0));
  }
  for (const [key, count] of Object.entries(units)) berthing.garrison += (UNITS[key]?.popCost ?? 0) * count;
  for (const e of recruitEvents) {
    berthing.training += (UNITS[e.payload.unit_key as string]?.popCost ?? 1) * Number(e.payload.remaining_count);
  }
  for (const e of marchEvents) {
    for (const [key, count] of Object.entries((e.payload.units as Record<string, number>) ?? {})) {
      berthing.deployed += (UNITS[key]?.popCost ?? 0) * count;
    }
  }
  const berthingUsed = berthing.facilities + berthing.garrison + berthing.training + berthing.deployed;

  return {
    village,
    villages,
    levels,
    units,
    economy,
    buildEvents,
    recruitEvents,
    marchEvents,
    queuedTarget,
    berthing,
    berthingUsed,
  };
}

export type LoadedOutpost = Awaited<ReturnType<typeof loadOutpost>>;

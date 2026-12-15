import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { OutpostHud } from '@/components/outpost-hud';
import { Countdown } from '@/components/countdown';
import { UpgradeButton } from '@/components/upgrade-button';
import { RecruitForm } from '@/components/recruit-form';
import { getOwnVillages, type GameEventRow } from '@/lib/game/queries';
import {
  BUILDINGS,
  BUILDING_ORDER,
  RESOURCES,
  RESOURCE_LABELS,
  UNITS,
  UNIT_ORDER,
  WORLD_CONFIG,
} from '@/game/config/entities';
import { BONUSES } from '@/game/config/bonuses';
import {
  formatDuration,
  getBuildDurationSeconds,
  getBuildingPopTotal,
  getBuildingUpgradeCost,
  getLevels,
  getOutpostEconomy,
  getUnitTrainSeconds,
  meetsRequirements,
  sectorName,
} from '@/game/math/formulas';

export default function OutpostPage({ params }: PageProps<'/outpost/[id]'>) {
  return (
    <Suspense fallback={<p className="px-6 py-4 text-slate-500">Loading outpost telemetry…</p>}>
      <OutpostView params={params} />
    </Suspense>
  );
}

async function OutpostView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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
  let berthingUsed = 0;
  for (const key of BUILDING_ORDER) {
    berthingUsed += getBuildingPopTotal(key, Math.max(levels[key] ?? 0, queuedTarget[key] ?? 0));
  }
  for (const [key, count] of Object.entries(units)) berthingUsed += (UNITS[key]?.popCost ?? 0) * count;
  for (const e of recruitEvents) {
    berthingUsed += (UNITS[e.payload.unit_key as string]?.popCost ?? 1) * Number(e.payload.remaining_count);
  }
  for (const e of marchEvents) {
    for (const [key, count] of Object.entries((e.payload.units as Record<string, number>) ?? {})) {
      berthingUsed += (UNITS[key]?.popCost ?? 0) * count;
    }
  }

  const buildQueueFull = buildEvents.length >= WORLD_CONFIG.buildQueueLimit;
  const bonus = village.bonus_type ? BONUSES[village.bonus_type] : null;

  return (
    <div className="flex flex-col">
      <OutpostHud
        villageId={village.id}
        initialResources={village.resources}
        hourlyRates={economy.hourlyRates}
        storageCap={economy.storageCap}
        lastUpdatedAt={village.last_updated_at}
        berthingUsed={berthingUsed}
        berthingCap={economy.berthingCap}
      />

      <div className="mx-auto grid w-full max-w-6xl gap-6 px-6 py-6 lg:grid-cols-[2fr_1fr]">
        <section className="flex flex-col gap-4">
          <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="text-2xl font-semibold">{village.name}</h1>
            <span className="font-mono text-slate-400">
              {village.x}|{village.y} {sectorName(village.x, village.y)}
            </span>
            <span className="font-mono text-slate-400">{village.points} pts</span>
            {bonus && <span className="rounded bg-violet-900 px-2 py-0.5 text-xs text-violet-200">{bonus.name}: {bonus.description}</span>}
            <Link href={`/sector?x=${village.x}&y=${village.y}`} className="text-sm text-sky-400 hover:underline">
              View sector
            </Link>
          </header>

          {villages.length > 1 && (
            <div className="flex flex-wrap gap-2 text-sm">
              {villages.map((v) => (
                <Link key={v.id} href={`/outpost/${v.id}`}
                  className={`rounded border px-2 py-1 ${v.id === id ? 'border-sky-500 text-sky-300' : 'border-slate-700 text-slate-400'}`}>
                  {v.name} ({v.x}|{v.y})
                </Link>
              ))}
            </div>
          )}

          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2">Facility</th>
                <th>Level</th>
                <th>Next level cost</th>
                <th>Time</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {BUILDING_ORDER.map((key) => {
                const def = BUILDINGS[key];
                const level = levels[key] ?? 0;
                const target = Math.max(level, queuedTarget[key] ?? 0) + 1;
                const maxed = target > def.maxLevel;
                const reqsMet = meetsRequirements(key, levels);
                const cost = maxed ? null : getBuildingUpgradeCost(key, target);
                const duration = maxed
                  ? 0
                  : getBuildDurationSeconds(key, target, levels.command_bunker ?? 0, economy.buildSpeedMultiplier);
                return (
                  <tr key={key} className="border-t border-slate-800 align-top">
                    <td className="py-2 pr-2">
                      <div className="font-medium">{def.name}</div>
                      <div className="text-xs text-slate-500">{def.description}</div>
                      {!reqsMet && (
                        <div className="text-xs text-amber-400">
                          Requires{' '}
                          {Object.entries(def.requirements ?? {})
                            .map(([k, l]) => `${BUILDINGS[k].name} ${l}`)
                            .join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2 font-mono">
                      {level}
                      {queuedTarget[key] ? <span className="text-sky-400"> → {queuedTarget[key]}</span> : null}
                    </td>
                    <td className="py-2 font-mono text-xs">
                      {cost
                        ? RESOURCES.map((r) => (
                            <div key={r}>
                              {RESOURCE_LABELS[r]} {cost[r].toLocaleString()}
                            </div>
                          ))
                        : 'Max level'}
                    </td>
                    <td className="py-2 font-mono text-xs">{maxed ? '—' : formatDuration(duration)}</td>
                    <td className="py-2 text-right">
                      <UpgradeButton
                        villageId={village.id}
                        buildingKey={key}
                        label={level === 0 && !queuedTarget[key] ? 'Build' : `Upgrade to ${target}`}
                        disabled={maxed || !reqsMet || buildQueueFull}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <aside className="flex flex-col gap-6">
          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase text-slate-400">
              Build queue ({buildEvents.length}/{WORLD_CONFIG.buildQueueLimit})
            </h2>
            {buildEvents.length === 0 && <p className="text-sm text-slate-500">Idle</p>}
            <ul className="flex flex-col gap-1 text-sm">
              {buildEvents.map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <span>
                    {BUILDINGS[e.payload.building_key as string]?.name} → {String(e.payload.target_level)}
                  </span>
                  <Countdown to={e.execute_at} />
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase text-slate-400">Garrison</h2>
            <ul className="mb-3 text-sm">
              {UNIT_ORDER.map((key) => (
                <li key={key} className="flex justify-between">
                  <span>{UNITS[key].name}</span>
                  <span className="font-mono">{units[key] ?? 0}</span>
                </li>
              ))}
            </ul>
            {UNIT_ORDER.map((key) => {
              const unit = UNITS[key];
              const facilityLevel = levels[unit.buildingKey] ?? 0;
              if (facilityLevel < 1) {
                return (
                  <p key={key} className="text-xs text-slate-500">
                    Build the {BUILDINGS[unit.buildingKey].name} to recruit {unit.name}.
                  </p>
                );
              }
              const maxByRes = Math.min(...RESOURCES.map((r) => Math.floor(village.resources[r] / unit.cost[r])));
              const maxByPop = Math.floor((economy.berthingCap - berthingUsed) / unit.popCost);
              return (
                <RecruitForm
                  key={key}
                  villageId={village.id}
                  unitKey={key}
                  unitSeconds={getUnitTrainSeconds(key, facilityLevel, economy.recruitSpeedMultiplier)}
                  maxAffordable={Math.max(0, Math.min(maxByRes, maxByPop))}
                />
              );
            })}
          </section>

          {recruitEvents.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold uppercase text-slate-400">Recruitment</h2>
              <ul className="flex flex-col gap-1 text-sm">
                {recruitEvents.map((e) => {
                  const remaining = Number(e.payload.remaining_count);
                  const unitSeconds = Number(e.payload.unit_seconds);
                  const finishAt = new Date(new Date(e.execute_at).getTime() + (remaining - 1) * unitSeconds * 1000);
                  return (
                    <li key={e.id} className="flex flex-col">
                      <span>
                        {remaining} × {UNITS[e.payload.unit_key as string]?.name ?? 'unit'}
                      </span>
                      <span className="text-xs text-slate-400">
                        next <Countdown to={e.execute_at} /> · all <Countdown to={finishAt.toISOString()} refreshOnDone={false} />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section>
            <h2 className="mb-2 text-sm font-semibold uppercase text-slate-400">Troop movements</h2>
            {marchEvents.length === 0 && <p className="text-sm text-slate-500">None</p>}
            <ul className="flex flex-col gap-1 text-sm">
              {marchEvents.map((e) => {
                const target = e.payload.target as { name: string; x: number; y: number } | undefined;
                const unitsOut = Object.entries((e.payload.units as Record<string, number>) ?? {})
                  .map(([k, n]) => `${n} ${UNITS[k]?.name ?? k}`)
                  .join(', ');
                return (
                  <li key={e.id} className="flex justify-between gap-2">
                    <span>
                      {e.event_type === 'ARMY_ARRIVE' ? 'Attack →' : 'Returning from'} {target?.name} ({target?.x}|{target?.y})
                      <span className="block text-xs text-slate-500">{unitsOut}</span>
                    </span>
                    <span className="text-right">
                      <Countdown to={e.execute_at} />
                      <span className="block text-xs text-slate-500">
                        {e.event_type === 'ARMY_ARRIVE' ? 'until attack' : 'until home'}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}

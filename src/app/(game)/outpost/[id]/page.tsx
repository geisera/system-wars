import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { OutpostHud } from '@/components/outpost-hud';
import { Countdown } from '@/components/countdown';
import { UpgradeButton } from '@/components/upgrade-button';
import { RecruitForm } from '@/components/recruit-form';
import { Badge, Card, EmptyState, btn, cx } from '@/components/ui';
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
    <Suspense fallback={<p className="mx-auto max-w-7xl px-4 py-8 text-sm/6 text-gray-500 sm:px-6 lg:px-8">Loading outpost telemetry…</p>}>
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

      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="min-w-0">
            <h1 className="text-2xl/7 font-bold text-white sm:truncate sm:text-3xl sm:tracking-tight">{village.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-400">
              <span className="font-mono">
                {village.x}|{village.y}
              </span>
              <span>{sectorName(village.x, village.y)}</span>
              <span className="font-mono">{village.points.toLocaleString()} pts</span>
              {bonus && (
                <Badge tone="purple" dot>
                  {bonus.name}: {bonus.description}
                </Badge>
              )}
            </div>
          </div>
          <Link href={`/sector?x=${village.x}&y=${village.y}`} className={cx(btn.secondary, btn.sm)}>
            View sector
          </Link>
        </header>

        {villages.length > 1 && (
          <nav aria-label="Outposts" className="mt-6 flex flex-wrap gap-2">
            {villages.map((v) => (
              <Link
                key={v.id}
                href={`/outpost/${v.id}`}
                aria-current={v.id === id ? 'page' : undefined}
                className={cx(
                  v.id === id ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white',
                  'rounded-md px-3 py-2 text-sm font-medium'
                )}
              >
                {v.name} <span className="font-mono text-xs text-gray-500">({v.x}|{v.y})</span>
              </Link>
            ))}
          </nav>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-[2fr_1fr]">
          <Card
            title="Facilities"
            description={`Build queue ${buildEvents.length}/${WORLD_CONFIG.buildQueueLimit}${buildQueueFull ? ' · full' : ''}`}
            bodyClassName="p-0 sm:p-0"
          >
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-white/10">
                <thead>
                  <tr>
                    <th scope="col" className="py-3.5 pr-3 pl-4 text-left text-sm font-semibold text-white sm:pl-6">
                      Facility
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-white">
                      Level
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-white">
                      Next level cost
                    </th>
                    <th scope="col" className="px-3 py-3.5 text-left text-sm font-semibold text-white">
                      Time
                    </th>
                    <th scope="col" className="py-3.5 pr-4 pl-3 sm:pr-6">
                      <span className="sr-only">Upgrade</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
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
                      <tr key={key} className="align-top">
                        <td className="py-4 pr-3 pl-4 text-sm sm:pl-6">
                          <div className="font-medium text-white">{def.name}</div>
                          <div className="mt-1 text-gray-400">{def.description}</div>
                          {!reqsMet && (
                            <div className="mt-2">
                              <Badge tone="yellow">
                                Requires{' '}
                                {Object.entries(def.requirements ?? {})
                                  .map(([k, l]) => `${BUILDINGS[k].name} ${l}`)
                                  .join(', ')}
                              </Badge>
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-4 font-mono text-sm whitespace-nowrap text-gray-300">
                          {level}
                          {queuedTarget[key] ? <span className="text-indigo-400"> → {queuedTarget[key]}</span> : null}
                        </td>
                        <td className="px-3 py-4 font-mono text-xs/5 whitespace-nowrap text-gray-400">
                          {cost
                            ? RESOURCES.map((r) => (
                                <div key={r}>
                                  {RESOURCE_LABELS[r]} <span className="text-gray-300">{cost[r].toLocaleString()}</span>
                                </div>
                              ))
                            : 'Max level'}
                        </td>
                        <td className="px-3 py-4 font-mono text-xs whitespace-nowrap text-gray-400">
                          {maxed ? '—' : formatDuration(duration)}
                        </td>
                        <td className="py-4 pr-4 pl-3 text-right sm:pr-6">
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
            </div>
          </Card>

          <aside className="flex flex-col gap-8">
            <Card title={`Build queue (${buildEvents.length}/${WORLD_CONFIG.buildQueueLimit})`}>
              {buildEvents.length === 0 && <EmptyState>Idle</EmptyState>}
              <ul role="list" className="-my-2 divide-y divide-white/5">
                {buildEvents.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-x-4 py-3 text-sm">
                    <span className="font-medium text-white">
                      {BUILDINGS[e.payload.building_key as string]?.name}{' '}
                      <span className="font-mono text-indigo-400">→ {String(e.payload.target_level)}</span>
                    </span>
                    <span className="text-gray-300">
                      <Countdown to={e.execute_at} />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>

            <Card title="Garrison">
              <dl className="divide-y divide-white/5">
                {UNIT_ORDER.map((key) => (
                  <div key={key} className="flex justify-between gap-x-4 py-2 text-sm">
                    <dt className="text-gray-400">{UNITS[key].name}</dt>
                    <dd className="font-mono font-medium text-white">{(units[key] ?? 0).toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 border-t border-white/10 pt-4">
                {UNIT_ORDER.map((key) => {
                  const unit = UNITS[key];
                  const facilityLevel = levels[unit.buildingKey] ?? 0;
                  if (facilityLevel < 1) {
                    return (
                      <EmptyState key={key}>
                        Build the {BUILDINGS[unit.buildingKey].name} to recruit {unit.name}.
                      </EmptyState>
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
              </div>
            </Card>

            {recruitEvents.length > 0 && (
              <Card title="Recruitment">
                <ul role="list" className="-my-2 divide-y divide-white/5">
                  {recruitEvents.map((e) => {
                    const remaining = Number(e.payload.remaining_count);
                    const unitSeconds = Number(e.payload.unit_seconds);
                    const finishAt = new Date(new Date(e.execute_at).getTime() + (remaining - 1) * unitSeconds * 1000);
                    return (
                      <li key={e.id} className="flex flex-col gap-1 py-3 text-sm">
                        <span className="font-medium text-white">
                          {remaining} × {UNITS[e.payload.unit_key as string]?.name ?? 'unit'}
                        </span>
                        <span className="text-xs text-gray-400">
                          next <Countdown to={e.execute_at} /> · all{' '}
                          <Countdown to={finishAt.toISOString()} refreshOnDone={false} />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}

            <Card title="Troop movements">
              {marchEvents.length === 0 && <EmptyState>None</EmptyState>}
              <ul role="list" className="-my-2 divide-y divide-white/5">
                {marchEvents.map((e) => {
                  const target = e.payload.target as { name: string; x: number; y: number } | undefined;
                  const attacking = e.event_type === 'ARMY_ARRIVE';
                  const unitsOut = Object.entries((e.payload.units as Record<string, number>) ?? {})
                    .map(([k, n]) => `${n} ${UNITS[k]?.name ?? k}`)
                    .join(', ');
                  return (
                    <li key={e.id} className="flex justify-between gap-x-4 py-3 text-sm">
                      <div className="min-w-0">
                        <div className="flex items-center gap-x-2">
                          <Badge tone={attacking ? 'red' : 'green'} dot>
                            {attacking ? 'Attack' : 'Return'}
                          </Badge>
                          <span className="truncate text-white">
                            {target?.name} <span className="font-mono text-gray-400">({target?.x}|{target?.y})</span>
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">{unitsOut}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="text-gray-300">
                          <Countdown to={e.execute_at} />
                        </span>
                        <p className="mt-1 text-xs text-gray-500">{attacking ? 'until attack' : 'until home'}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}

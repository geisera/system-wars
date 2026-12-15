import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { OutpostHud } from '@/components/outpost-hud';
import { Countdown } from '@/components/countdown';
import { UpgradeButton } from '@/components/upgrade-button';
import { RecruitForm } from '@/components/recruit-form';
import { Badge, Card, EmptyState, cx, link } from '@/components/ui';
import type { LoadedOutpost } from '@/lib/game/outpost';
import { loadOutpost } from '@/lib/game/outpost';
import {
  BUILDINGS,
  BUILDING_ORDER,
  RESOURCES,
  RESOURCE_LABELS,
  UNITS,
  WORLD_CONFIG,
} from '@/game/config/entities';
import { BONUSES, getBonus, getProductionMultiplier } from '@/game/config/bonuses';
import {
  formatDuration,
  getBerthingCapacity,
  getBuildDurationSeconds,
  getBuildingPopDelta,
  getBuildingUpgradeCost,
  getHourlyProduction,
  getStorageCapacity,
  getUnitTrainSeconds,
  getWallDefense,
  meetsRequirements,
} from '@/game/math/formulas';
import {
  PRODUCTION_FACILITIES,
  getCommandBunkerTimeFactor,
  getFacilityEffect,
  getUnitsForFacility,
} from '@/game/math/facility-effects';

const UPGRADE_PATH_ROWS = 5;

export default function FacilityPage({ params }: PageProps<'/outpost/[id]/facility/[key]'>) {
  return (
    <Suspense
      fallback={
        <p className="mx-auto max-w-7xl px-4 py-8 text-sm/6 text-gray-500 sm:px-6 lg:px-8">Loading facility telemetry…</p>
      }
    >
      <FacilityView params={params} />
    </Suspense>
  );
}

async function FacilityView({ params }: { params: Promise<{ id: string; key: string }> }) {
  const { id, key } = await params;
  const def = BUILDINGS[key];
  if (!def) notFound();

  const outpost = await loadOutpost(id);
  const { village, levels, economy, buildEvents, queuedTarget, berthingUsed } = outpost;

  const level = levels[key] ?? 0;
  const queued = queuedTarget[key] ?? 0;
  const target = Math.max(level, queued) + 1;
  const maxed = target > def.maxLevel;
  const reqsMet = meetsRequirements(key, levels);
  const buildQueueFull = buildEvents.length >= WORLD_CONFIG.buildQueueLimit;
  const bunkerLevel = levels.command_bunker ?? 0;

  const cost = maxed ? null : getBuildingUpgradeCost(key, target);
  const duration = maxed ? 0 : getBuildDurationSeconds(key, target, bunkerLevel, economy.buildSpeedMultiplier);
  const popDelta = maxed ? 0 : getBuildingPopDelta(key, target);
  const effectNow = getFacilityEffect(key, level, village.bonus_type);
  const effectNext = maxed ? null : getFacilityEffect(key, target, village.bonus_type);

  const facilityEvents = key === 'command_bunker' ? buildEvents : buildEvents.filter((e) => e.payload.building_key === key);

  const pathLevels = Array.from({ length: UPGRADE_PATH_ROWS }, (_, i) => target + i).filter((l) => l <= def.maxLevel);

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
        <nav aria-label="Breadcrumb" className="flex">
          <ol role="list" className="flex items-center space-x-3 text-sm font-medium">
            <li>
              <Link href={`/outpost/${village.id}`} className="text-gray-400 hover:text-gray-200">
                {village.name}
              </Link>
            </li>
            <li className="flex items-center gap-x-3">
              <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-5 shrink-0 text-gray-600">
                <path
                  fillRule="evenodd"
                  d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
                  clipRule="evenodd"
                />
              </svg>
              <span aria-current="page" className="text-gray-200">
                {def.name}
              </span>
            </li>
          </ol>
        </nav>

        <header className="mt-4 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="min-w-0">
            <h1 className="text-2xl/7 font-bold text-white sm:truncate sm:text-3xl sm:tracking-tight">{def.name}</h1>
            <p className="mt-2 text-sm/6 text-gray-400">{def.description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge tone="indigo">
                Level {level} / {def.maxLevel}
              </Badge>
              {queued > 0 && (
                <Badge tone="cyan" dot>
                  Upgrading to {queued}
                </Badge>
              )}
              {!reqsMet && (
                <Badge tone="yellow">
                  Requires{' '}
                  {Object.entries(def.requirements ?? {})
                    .map(([k, l]) => `${BUILDINGS[k].name} ${l}`)
                    .join(', ')}
                </Badge>
              )}
              {effectNow && (
                <Badge tone="gray">
                  {effectNow.label}: {effectNow.display}
                </Badge>
              )}
            </div>
          </div>
        </header>

        <nav aria-label="Facilities" className="mt-6 flex flex-wrap gap-2">
          {BUILDING_ORDER.map((k) => (
            <Link
              key={k}
              href={`/outpost/${village.id}/facility/${k}`}
              aria-current={k === key ? 'page' : undefined}
              className={cx(
                k === key ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white',
                'rounded-md px-3 py-2 text-sm font-medium'
              )}
            >
              {BUILDINGS[k].name} <span className="font-mono text-xs text-gray-500">{levels[k] ?? 0}</span>
            </Link>
          ))}
        </nav>

        <div className="mt-8 grid gap-8 lg:grid-cols-[2fr_1fr]">
          <div className="flex flex-col gap-8">
            <FacilityDetails facilityKey={key} outpost={outpost} />

            <Card title="Upgrade path" bodyClassName="p-0 sm:p-0">
              {pathLevels.length === 0 ? (
                <div className="px-4 py-4 sm:px-6">
                  <EmptyState>Maximum level reached.</EmptyState>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-white/10">
                    <thead>
                      <tr>
                        <Th first>Level</Th>
                        <Th>Cost</Th>
                        <Th>Berthing</Th>
                        <Th>Time</Th>
                        <Th last>{effectNow?.label ?? 'Effect'}</Th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {pathLevels.map((l) => {
                        const c = getBuildingUpgradeCost(key, l);
                        const effect = getFacilityEffect(key, l, village.bonus_type);
                        return (
                          <tr key={l} className="align-top">
                            <td className="py-4 pr-3 pl-4 font-mono text-sm text-white sm:pl-6">{l}</td>
                            <td className="px-3 py-4 font-mono text-xs/5 whitespace-nowrap text-gray-400">
                              {RESOURCES.map((r) => (
                                <div key={r}>
                                  {RESOURCE_LABELS[r]} <span className="text-gray-300">{c[r].toLocaleString()}</span>
                                </div>
                              ))}
                            </td>
                            <td className="px-3 py-4 font-mono text-xs whitespace-nowrap text-gray-400">
                              +{getBuildingPopDelta(key, l)}
                            </td>
                            <td className="px-3 py-4 font-mono text-xs whitespace-nowrap text-gray-400">
                              {formatDuration(
                                getBuildDurationSeconds(key, l, bunkerLevel, economy.buildSpeedMultiplier)
                              )}
                            </td>
                            <td className="py-4 pr-4 pl-3 font-mono text-xs whitespace-nowrap text-gray-300 sm:pr-6">
                              {effect?.display ?? '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <aside className="flex flex-col gap-8">
            <Card
              title={maxed ? 'Fully upgraded' : level === 0 && queued === 0 ? 'Construct' : `Upgrade to level ${target}`}
            >
              {maxed ? (
                <EmptyState>
                  {def.name} is at its maximum level of {def.maxLevel}.
                </EmptyState>
              ) : (
                <>
                  <dl className="divide-y divide-white/5">
                    {RESOURCES.map((r) => (
                      <Row
                        key={r}
                        label={RESOURCE_LABELS[r]}
                        value={cost![r].toLocaleString()}
                        tone={village.resources[r] >= cost![r] ? 'normal' : 'warn'}
                      />
                    ))}
                    <Row label="Berthing" value={`+${popDelta}`} />
                    <Row label="Build time" value={formatDuration(duration)} />
                    {effectNow && effectNext && (
                      <Row label={effectNow.label} value={`${effectNow.display} → ${effectNext.display}`} />
                    )}
                  </dl>
                  <div className="mt-4 flex justify-end">
                    <UpgradeButton
                      villageId={village.id}
                      buildingKey={key}
                      label={level === 0 && queued === 0 ? 'Build' : `Upgrade to ${target}`}
                      disabled={!reqsMet || buildQueueFull}
                    />
                  </div>
                  {buildQueueFull && (
                    <p className="mt-2 text-right text-xs text-gray-500">
                      Build queue full ({buildEvents.length}/{WORLD_CONFIG.buildQueueLimit})
                    </p>
                  )}
                </>
              )}
            </Card>

            <Card
              title={
                key === 'command_bunker'
                  ? `Build queue (${buildEvents.length}/${WORLD_CONFIG.buildQueueLimit})`
                  : 'Construction'
              }
            >
              {facilityEvents.length === 0 && <EmptyState>Idle</EmptyState>}
              <ul role="list" className="-my-2 divide-y divide-white/5">
                {facilityEvents.map((e) => (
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
          </aside>
        </div>
      </div>
    </div>
  );
}

function FacilityDetails({ facilityKey, outpost }: { facilityKey: string; outpost: LoadedOutpost }) {
  const { village, levels, units, economy, recruitEvents, berthing, berthingUsed, buildEvents, queuedTarget } = outpost;
  const level = levels[facilityKey] ?? 0;
  const next = level + 1;
  const def = BUILDINGS[facilityKey];
  const hasNext = next <= def.maxLevel;
  const bonus = getBonus(village.bonus_type);
  const bonusDef = village.bonus_type ? BONUSES[village.bonus_type] : null;

  const resource = PRODUCTION_FACILITIES[facilityKey];
  if (resource) {
    const multiplier = getProductionMultiplier(village.bonus_type, resource);
    const now = getHourlyProduction(level, multiplier);
    const after = getHourlyProduction(next, multiplier);
    const stock = village.resources[resource];
    const fullAt =
      now > 0 && stock < economy.storageCap
        ? new Date(
            new Date(village.last_updated_at).getTime() + ((economy.storageCap - stock) / now) * 3_600_000
          ).toISOString()
        : null;
    return (
      <Card title={`${RESOURCE_LABELS[resource]} output`}>
        <dl className="divide-y divide-white/5">
          <Row label="Current output" value={`${fmt(now)}/h`} />
          {hasNext && <Row label={`Output at level ${next}`} value={`${fmt(after)}/h (+${fmt(after - now)})`} />}
          <Row label="Output per day" value={fmt(now * 24)} />
          <Row
            label="Anomaly modifier"
            value={multiplier !== 1 ? `×${multiplier} (${bonusDef?.name})` : 'None'}
          />
          <Row label="Storage capacity" value={economy.storageCap.toLocaleString()} />
          <Row
            label="Storage full in"
            value={fullAt ? <Countdown to={fullAt} refreshOnDone={false} doneLabel="Full" /> : 'Full'}
          />
        </dl>
      </Card>
    );
  }

  switch (facilityKey) {
    case 'storage_vault': {
      const after = getStorageCapacity(next, bonus.storageMultiplier);
      return (
        <>
          <Card title="Capacity">
            <dl className="divide-y divide-white/5">
              <Row label="Capacity per resource" value={economy.storageCap.toLocaleString()} />
              {hasNext && (
                <Row
                  label={`Capacity at level ${next}`}
                  value={`${after.toLocaleString()} (+${(after - economy.storageCap).toLocaleString()})`}
                />
              )}
              {bonus.storageMultiplier !== 1 && (
                <Row label="Anomaly modifier" value={`×${bonus.storageMultiplier} (${bonusDef?.name})`} />
              )}
            </dl>
          </Card>
          <Card title="Stockpile">
            <dl className="divide-y divide-white/5">
              {RESOURCES.map((r) => {
                const rate = economy.hourlyRates[r];
                const stock = village.resources[r];
                const fullAt =
                  rate > 0 && stock < economy.storageCap
                    ? new Date(
                        new Date(village.last_updated_at).getTime() + ((economy.storageCap - stock) / rate) * 3_600_000
                      ).toISOString()
                    : null;
                return (
                  <Row
                    key={r}
                    label={`${RESOURCE_LABELS[r]} · +${fmt(rate)}/h`}
                    value={
                      fullAt ? (
                        <>
                          full in <Countdown to={fullAt} refreshOnDone={false} doneLabel="now" />
                        </>
                      ) : (
                        'Full'
                      )
                    }
                  />
                );
              })}
            </dl>
          </Card>
        </>
      );
    }
    case 'habitation_module': {
      const after = getBerthingCapacity(next, bonus.berthingMultiplier);
      return (
        <>
          <Card title="Berthing capacity">
            <dl className="divide-y divide-white/5">
              <Row label="Capacity" value={economy.berthingCap.toLocaleString()} />
              {hasNext && (
                <Row
                  label={`Capacity at level ${next}`}
                  value={`${after.toLocaleString()} (+${(after - economy.berthingCap).toLocaleString()})`}
                />
              )}
              {bonus.berthingMultiplier !== 1 && (
                <Row label="Anomaly modifier" value={`×${bonus.berthingMultiplier} (${bonusDef?.name})`} />
              )}
            </dl>
          </Card>
          <Card title="Berthing allocation">
            <dl className="divide-y divide-white/5">
              <Row label="Facility crews" value={berthing.facilities.toLocaleString()} />
              <Row label="Garrisoned troops" value={berthing.garrison.toLocaleString()} />
              <Row label="In training" value={berthing.training.toLocaleString()} />
              <Row label="Deployed" value={berthing.deployed.toLocaleString()} />
              <Row
                label="Free"
                value={Math.max(0, economy.berthingCap - berthingUsed).toLocaleString()}
                tone={berthingUsed >= economy.berthingCap ? 'warn' : 'normal'}
              />
            </dl>
          </Card>
        </>
      );
    }
    case 'command_bunker': {
      const factorNow = getCommandBunkerTimeFactor(level);
      const factorNext = getCommandBunkerTimeFactor(next);
      return (
        <Card title="Build time reduction" bodyClassName="p-0 sm:p-0">
          <dl className="divide-y divide-white/5 px-4 py-2 sm:px-6">
            <Row label="Build time multiplier" value={`×${factorNow.toFixed(3)}`} />
            {hasNext && <Row label={`Multiplier at level ${next}`} value={`×${factorNext.toFixed(3)}`} />}
            {bonus.buildSpeedMultiplier !== 1 && (
              <Row label="Anomaly build speed" value={`×${bonus.buildSpeedMultiplier} (${bonusDef?.name})`} />
            )}
          </dl>
          <div className="overflow-x-auto border-t border-white/10">
            <table className="min-w-full divide-y divide-white/10">
              <thead>
                <tr>
                  <Th first>Next facility upgrade</Th>
                  <Th>Time now</Th>
                  <Th last>{hasNext ? `With bunker ${next}` : 'Max bunker'}</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {BUILDING_ORDER.map((k) => {
                  const t = Math.max(levels[k] ?? 0, queuedTarget[k] ?? 0) + 1;
                  if (t > BUILDINGS[k].maxLevel) return null;
                  return (
                    <tr key={k}>
                      <td className="py-3 pr-3 pl-4 text-sm sm:pl-6">
                        <Link href={`/outpost/${village.id}/facility/${k}`} className={link}>
                          {BUILDINGS[k].name}
                        </Link>{' '}
                        <span className="font-mono text-xs text-gray-500">→ {t}</span>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs whitespace-nowrap text-gray-300">
                        {formatDuration(getBuildDurationSeconds(k, t, level, economy.buildSpeedMultiplier))}
                      </td>
                      <td className="py-3 pr-4 pl-3 font-mono text-xs whitespace-nowrap text-gray-400 sm:pr-6">
                        {hasNext
                          ? formatDuration(getBuildDurationSeconds(k, t, next, economy.buildSpeedMultiplier))
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-white/10 px-4 py-3 text-xs text-gray-500 sm:px-6">
            Build queue {buildEvents.length}/{WORLD_CONFIG.buildQueueLimit}
          </p>
        </Card>
      );
    }
    case 'perimeter_fortifications': {
      const wallNow = getWallDefense(level);
      const wallNext = getWallDefense(next);
      const unitDefense = { infantry: 0, armor: 0 };
      for (const [k, count] of Object.entries(units)) {
        const u = UNITS[k];
        if (!u || count <= 0) continue;
        unitDefense.infantry += u.defense.infantry * count;
        unitDefense.armor += u.defense.armor * count;
      }
      const total = (wall: { flat: number; multiplier: number }, cls: 'infantry' | 'armor') =>
        (wall.flat + unitDefense[cls]) * wall.multiplier;
      return (
        <Card title="Defense">
          <dl className="divide-y divide-white/5">
            <Row label="Flat base defense" value={wallNow.flat.toLocaleString()} />
            <Row label="Troop defense multiplier" value={`×${wallNow.multiplier.toFixed(3)}`} />
            {hasNext && (
              <Row
                label={`At level ${next}`}
                value={`${wallNext.flat.toLocaleString()} base · ×${wallNext.multiplier.toFixed(3)}`}
              />
            )}
            <Row
              label="Garrison defense vs infantry"
              value={`${fmt(total(wallNow, 'infantry'))}${hasNext ? ` → ${fmt(total(wallNext, 'infantry'))}` : ''}`}
            />
            <Row
              label="Garrison defense vs armor"
              value={`${fmt(total(wallNow, 'armor'))}${hasNext ? ` → ${fmt(total(wallNext, 'armor'))}` : ''}`}
            />
          </dl>
          <p className="mt-3 text-xs text-gray-500">
            Before luck (±25%) and morale. Garrison defense counts troops currently stationed here.
          </p>
        </Card>
      );
    }
  }

  const unitKeys = getUnitsForFacility(facilityKey);
  if (unitKeys.length === 0) return null;
  return (
    <>
      {unitKeys.map((unitKey) => {
        const unit = UNITS[unitKey];
        const trainNow = level > 0 ? getUnitTrainSeconds(unitKey, level, economy.recruitSpeedMultiplier) : null;
        const trainNext = hasNext ? getUnitTrainSeconds(unitKey, next, economy.recruitSpeedMultiplier) : null;
        const maxByRes = Math.min(...RESOURCES.map((r) => Math.floor(village.resources[r] / unit.cost[r])));
        const maxByPop = Math.floor((economy.berthingCap - berthingUsed) / unit.popCost);
        return (
          <Card key={unitKey} title={unit.name} description={`Stationed: ${(units[unitKey] ?? 0).toLocaleString()}`}>
            <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
              <Stat label="Attack" value={unit.attack} />
              <Stat label="Defense vs infantry" value={unit.defense.infantry} />
              <Stat label="Defense vs armor" value={unit.defense.armor} />
              <Stat label="Speed" value={`${unit.speedMinutesPerField} min/field`} />
              <Stat label="Carry" value={unit.carryCapacity} />
              <Stat label="Berthing" value={unit.popCost} />
              <Stat
                label="Cost"
                value={RESOURCES.map((r) => `${RESOURCE_LABELS[r]} ${unit.cost[r]}`).join(' · ')}
                wide
              />
              <Stat
                label="Training time"
                value={`${trainNow !== null ? formatDuration(trainNow) : '—'}${
                  trainNext !== null ? ` → ${formatDuration(trainNext)} at level ${next}` : ''
                }`}
                wide
              />
            </dl>
            <div className="mt-4 border-t border-white/10 pt-4">
              {trainNow === null ? (
                <EmptyState>
                  Build the {def.name} to recruit {unit.name}.
                </EmptyState>
              ) : (
                <RecruitForm
                  villageId={village.id}
                  unitKey={unitKey}
                  unitSeconds={trainNow}
                  maxAffordable={Math.max(0, Math.min(maxByRes, maxByPop))}
                />
              )}
            </div>
          </Card>
        );
      })}
      <Card title={`Recruitment queue (${recruitEvents.length}/${WORLD_CONFIG.recruitQueueLimit})`}>
        {recruitEvents.length === 0 && <EmptyState>Idle</EmptyState>}
        <ul role="list" className="-my-2 divide-y divide-white/5">
          {recruitEvents.map((e) => {
            const remaining = Number(e.payload.remaining_count);
            const unitSeconds = Number(e.payload.unit_seconds);
            const finishAt = new Date(new Date(e.execute_at).getTime() + (remaining - 1) * unitSeconds * 1000);
            return (
              <li key={e.id} className="flex items-center justify-between gap-x-4 py-3 text-sm">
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
    </>
  );
}

function fmt(n: number) {
  return Math.floor(n).toLocaleString();
}

function Row({ label, value, tone = 'normal' }: { label: string; value: React.ReactNode; tone?: 'normal' | 'warn' }) {
  return (
    <div className="flex justify-between gap-x-4 py-2 text-sm">
      <dt className="text-gray-400">{label}</dt>
      <dd className={cx('text-right font-mono font-medium', tone === 'warn' ? 'text-red-400' : 'text-white')}>{value}</dd>
    </div>
  );
}

function Stat({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cx('border-t border-white/5 py-2', wide && 'col-span-2 sm:col-span-3')}>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="mt-0.5 font-mono text-sm text-white">{value}</dd>
    </div>
  );
}

function Th({ children, first, last }: { children: React.ReactNode; first?: boolean; last?: boolean }) {
  return (
    <th
      scope="col"
      className={cx(
        'py-3.5 text-left text-sm font-semibold text-white',
        first ? 'pr-3 pl-4 sm:pl-6' : last ? 'pr-4 pl-3 sm:pr-6' : 'px-3'
      )}
    >
      {children}
    </th>
  );
}

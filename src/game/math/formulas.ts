import {
  BUILDINGS,
  COMBAT_CONFIG,
  RESOURCES,
  ResourceBag,
  UNITS,
  WORLD_CONFIG,
} from '../config/entities';
import { getBonus, getProductionMultiplier } from '../config/bonuses';

/**
 * Deterministic game math shared by the UI (previews) and mirrored by the
 * PL/pgSQL helpers in `supabase/migrations/20260101000002_rpc_and_event_loop.sql`.
 * The database is authoritative; these functions must produce the same numbers.
 */

export function getBuildingUpgradeCost(buildingKey: string, targetLevel: number): ResourceBag {
  const def = BUILDINGS[buildingKey];
  const cost = {} as ResourceBag;
  for (const res of RESOURCES) {
    cost[res] = Math.round(def.baseCost[res] * Math.pow(def.costFactor[res], targetLevel - 1));
  }
  return cost;
}

/** Cumulative Berthing consumed by a facility at `level`. */
export function getBuildingPopTotal(buildingKey: string, level: number): number {
  const def = BUILDINGS[buildingKey];
  if (def.basePop === 0 || level <= 0) return 0;
  return Math.round(def.basePop * Math.pow(def.popFactor, level - 1));
}

export function getBuildingPopDelta(buildingKey: string, targetLevel: number): number {
  const def = BUILDINGS[buildingKey];
  if (def.basePop === 0) return 0;
  const totalAtTarget = Math.round(def.basePop * Math.pow(def.popFactor, targetLevel - 1));
  const totalAtPrev =
    targetLevel <= 1 ? 0 : Math.round(def.basePop * Math.pow(def.popFactor, targetLevel - 2));
  return Math.max(0, totalAtTarget - totalAtPrev);
}

export function getBuildDurationSeconds(
  buildingKey: string,
  targetLevel: number,
  commandBunkerLevel: number,
  bonusBuildMultiplier = 1.0
): number {
  const def = BUILDINGS[buildingKey];
  const baseLevelDuration =
    targetLevel <= 2
      ? def.baseBuildSeconds * 1.18 * Math.pow(def.buildTimeFactor, -13)
      : def.baseBuildSeconds *
        1.18 *
        Math.pow(def.buildTimeFactor, targetLevel - 1 - 14 / (targetLevel - 1));

  const hqFactor = Math.pow(1.05, -commandBunkerLevel);
  return Math.max(
    1,
    Math.round((baseLevelDuration * hqFactor) / (WORLD_CONFIG.worldSpeed * bonusBuildMultiplier))
  );
}

export function getHourlyProduction(level: number, bonusMultiplier = 1.0): number {
  if (level <= 0) return 5 * WORLD_CONFIG.worldSpeed * bonusMultiplier;
  return 30 * Math.pow(1.163118, level - 1) * WORLD_CONFIG.worldSpeed * bonusMultiplier;
}

export function getStorageCapacity(vaultLevel: number, bonusMultiplier = 1.0): number {
  if (vaultLevel <= 0) return 1000;
  return Math.round(1000 * Math.pow(1.2294934, vaultLevel - 1) * bonusMultiplier);
}

export function getBerthingCapacity(habLevel: number, bonusMultiplier = 1.0): number {
  if (habLevel <= 0) return 240;
  return Math.round(240 * Math.pow(1.172103, habLevel - 1) * bonusMultiplier);
}

export function getTravelDurationMs(
  origin: { x: number; y: number },
  target: { x: number; y: number },
  slowestUnitMinutesPerField: number
): number {
  const distance = Math.hypot(target.x - origin.x, target.y - origin.y);
  const minutes =
    (distance * slowestUnitMinutesPerField) / (WORLD_CONFIG.worldSpeed * WORLD_CONFIG.unitSpeed);
  return Math.max(1000, Math.round(minutes * 60 * 1000));
}

/** Seconds to train one unit at the given recruitment facility level. */
export function getUnitTrainSeconds(
  unitKey: string,
  facilityLevel: number,
  bonusRecruitMultiplier = 1.0
): number {
  const def = UNITS[unitKey];
  const levelFactor = Math.pow(1.06, -(Math.max(1, facilityLevel) - 1));
  return Math.max(
    1,
    Math.round((def.baseTrainSeconds * levelFactor) / (WORLD_CONFIG.worldSpeed * bonusRecruitMultiplier))
  );
}

export function getSlowestUnitSpeed(units: Record<string, number>): number {
  let slowest = 0;
  for (const [key, count] of Object.entries(units)) {
    if (count > 0 && UNITS[key]) slowest = Math.max(slowest, UNITS[key].speedMinutesPerField);
  }
  return slowest;
}

export function getLevels(rows: { building_key: string; level: number }[] | null | undefined) {
  const levels: Record<string, number> = {};
  for (const key of Object.keys(BUILDINGS)) levels[key] = 0;
  for (const row of rows ?? []) levels[row.building_key] = row.level;
  return levels;
}

/** Aggregate economy snapshot for an outpost (rates, caps, berthing). */
export function getOutpostEconomy(levels: Record<string, number>, bonusType: string | null) {
  const bonus = getBonus(bonusType);
  const hourlyRates: ResourceBag = {
    compute: getHourlyProduction(levels.compute_array ?? 0, getProductionMultiplier(bonusType, 'compute')),
    hyperite: getHourlyProduction(
      levels.hyperite_extractor ?? 0,
      getProductionMultiplier(bonusType, 'hyperite')
    ),
    duranium: getHourlyProduction(
      levels.duranium_foundry ?? 0,
      getProductionMultiplier(bonusType, 'duranium')
    ),
  };
  const buildingPop = Object.keys(BUILDINGS).reduce(
    (sum, key) => sum + getBuildingPopTotal(key, levels[key] ?? 0),
    0
  );
  return {
    hourlyRates,
    storageCap: getStorageCapacity(levels.storage_vault ?? 0, bonus.storageMultiplier),
    berthingCap: getBerthingCapacity(levels.habitation_module ?? 0, bonus.berthingMultiplier),
    buildingPop,
    buildSpeedMultiplier: bonus.buildSpeedMultiplier,
    recruitSpeedMultiplier: bonus.recruitSpeedMultiplier,
  };
}

export function meetsRequirements(buildingKey: string, levels: Record<string, number>) {
  const reqs = BUILDINGS[buildingKey].requirements ?? {};
  return Object.entries(reqs).every(([key, lvl]) => (levels[key] ?? 0) >= lvl);
}

/** Morale applied to attacker strength; neutral targets always yield 1.0. */
export function getMorale(attackerPoints: number, defenderPoints: number | null): number {
  if (defenderPoints === null || attackerPoints <= 0) return 1;
  return Math.min(
    1,
    Math.max(
      COMBAT_CONFIG.moraleFloor,
      (COMBAT_CONFIG.moraleFactor * defenderPoints) / attackerPoints + COMBAT_CONFIG.moraleFloor
    )
  );
}

export function getWallDefense(wallLevel: number) {
  return {
    flat: COMBAT_CONFIG.wallBaseDefense + COMBAT_CONFIG.wallDefensePerLevel * wallLevel,
    multiplier: Math.pow(COMBAT_CONFIG.wallMultiplierBase, wallLevel),
  };
}

export interface CombatInput {
  attackers: Record<string, number>;
  defenders: Record<string, number>;
  wallLevel: number;
  /** Luck in [-luckRange, +luckRange]. */
  luck: number;
  morale: number;
}

export interface CombatResult {
  attackerWins: boolean;
  attackPower: number;
  defensePower: number;
  lossRatio: number;
  attackerSurvivors: Record<string, number>;
  defenderSurvivors: Record<string, number>;
}

/**
 * Deterministic combat resolution (given luck). Mirrors `resolve_combat` in Postgres:
 * the stronger side wins, the loser is wiped out, and the winner loses
 * (loser / winner) ^ 1.5 of every unit stack (attacker always keeps at least one unit).
 */
export function resolveCombat(input: CombatInput): CombatResult {
  let attackPower = 0;
  const classPower: Record<string, number> = { infantry: 0, armor: 0 };
  for (const [key, count] of Object.entries(input.attackers)) {
    const def = UNITS[key];
    if (!def || count <= 0) continue;
    attackPower += def.attack * count;
    classPower[def.unitClass] += def.attack * count;
  }
  const rawAttack = attackPower;
  attackPower = rawAttack * (1 + input.luck) * input.morale;

  let unitDefense = 0;
  for (const [key, count] of Object.entries(input.defenders)) {
    const def = UNITS[key];
    if (!def || count <= 0) continue;
    const perUnit =
      rawAttack > 0
        ? (def.defense.infantry * classPower.infantry + def.defense.armor * classPower.armor) / rawAttack
        : def.defense.infantry;
    unitDefense += perUnit * count;
  }
  const wall = getWallDefense(input.wallLevel);
  const defensePower = (wall.flat + unitDefense) * wall.multiplier;

  const attackerWins = attackPower > defensePower;
  const lossRatio = attackerWins
    ? Math.pow(defensePower / attackPower, COMBAT_CONFIG.lossExponent)
    : defensePower > 0
      ? Math.pow(attackPower / defensePower, COMBAT_CONFIG.lossExponent)
      : 0;

  const attackerSurvivors: Record<string, number> = {};
  const defenderSurvivors: Record<string, number> = {};
  if (attackerWins) {
    let total = 0;
    for (const [key, count] of Object.entries(input.attackers)) {
      attackerSurvivors[key] = Math.max(0, count - Math.round(count * lossRatio));
      total += attackerSurvivors[key];
    }
    if (total === 0) {
      const firstKey = Object.keys(input.attackers).find((k) => input.attackers[k] > 0);
      if (firstKey) attackerSurvivors[firstKey] = 1;
    }
    for (const key of Object.keys(input.defenders)) defenderSurvivors[key] = 0;
  } else {
    for (const key of Object.keys(input.attackers)) attackerSurvivors[key] = 0;
    for (const [key, count] of Object.entries(input.defenders)) {
      defenderSurvivors[key] = Math.max(0, count - Math.round(count * lossRatio));
    }
  }

  return { attackerWins, attackPower, defensePower, lossRatio, attackerSurvivors, defenderSurvivors };
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function sectorName(x: number, y: number): string {
  const sx = Math.floor(x / WORLD_CONFIG.sectorSize);
  const sy = Math.floor(y / WORLD_CONFIG.sectorSize);
  return `K${sy}${sx}`;
}

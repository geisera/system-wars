import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILDINGS, UNITS } from '../config/entities';
import { CONFIG_MIGRATION_PATH, renderConfigSql } from '../config/sql';
import {
  getBerthingCapacity,
  getBuildDurationSeconds,
  getBuildingPopDelta,
  getBuildingUpgradeCost,
  getHourlyProduction,
  getMorale,
  getStorageCapacity,
  getTravelDurationMs,
  getUnitTrainSeconds,
  resolveCombat,
} from './formulas';

describe('building economy', () => {
  it('cost grows geometrically from base cost', () => {
    expect(getBuildingUpgradeCost('command_bunker', 1)).toEqual({ compute: 90, hyperite: 80, duranium: 70 });
    expect(getBuildingUpgradeCost('command_bunker', 2)).toEqual({ compute: 113, hyperite: 102, duranium: 88 });
  });

  it('pop cost is the cumulative delta', () => {
    expect(getBuildingPopDelta('command_bunker', 1)).toBe(5);
    expect(getBuildingPopDelta('command_bunker', 2)).toBe(1);
    expect(getBuildingPopDelta('storage_vault', 5)).toBe(0);
  });

  it('build duration uses the flat early-level formula and Command Bunker discount', () => {
    const l1 = getBuildDurationSeconds('command_bunker', 1, 0);
    expect(l1).toBe(getBuildDurationSeconds('command_bunker', 2, 0));
    expect(l1).toBe(Math.round(900 * 1.18 * Math.pow(1.2, -13)));
    expect(getBuildDurationSeconds('command_bunker', 10, 10)).toBeLessThan(getBuildDurationSeconds('command_bunker', 10, 0));
    expect(getBuildDurationSeconds('compute_array', 5, 1, 1.2)).toBeLessThan(getBuildDurationSeconds('compute_array', 5, 1));
  });

  it('production, storage and berthing', () => {
    expect(getHourlyProduction(0)).toBe(5);
    expect(getHourlyProduction(1)).toBe(30);
    expect(getStorageCapacity(0)).toBe(1000);
    expect(getStorageCapacity(1)).toBe(1000);
    expect(getStorageCapacity(30)).toBe(Math.round(1000 * Math.pow(1.2294934, 29)));
    expect(getBerthingCapacity(1)).toBe(240);
  });
});

describe('military', () => {
  it('travel time = distance x minutes per field', () => {
    expect(getTravelDurationMs({ x: 500, y: 500 }, { x: 503, y: 504 }, 14)).toBe(5 * 14 * 60_000);
    expect(getTravelDurationMs({ x: 1, y: 1 }, { x: 1, y: 1 }, 14)).toBe(1000);
  });

  it('train time shrinks with facility level', () => {
    expect(getUnitTrainSeconds('mobile_infantry', 1)).toBe(180);
    expect(getUnitTrainSeconds('mobile_infantry', 10)).toBeLessThan(180);
  });

  it('morale only applies between players', () => {
    expect(getMorale(1000, null)).toBe(1);
    expect(getMorale(1000, 1000)).toBe(1);
    expect(getMorale(10000, 100)).toBeCloseTo(0.33, 2);
  });

  it('winner loses (loser/winner)^1.5 and the loser is wiped out', () => {
    const result = resolveCombat({
      attackers: { mobile_infantry: 100 },
      defenders: { mobile_infantry: 10 },
      wallLevel: 0,
      luck: 0,
      morale: 1,
    });
    const def = (20 + 10 * 20) * 1;
    expect(result.attackerWins).toBe(true);
    expect(result.defensePower).toBeCloseTo(def);
    expect(result.lossRatio).toBeCloseTo(Math.pow(def / 2500, 1.5));
    expect(result.defenderSurvivors.mobile_infantry).toBe(0);
    expect(result.attackerSurvivors.mobile_infantry).toBe(100 - Math.round(100 * result.lossRatio));
  });

  it('defender win wipes the attacker', () => {
    const result = resolveCombat({
      attackers: { mobile_infantry: 1 },
      defenders: { mobile_infantry: 50 },
      wallLevel: 5,
      luck: 0.25,
      morale: 1,
    });
    expect(result.attackerWins).toBe(false);
    expect(result.attackerSurvivors.mobile_infantry).toBe(0);
  });
});

describe('registry', () => {
  it('every unit maps to an existing recruitment facility', () => {
    for (const unit of Object.values(UNITS)) expect(BUILDINGS[unit.buildingKey]).toBeDefined();
  });

  it('requirements reference existing facilities', () => {
    for (const def of Object.values(BUILDINGS)) {
      for (const key of Object.keys(def.requirements ?? {})) expect(BUILDINGS[key]).toBeDefined();
    }
  });

  it('generated config migration is in sync with the registry (run `npm run config:sql`)', () => {
    const onDisk = readFileSync(resolve(__dirname, '../../..', CONFIG_MIGRATION_PATH), 'utf8');
    expect(onDisk).toBe(renderConfigSql());
  });
});

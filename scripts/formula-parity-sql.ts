/**
 * Emits SQL assertions comparing the TypeScript formulas to the PL/pgSQL helpers.
 * Run by scripts/test-db.sh.
 */
import { BUILDINGS, UNITS } from '../src/game/config/entities';
import {
  getBerthingCapacity,
  getBuildDurationSeconds,
  getBuildingPopTotal,
  getBuildingUpgradeCost,
  getHourlyProduction,
  getStorageCapacity,
  getUnitTrainSeconds,
} from '../src/game/math/formulas';

const checks: string[] = [];
const check = (sqlExpr: string, expected: number, tolerance = 0) =>
  checks.push(
    `IF ABS((${sqlExpr})::NUMERIC - ${expected}) > ${tolerance} THEN RAISE EXCEPTION 'parity: % = % (expected ${expected})', ${`'${sqlExpr.replace(/'/g, "''")}'`}, (${sqlExpr}); END IF;`
  );

for (const def of Object.values(BUILDINGS)) {
  for (let level = 1; level <= def.maxLevel; level++) {
    const cost = getBuildingUpgradeCost(def.key, level);
    for (const res of ['compute', 'hyperite', 'duranium'] as const) {
      check(`(fn_build_cost('${def.key}', ${level})->>'${res}')::NUMERIC`, cost[res]);
    }
    check(`fn_building_pop_total('${def.key}', ${level})`, getBuildingPopTotal(def.key, level));
    for (const hq of [0, 1, 5, 20]) {
      check(`fn_build_duration_seconds('${def.key}', ${level}, ${hq}, 1.0)`, getBuildDurationSeconds(def.key, level, hq), 1);
    }
  }
}

for (let level = 0; level <= 30; level++) {
  check(`fn_hourly_production(${level}, 1.0)`, getHourlyProduction(level), 1e-9);
  check(`fn_storage_capacity(${level}, 1.0)`, getStorageCapacity(level));
  check(`fn_berthing_capacity(${level}, 1.0)`, getBerthingCapacity(level));
}

for (const unit of Object.values(UNITS)) {
  for (let level = 1; level <= 25; level++) {
    check(`fn_unit_train_seconds('${unit.key}', ${level}, 1.0)`, getUnitTrainSeconds(unit.key, level));
  }
}

console.log('DO $$\nBEGIN\n' + checks.join('\n') + `\nRAISE NOTICE 'formula parity: ${checks.length} checks passed';\nEND $$;`);

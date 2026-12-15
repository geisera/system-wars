import { BONUSES } from './bonuses';
import { BUILDINGS, COMBAT_CONFIG, POINTS_CONFIG, UNITS, WORLD_CONFIG } from './entities';

/**
 * Renders the TypeScript registry as an idempotent SQL upsert so Postgres
 * mirrors exactly the same rules. Used by `scripts/generate-config-sql.ts`.
 */

const q = (value: string) => `'${value.replace(/'/g, "''")}'`;
const j = (value: unknown) => `${q(JSON.stringify(value))}::jsonb`;

export const CONFIG_MIGRATION_PATH = 'supabase/migrations/20260101000003_game_config.sql';

export function renderConfigSql(): string {
  const lines: string[] = [
    '-- GENERATED FILE. Do not edit by hand.',
    '-- Source: src/game/config/*.ts  ->  npm run config:sql',
    '',
    `INSERT INTO game_world_config (id, config) VALUES (1, ${j({
      ...WORLD_CONFIG,
      combat: COMBAT_CONFIG,
      points: POINTS_CONFIG,
    })})`,
    'ON CONFLICT (id) DO UPDATE SET config = EXCLUDED.config;',
    '',
  ];

  const buildingKeys = Object.keys(BUILDINGS);
  for (const [i, def] of Object.values(BUILDINGS).entries()) {
    lines.push(
      'INSERT INTO game_building_defs (key, name, sort_order, max_level, base_cost, cost_factor, base_pop, pop_factor, base_build_seconds, build_time_factor, requirements, start_level)',
      `VALUES (${q(def.key)}, ${q(def.name)}, ${i}, ${def.maxLevel}, ${j(def.baseCost)}, ${j(def.costFactor)}, ${def.basePop}, ${def.popFactor}, ${def.baseBuildSeconds}, ${def.buildTimeFactor}, ${j(def.requirements ?? {})}, ${def.startLevel})`,
      'ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order, max_level = EXCLUDED.max_level, base_cost = EXCLUDED.base_cost, cost_factor = EXCLUDED.cost_factor, base_pop = EXCLUDED.base_pop, pop_factor = EXCLUDED.pop_factor, base_build_seconds = EXCLUDED.base_build_seconds, build_time_factor = EXCLUDED.build_time_factor, requirements = EXCLUDED.requirements, start_level = EXCLUDED.start_level;'
    );
  }
  lines.push(
    `DELETE FROM game_building_defs WHERE key NOT IN (${buildingKeys.map(q).join(', ')});`,
    ''
  );

  const unitKeys = Object.keys(UNITS);
  for (const def of Object.values(UNITS)) {
    lines.push(
      'INSERT INTO game_unit_defs (key, name, building_key, unit_class, cost, pop_cost, base_train_seconds, speed_minutes_per_field, carry_capacity, attack, defense)',
      `VALUES (${q(def.key)}, ${q(def.name)}, ${q(def.buildingKey)}, ${q(def.unitClass)}, ${j(def.cost)}, ${def.popCost}, ${def.baseTrainSeconds}, ${def.speedMinutesPerField}, ${def.carryCapacity}, ${def.attack}, ${j(def.defense)})`,
      'ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, building_key = EXCLUDED.building_key, unit_class = EXCLUDED.unit_class, cost = EXCLUDED.cost, pop_cost = EXCLUDED.pop_cost, base_train_seconds = EXCLUDED.base_train_seconds, speed_minutes_per_field = EXCLUDED.speed_minutes_per_field, carry_capacity = EXCLUDED.carry_capacity, attack = EXCLUDED.attack, defense = EXCLUDED.defense;'
    );
  }
  lines.push(`DELETE FROM game_unit_defs WHERE key NOT IN (${unitKeys.map(q).join(', ')});`, '');

  const bonusKeys = Object.keys(BONUSES);
  for (const def of Object.values(BONUSES)) {
    lines.push(
      'INSERT INTO game_bonus_defs (key, name, production, storage_multiplier, berthing_multiplier, build_speed_multiplier, recruit_speed_multiplier, weight)',
      `VALUES (${q(def.key)}, ${q(def.name)}, ${j(def.production)}, ${def.storageMultiplier}, ${def.berthingMultiplier}, ${def.buildSpeedMultiplier}, ${def.recruitSpeedMultiplier}, ${def.weight})`,
      'ON CONFLICT (key) DO UPDATE SET name = EXCLUDED.name, production = EXCLUDED.production, storage_multiplier = EXCLUDED.storage_multiplier, berthing_multiplier = EXCLUDED.berthing_multiplier, build_speed_multiplier = EXCLUDED.build_speed_multiplier, recruit_speed_multiplier = EXCLUDED.recruit_speed_multiplier, weight = EXCLUDED.weight;'
    );
  }
  lines.push(`DELETE FROM game_bonus_defs WHERE key NOT IN (${bonusKeys.map(q).join(', ')});`, '');

  return lines.join('\n');
}

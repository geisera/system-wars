/**
 * Static game registry. Single source of truth for facility, unit and world rules.
 *
 * The database mirrors this file in the `game_*_defs` / `game_world_config` tables.
 * After editing anything here run `npm run config:sql` to regenerate
 * `supabase/migrations/20260101000003_game_config.sql` (a test fails if it is stale).
 */

export const WORLD_CONFIG = {
  worldSpeed: 1.0,
  unitSpeed: 1.0,
  mapSize: 1000,
  centerCoord: 500,
  sectorSize: 100,
  newbieProtectionHours: 72,
  inactiveDaysToAbandon: 14,
  buildQueueLimit: 2,
  recruitQueueLimit: 5,
  npcPointCap: 3000,
} as const;

export const RESOURCES = ['compute', 'hyperite', 'duranium'] as const;
export type ResourceKey = (typeof RESOURCES)[number];
export type ResourceBag = Record<ResourceKey, number>;

export const RESOURCE_LABELS: Record<ResourceKey, string> = {
  compute: 'Compute',
  hyperite: 'Hyperite',
  duranium: 'Duranium',
};

export interface BuildingDef {
  key: string;
  name: string;
  description: string;
  maxLevel: number;
  baseCost: ResourceBag;
  costFactor: ResourceBag;
  basePop: number;
  popFactor: number;
  baseBuildSeconds: number;
  buildTimeFactor: number;
  requirements?: Record<string, number>;
  /** Level a freshly spawned player outpost starts with. */
  startLevel: number;
}

export const BUILDINGS: Record<string, BuildingDef> = {
  command_bunker: {
    key: 'command_bunker',
    name: 'Command Bunker',
    description: 'Headquarters. Each level reduces build times for all queued facility upgrades.',
    maxLevel: 20,
    baseCost: { compute: 90, hyperite: 80, duranium: 70 },
    costFactor: { compute: 1.26, hyperite: 1.275, duranium: 1.26 },
    basePop: 5,
    popFactor: 1.17,
    baseBuildSeconds: 900,
    buildTimeFactor: 1.2,
    startLevel: 1,
  },
  compute_array: {
    key: 'compute_array',
    name: 'Compute Array',
    description: 'Generates hourly Compute.',
    maxLevel: 30,
    baseCost: { compute: 50, hyperite: 60, duranium: 40 },
    costFactor: { compute: 1.25, hyperite: 1.275, duranium: 1.245 },
    basePop: 5,
    popFactor: 1.155,
    baseBuildSeconds: 900,
    buildTimeFactor: 1.2,
    startLevel: 1,
  },
  hyperite_extractor: {
    key: 'hyperite_extractor',
    name: 'Hyperite Extractor',
    description: 'Generates hourly Hyperite.',
    maxLevel: 30,
    baseCost: { compute: 65, hyperite: 50, duranium: 40 },
    costFactor: { compute: 1.27, hyperite: 1.265, duranium: 1.24 },
    basePop: 10,
    popFactor: 1.14,
    baseBuildSeconds: 900,
    buildTimeFactor: 1.2,
    startLevel: 1,
  },
  duranium_foundry: {
    key: 'duranium_foundry',
    name: 'Duranium Foundry',
    description: 'Generates hourly Duranium.',
    maxLevel: 30,
    baseCost: { compute: 75, hyperite: 65, duranium: 70 },
    costFactor: { compute: 1.252, hyperite: 1.275, duranium: 1.24 },
    basePop: 10,
    popFactor: 1.17,
    baseBuildSeconds: 1080,
    buildTimeFactor: 1.2,
    startLevel: 1,
  },
  storage_vault: {
    key: 'storage_vault',
    name: 'Storage Vault',
    description: 'Sets maximum storage capacity for Compute, Hyperite and Duranium.',
    maxLevel: 30,
    baseCost: { compute: 60, hyperite: 50, duranium: 40 },
    costFactor: { compute: 1.265, hyperite: 1.27, duranium: 1.245 },
    basePop: 0,
    popFactor: 1.0,
    baseBuildSeconds: 1020,
    buildTimeFactor: 1.2,
    startLevel: 1,
  },
  habitation_module: {
    key: 'habitation_module',
    name: 'Habitation Module',
    description: 'Sets maximum Berthing (personnel) capacity.',
    maxLevel: 30,
    baseCost: { compute: 45, hyperite: 40, duranium: 30 },
    costFactor: { compute: 1.3, hyperite: 1.32, duranium: 1.29 },
    basePop: 0,
    popFactor: 1.0,
    baseBuildSeconds: 1200,
    buildTimeFactor: 1.2,
    startLevel: 1,
  },
  infantry_garrison: {
    key: 'infantry_garrison',
    name: 'Infantry Garrison',
    description: 'Dedicated recruitment queue for Mobile Infantry.',
    maxLevel: 25,
    baseCost: { compute: 200, hyperite: 170, duranium: 90 },
    costFactor: { compute: 1.26, hyperite: 1.28, duranium: 1.26 },
    basePop: 7,
    popFactor: 1.17,
    baseBuildSeconds: 1800,
    buildTimeFactor: 1.2,
    requirements: { command_bunker: 3 },
    startLevel: 0,
  },
  perimeter_fortifications: {
    key: 'perimeter_fortifications',
    name: 'Perimeter Fortifications',
    description: 'Flat base defense plus a multiplicative defense bonus for stationed troops.',
    maxLevel: 20,
    baseCost: { compute: 50, hyperite: 100, duranium: 20 },
    costFactor: { compute: 1.26, hyperite: 1.275, duranium: 1.26 },
    basePop: 5,
    popFactor: 1.17,
    baseBuildSeconds: 1200,
    buildTimeFactor: 1.2,
    requirements: { infantry_garrison: 1 },
    startLevel: 0,
  },
};

export const BUILDING_ORDER = Object.keys(BUILDINGS);

/** Attack class decides which defense value a defender uses against it. */
export type UnitClass = 'infantry' | 'armor';

export interface UnitDef {
  key: string;
  name: string;
  buildingKey: string;
  unitClass: UnitClass;
  cost: ResourceBag;
  popCost: number;
  baseTrainSeconds: number;
  speedMinutesPerField: number;
  carryCapacity: number;
  attack: number;
  defense: { infantry: number; armor: number };
}

export const UNITS: Record<string, UnitDef> = {
  mobile_infantry: {
    key: 'mobile_infantry',
    name: 'Mobile Infantry',
    buildingKey: 'infantry_garrison',
    unitClass: 'infantry',
    cost: { compute: 50, hyperite: 30, duranium: 60 },
    popCost: 1,
    baseTrainSeconds: 180,
    speedMinutesPerField: 14,
    carryCapacity: 35,
    attack: 25,
    defense: { infantry: 20, armor: 15 },
  },
};

export const UNIT_ORDER = Object.keys(UNITS);

/** Combat constants shared by previews and the Postgres dispatcher. */
export const COMBAT_CONFIG = {
  wallBaseDefense: 20,
  wallDefensePerLevel: 50,
  wallMultiplierBase: 1.037,
  luckRange: 0.25,
  lossExponent: 1.5,
  moraleFloor: 0.3,
  moraleFactor: 3.0,
} as const;

/** Points awarded per completed facility level. New outposts start at 26. */
export const POINTS_CONFIG = {
  startingPoints: 26,
  pointsPerLevel: 10,
} as const;

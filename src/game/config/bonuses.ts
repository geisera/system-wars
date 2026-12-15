import type { ResourceKey } from './entities';

/**
 * Anomaly Outpost modifier registry. A modifier is permanent for the outpost
 * (`villages.bonus_type`) and persists after conquest. Mirrored to the
 * `game_bonus_defs` table by `npm run config:sql`.
 */
export interface BonusDef {
  key: string;
  name: string;
  description: string;
  production: Partial<Record<ResourceKey, number>>;
  storageMultiplier: number;
  berthingMultiplier: number;
  buildSpeedMultiplier: number;
  recruitSpeedMultiplier: number;
  /** Relative spawn weight when seeding Anomaly Outposts. */
  weight: number;
}

export const BONUSES: Record<string, BonusDef> = {
  quantum_relay: {
    key: 'quantum_relay',
    name: 'Quantum Relay',
    description: '+100% Compute production.',
    production: { compute: 2.0 },
    storageMultiplier: 1.0,
    berthingMultiplier: 1.0,
    buildSpeedMultiplier: 1.0,
    recruitSpeedMultiplier: 1.0,
    weight: 3,
  },
  hyperite_fissure: {
    key: 'hyperite_fissure',
    name: 'Hyperite Fissure',
    description: '+100% Hyperite production.',
    production: { hyperite: 2.0 },
    storageMultiplier: 1.0,
    berthingMultiplier: 1.0,
    buildSpeedMultiplier: 1.0,
    recruitSpeedMultiplier: 1.0,
    weight: 3,
  },
  duranium_vein: {
    key: 'duranium_vein',
    name: 'Duranium Vein',
    description: '+100% Duranium production.',
    production: { duranium: 2.0 },
    storageMultiplier: 1.0,
    berthingMultiplier: 1.0,
    buildSpeedMultiplier: 1.0,
    recruitSpeedMultiplier: 1.0,
    weight: 3,
  },
  geothermal_core: {
    key: 'geothermal_core',
    name: 'Geothermal Core',
    description: '+30% production of all resources.',
    production: { compute: 1.3, hyperite: 1.3, duranium: 1.3 },
    storageMultiplier: 1.0,
    berthingMultiplier: 1.0,
    buildSpeedMultiplier: 1.0,
    recruitSpeedMultiplier: 1.0,
    weight: 2,
  },
  subsurface_bunker: {
    key: 'subsurface_bunker',
    name: 'Subsurface Bunker',
    description: '+50% storage capacity and +10% Berthing.',
    production: {},
    storageMultiplier: 1.5,
    berthingMultiplier: 1.1,
    buildSpeedMultiplier: 1.0,
    recruitSpeedMultiplier: 1.0,
    weight: 2,
  },
  orbital_foundry_link: {
    key: 'orbital_foundry_link',
    name: 'Orbital Foundry Link',
    description: '+20% facility build speed and +33% recruitment speed.',
    production: {},
    storageMultiplier: 1.0,
    berthingMultiplier: 1.0,
    buildSpeedMultiplier: 1.2,
    recruitSpeedMultiplier: 1.33,
    weight: 1,
  },
};

export const NEUTRAL_BONUS = {
  production: {},
  storageMultiplier: 1.0,
  berthingMultiplier: 1.0,
  buildSpeedMultiplier: 1.0,
  recruitSpeedMultiplier: 1.0,
} as const;

export function getBonus(bonusType: string | null | undefined) {
  return (bonusType && BONUSES[bonusType]) || NEUTRAL_BONUS;
}

export function getProductionMultiplier(bonusType: string | null | undefined, resource: ResourceKey) {
  const bonus = getBonus(bonusType);
  return (bonus.production as Partial<Record<ResourceKey, number>>)[resource] ?? 1.0;
}

import { BUILDINGS, RESOURCE_LABELS, type ResourceKey, UNITS } from '../config/entities';
import { getBonus, getProductionMultiplier } from '../config/bonuses';
import {
  formatDuration,
  getBerthingCapacity,
  getHourlyProduction,
  getStorageCapacity,
  getUnitTrainSeconds,
  getWallDefense,
} from './formulas';

/** Facilities that generate a resource, keyed by facility. */
export const PRODUCTION_FACILITIES: Record<string, ResourceKey> = {
  compute_array: 'compute',
  hyperite_extractor: 'hyperite',
  duranium_foundry: 'duranium',
};

/** Build-time factor applied by the Command Bunker at `level` (1.05^-level). */
export function getCommandBunkerTimeFactor(level: number): number {
  return Math.pow(1.05, -level);
}

/** Units recruited by the given facility, in registry order. */
export function getUnitsForFacility(buildingKey: string): string[] {
  return Object.keys(UNITS).filter((key) => UNITS[key].buildingKey === buildingKey);
}

export interface FacilityEffect {
  /** What the number measures, e.g. "Compute per hour". */
  label: string;
  value: number;
  display: string;
}

/**
 * The primary effect a facility provides at `level`, using the shared formulas.
 * Returns null for facilities without a numeric effect.
 */
export function getFacilityEffect(
  buildingKey: string,
  level: number,
  bonusType: string | null
): FacilityEffect | null {
  const bonus = getBonus(bonusType);
  const resource = PRODUCTION_FACILITIES[buildingKey];
  if (resource) {
    const value = getHourlyProduction(level, getProductionMultiplier(bonusType, resource));
    return { label: `${RESOURCE_LABELS[resource]} per hour`, value, display: `${Math.floor(value).toLocaleString()}/h` };
  }

  switch (buildingKey) {
    case 'storage_vault': {
      const value = getStorageCapacity(level, bonus.storageMultiplier);
      return { label: 'Capacity per resource', value, display: value.toLocaleString() };
    }
    case 'habitation_module': {
      const value = getBerthingCapacity(level, bonus.berthingMultiplier);
      return { label: 'Berthing capacity', value, display: value.toLocaleString() };
    }
    case 'command_bunker': {
      const value = (1 - getCommandBunkerTimeFactor(level)) * 100;
      return { label: 'Build time reduction', value, display: `−${value.toFixed(1)}%` };
    }
    case 'perimeter_fortifications': {
      const wall = getWallDefense(level);
      const value = (wall.multiplier - 1) * 100;
      return {
        label: 'Defense bonus',
        value,
        display: `+${value.toFixed(1)}% · ${wall.flat.toLocaleString()} base`,
      };
    }
    default: {
      const unitKey = getUnitsForFacility(buildingKey)[0];
      if (!unitKey || !BUILDINGS[buildingKey]) return null;
      const value = level > 0 ? getUnitTrainSeconds(unitKey, level, bonus.recruitSpeedMultiplier) : 0;
      return {
        label: `${UNITS[unitKey].name} training time`,
        value,
        display: level > 0 ? formatDuration(value) : 'Not built',
      };
    }
  }
}

import { describe, expect, it } from 'vitest';
import { BUILDING_ORDER } from '../config/entities';
import { getCommandBunkerTimeFactor, getFacilityEffect, getUnitsForFacility } from './facility-effects';
import {
  getBerthingCapacity,
  getBuildDurationSeconds,
  getHourlyProduction,
  getStorageCapacity,
  getUnitTrainSeconds,
  getWallDefense,
} from './formulas';

describe('facility effects', () => {
  it('every registry facility has an effect', () => {
    for (const key of BUILDING_ORDER) expect(getFacilityEffect(key, 1, null)).not.toBeNull();
  });

  it('matches the shared formulas', () => {
    expect(getFacilityEffect('compute_array', 5, null)!.value).toBe(getHourlyProduction(5));
    expect(getFacilityEffect('compute_array', 5, 'quantum_relay')!.value).toBe(getHourlyProduction(5, 2));
    expect(getFacilityEffect('storage_vault', 4, 'subsurface_bunker')!.value).toBe(getStorageCapacity(4, 1.5));
    expect(getFacilityEffect('habitation_module', 3, null)!.value).toBe(getBerthingCapacity(3));
    expect(getFacilityEffect('infantry_garrison', 2, null)!.value).toBe(getUnitTrainSeconds('mobile_infantry', 2));
    expect(getFacilityEffect('perimeter_fortifications', 10, null)!.value).toBeCloseTo(
      (getWallDefense(10).multiplier - 1) * 100
    );
  });

  it('command bunker factor matches the build duration discount', () => {
    const ratio = getBuildDurationSeconds('compute_array', 20, 10) / getBuildDurationSeconds('compute_array', 20, 0);
    expect(ratio).toBeCloseTo(getCommandBunkerTimeFactor(10), 3);
  });

  it('maps recruitment facilities to their units', () => {
    expect(getUnitsForFacility('infantry_garrison')).toEqual(['mobile_infantry']);
    expect(getUnitsForFacility('storage_vault')).toEqual([]);
  });
});

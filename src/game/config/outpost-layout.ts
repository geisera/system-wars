/**
 * Visual layout of the outpost scene: which concrete pad of the terrain base layer
 * each facility occupies, and which sprite (if any) is drawn on it per level.
 *
 * All geometry is in percent of the terrain image so the scene scales responsively.
 * To add art, drop images in /public/outpost/sprites/ and list them under `sprites`
 * with the minimum facility level at which each one applies.
 */

export const OUTPOST_TERRAIN = {
  src: '/outpost/terrain-base.png',
  width: 2560,
  height: 1600,
  alt: 'Outpost terrain: canyon basin with concrete facility pads',
} as const;

export interface PadRect {
  /** Left edge, % of terrain width. */
  left: number;
  /** Top edge, % of terrain height. */
  top: number;
  /** Width, % of terrain width. */
  width: number;
  /** Height, % of terrain height. */
  height: number;
}

export interface FacilitySprite {
  /** Lowest facility level that shows this sprite. */
  minLevel: number;
  /** Public path to the image, e.g. /outpost/sprites/command_bunker-1.png. */
  src: string;
}

export interface FacilitySlot {
  buildingKey: string;
  /** Footprint of the pad on the terrain; sprites are fitted into this box. */
  pad: PadRect;
  /** Badge anchor, % of terrain (defaults to the pad's top-center). */
  badge?: { x: number; y: number };
  /** Level-tiered sprites, any order. Empty until art exists. */
  sprites: FacilitySprite[];
}

export const OUTPOST_SLOTS: FacilitySlot[] = [
  {
    buildingKey: 'command_bunker',
    pad: { left: 38.3, top: 19.4, width: 21.0, height: 18.0 },
    sprites: [],
  },
  {
    buildingKey: 'compute_array',
    pad: { left: 17.2, top: 35.0, width: 19.2, height: 15.4 },
    sprites: [],
  },
  {
    buildingKey: 'hyperite_extractor',
    pad: { left: 54.4, top: 34.6, width: 17.0, height: 21.4 },
    sprites: [],
  },
  {
    buildingKey: 'duranium_foundry',
    pad: { left: 14.6, top: 53.8, width: 23.6, height: 19.4 },
    sprites: [],
  },
  {
    buildingKey: 'storage_vault',
    pad: { left: 34.4, top: 46.4, width: 14.8, height: 12.6 },
    sprites: [],
  },
  {
    buildingKey: 'habitation_module',
    pad: { left: 72.8, top: 38.6, width: 13.6, height: 22.6 },
    sprites: [],
  },
  {
    buildingKey: 'infantry_garrison',
    pad: { left: 59.8, top: 59.0, width: 24.4, height: 20.2 },
    sprites: [],
  },
  {
    buildingKey: 'perimeter_fortifications',
    pad: { left: 40.8, top: 64.2, width: 18.8, height: 20.8 },
    sprites: [],
  },
];

/** Picks the sprite for a facility level, or null when no art covers it. */
export function spriteForLevel(slot: FacilitySlot, level: number): FacilitySprite | null {
  let best: FacilitySprite | null = null;
  for (const s of slot.sprites) {
    if (level >= s.minLevel && (!best || s.minLevel > best.minLevel)) best = s;
  }
  return best;
}

export function badgeAnchor(slot: FacilitySlot): { x: number; y: number } {
  return slot.badge ?? { x: slot.pad.left + slot.pad.width / 2, y: slot.pad.top };
}

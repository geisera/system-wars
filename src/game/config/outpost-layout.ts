/**
 * Visual layout of the outpost scene: which concrete pad of the terrain base layer
 * each facility occupies, and which sprite (if any) is drawn on it per level.
 *
 * All geometry is in percent of the terrain image so the scene scales responsively.
 * To add art, drop images in /public/outpost/sprites/ and list them under `sprites`
 * with the minimum facility level at which each one applies.
 */

export const OUTPOST_TERRAIN = {
  src: '/outpost/terrain-base-v2.png',
  width: 2560,
  height: 1600,
  alt: 'Outpost terrain: canyon basin with concrete facility pads inside a perimeter wall',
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
  /** Public path to a transparent PNG, e.g. /outpost/sprites/command_bunker-1.png. */
  src: string;
  /**
   * Where the image is drawn, % of terrain. Defaults to the pad. Tall buildings
   * extend above their pad, so their box usually starts higher than the pad.
   */
  box?: PadRect;
  /**
   * Scene-wide art (e.g. a wall ringing the outpost). `src` is drawn over the whole
   * terrain behind every facility and `frontSrc` over them, so near walls occlude
   * buildings while far walls sit behind them. The pad stays the clickable area.
   */
  surround?: boolean;
  /** Foreground half of a surround sprite. */
  frontSrc?: string;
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
    sprites: [
      {
        minLevel: 1,
        src: '/outpost/sprites/command_bunker-1.png',
        box: { left: 38.2, top: 11.6, width: 21.4, height: 26.8 },
      },
    ],
  },
  {
    buildingKey: 'compute_array',
    pad: { left: 17.2, top: 35.0, width: 19.2, height: 15.4 },
    sprites: [
      {
        minLevel: 1,
        src: '/outpost/sprites/compute_array-1.png',
        box: { left: 16.8, top: 25.0, width: 20.0, height: 25.75 },
      },
    ],
  },
  {
    buildingKey: 'hyperite_extractor',
    pad: { left: 54.4, top: 34.6, width: 17.0, height: 21.4 },
    sprites: [
      {
        minLevel: 1,
        src: '/outpost/sprites/hyperite_extractor-1.png',
        box: { left: 53.9, top: 32.18, width: 18, height: 23.82 },
      },
    ],
  },
  {
    buildingKey: 'duranium_foundry',
    pad: { left: 14.6, top: 53.8, width: 23.6, height: 19.4 },
    sprites: [
      {
        minLevel: 1,
        src: '/outpost/sprites/duranium_foundry-1.png',
        box: { left: 14.4, top: 45.91, width: 24, height: 27.49 },
      },
    ],
  },
  {
    buildingKey: 'storage_vault',
    pad: { left: 34.4, top: 46.4, width: 14.8, height: 12.6 },
    sprites: [
      {
        minLevel: 1,
        src: '/outpost/sprites/storage_vault-1.png',
        box: { left: 34.3, top: 40.94, width: 15, height: 18.26 },
      },
    ],
  },
  {
    buildingKey: 'habitation_module',
    pad: { left: 72.8, top: 38.6, width: 13.6, height: 22.6 },
    sprites: [
      {
        minLevel: 1,
        src: '/outpost/sprites/habitation_module-1.png',
        box: { left: 70.9, top: 38.66, width: 17, height: 19.84 },
      },
    ],
  },
  {
    buildingKey: 'infantry_garrison',
    pad: { left: 59.8, top: 59.0, width: 24.4, height: 20.2 },
    sprites: [
      {
        minLevel: 1,
        src: '/outpost/sprites/infantry_garrison-1.png',
        box: { left: 60.0, top: 49.39, width: 24, height: 30.11 },
      },
    ],
  },
  {
    buildingKey: 'perimeter_fortifications',
    // The wall rings the whole outpost; its pad is the south wall section.
    pad: { left: 36.0, top: 74.0, width: 28.0, height: 19.0 },
    sprites: [
      {
        minLevel: 1,
        src: '/outpost/sprites/perimeter_fortifications-1-towers-back.png',
        frontSrc: '/outpost/sprites/perimeter_fortifications-1-towers-front.png',
        surround: true,
      },
    ],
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

/** Area a facility occupies on screen: its sprite box when art is shown, else its pad. */
export function slotRect(slot: FacilitySlot, sprite: FacilitySprite | null): PadRect {
  return (sprite && !sprite.surround && sprite.box) || slot.pad;
}

/** Back-to-front paint order: slots whose footprint ends lower on screen draw later. */
export function paintOrder<T extends { rect: PadRect }>(items: T[]): T[] {
  return [...items].sort((a, b) => a.rect.top + a.rect.height - (b.rect.top + b.rect.height));
}

export function badgeAnchor(slot: FacilitySlot, sprite: FacilitySprite | null = null): { x: number; y: number } {
  if (slot.badge) return slot.badge;
  const rect = slotRect(slot, sprite);
  return { x: rect.left + rect.width / 2, y: rect.top };
}

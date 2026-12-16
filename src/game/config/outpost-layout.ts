/**
 * Visual layout of the outpost scene: which concrete pad of the terrain base layer
 * each facility occupies, and which sprite (if any) is drawn on it per level.
 *
 * All geometry is in percent of the terrain image so the scene scales responsively.
 * To add art, drop images in /public/outpost/sprites/ and list them under `sprites`
 * with the minimum facility level at which each one applies.
 */

export const OUTPOST_TERRAIN = {
  src: '/outpost/terrain-base-v3.png',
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
  /**
   * For a surround sprite: draw `src` once in each of these rects (% of terrain)
   * instead of over the whole terrain. Used for animated turrets on their sockets.
   */
  instances?: PadRect[];
  /**
   * Frames of an animated `src` split into a horizontal sheet, so each instance can
   * play them on its own random clock. `frameMs` is each frame's duration as supplied;
   * `holdFrames` are the sweep ends where random pauses may be added.
   */
  frames?: { sheet: string; frameMs: number[]; holdFrames: number[] };
}

export interface FacilitySlot {
  buildingKey: string;
  /** Footprint of the pad on the terrain; sprites are fitted into this box. */
  pad: PadRect;
  /** Badge anchor (badge's top-left corner), % of terrain; defaults to the sprite's top-left. */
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
        box: { left: 40.34, top: 16.96, width: 17.12, height: 21.44 },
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
        box: { left: 18.8, top: 30.15, width: 16.0, height: 20.6 },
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
        box: { left: 55.7, top: 36.94, width: 14.4, height: 19.06 },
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
        box: { left: 16.8, top: 51.41, width: 19.2, height: 21.99 },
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
        box: { left: 35.8, top: 44.59, width: 12.0, height: 14.61 },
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
        box: { left: 72.6, top: 42.63, width: 13.6, height: 15.87 },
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
        box: { left: 62.4, top: 55.41, width: 19.2, height: 24.09 },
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
        // Animated scanning turret (art as supplied), one per turret position.
        src: '/outpost/sprites/perimeter_fortifications-1-scanning-turret.webp',
        surround: true,
        frames: {
          sheet: '/outpost/sprites/perimeter_fortifications-1-scanning-turret-sheet.webp',
          frameMs: [220, 110, 110, 110, 110, 130, 260, 130, 110, 110],
          holdFrames: [0, 6],
        },
        instances: [
          { left: 38.99, top: 9.61, width: 6.94, height: 11.11 },
          { left: 54.77, top: 9.61, width: 6.94, height: 11.11 },
          { left: 7.89, top: 34.59, width: 6.94, height: 11.11 },
          { left: 85.81, top: 34.7, width: 6.94, height: 11.11 },
          { left: 7.89, top: 54.59, width: 6.94, height: 11.11 },
          { left: 85.87, top: 54.8, width: 6.94, height: 11.11 },
          { left: 38.42, top: 79.53, width: 6.94, height: 11.11 },
          { left: 55.4, top: 79.53, width: 6.94, height: 11.11 },
        ],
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
  return { x: rect.left, y: rect.top };
}

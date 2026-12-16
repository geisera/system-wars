import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUILDING_ORDER } from './entities';
import { OUTPOST_SLOTS, spriteForLevel, type FacilitySlot } from './outpost-layout';

describe('outpost layout', () => {
  it('places every facility on exactly one pad', () => {
    const keys = OUTPOST_SLOTS.map((s) => s.buildingKey).sort();
    expect(keys).toEqual([...BUILDING_ORDER].sort());
  });

  it('keeps every pad inside the terrain image', () => {
    for (const { pad } of OUTPOST_SLOTS) {
      expect(pad.left).toBeGreaterThanOrEqual(0);
      expect(pad.top).toBeGreaterThanOrEqual(0);
      expect(pad.left + pad.width).toBeLessThanOrEqual(100);
      expect(pad.top + pad.height).toBeLessThanOrEqual(100);
    }
  });

  it('points every sprite at a file in public/ and keeps its box on the terrain', () => {
    for (const slot of OUTPOST_SLOTS) {
      for (const sprite of slot.sprites) {
        for (const src of [sprite.src, sprite.frontSrc, sprite.frames?.sheet].filter((x): x is string => !!x)) {
          expect(existsSync(join(process.cwd(), 'public', src)), src).toBe(true);
        }
        for (const box of [sprite.box ?? slot.pad, ...(sprite.instances ?? [])]) {
          expect(box.left + box.width).toBeLessThanOrEqual(100);
          expect(box.top + box.height).toBeLessThanOrEqual(100);
          expect(Math.min(box.left, box.top)).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('picks the highest sprite tier the level qualifies for', () => {
    const slot: FacilitySlot = {
      buildingKey: 'command_bunker',
      pad: { left: 0, top: 0, width: 10, height: 10 },
      sprites: [
        { minLevel: 10, src: '/b.png' },
        { minLevel: 1, src: '/a.png' },
      ],
    };
    expect(spriteForLevel(slot, 0)).toBeNull();
    expect(spriteForLevel(slot, 5)?.src).toBe('/a.png');
    expect(spriteForLevel(slot, 12)?.src).toBe('/b.png');
  });
});

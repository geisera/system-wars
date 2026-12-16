import Image from 'next/image';
import Link from 'next/link';
import { BUILDINGS } from '@/game/config/entities';
import {
  OUTPOST_SLOTS,
  OUTPOST_TERRAIN,
  badgeAnchor,
  paintOrder,
  slotRect,
  spriteForLevel,
  type FacilitySprite,
} from '@/game/config/outpost-layout';
import { cx } from '@/components/ui';
import { ScanningTurret } from '@/components/scanning-turret';

interface OutpostSceneProps {
  villageId: string;
  levels: Record<string, number>;
  queuedTarget: Record<string, number>;
}

const pct = (n: number) => `${n}%`;

/** Terrain base layer with one linked slot per facility pad, ready for level-tiered sprites. */
export function OutpostScene({ villageId, levels, queuedTarget }: OutpostSceneProps) {
  const slots = paintOrder(
    OUTPOST_SLOTS.map((slot) => {
      const level = levels[slot.buildingKey] ?? 0;
      const sprite = level > 0 ? spriteForLevel(slot, level) : null;
      return { slot, level, sprite, rect: slotRect(slot, sprite) };
    })
  );
  const surrounds = slots.map((s) => s.sprite).filter((s): s is FacilitySprite => !!s?.surround);

  return (
    <div
      className="relative w-full overflow-hidden rounded-lg bg-gray-950 outline -outline-offset-1 outline-white/10"
      style={{ aspectRatio: `${OUTPOST_TERRAIN.width} / ${OUTPOST_TERRAIN.height}` }}
    >
      <Image
        src={OUTPOST_TERRAIN.src}
        alt={OUTPOST_TERRAIN.alt}
        fill
        sizes="(min-width: 1280px) 1216px, 100vw"
        loading="eager"
        className="pointer-events-none object-cover select-none"
      />

      {surrounds.map((s) =>
        s.instances ? (
          s.instances.map((r, i) => (
            <div
              key={`${s.src}-${i}`}
              className="pointer-events-none absolute"
              style={{ left: pct(r.left), top: pct(r.top), width: pct(r.width), height: pct(r.height) }}
            >
              {s.frames ? (
                <ScanningTurret sheet={s.frames.sheet} frameMs={s.frames.frameMs} holdFrames={s.frames.holdFrames} />
              ) : (
                <Image src={s.src} alt="" fill unoptimized className="object-contain select-none" />
              )}
            </div>
          ))
        ) : (
          <Image
            key={s.src}
            src={s.src}
            alt=""
            fill
            sizes="(min-width: 1280px) 1216px, 100vw"
            className="pointer-events-none object-cover select-none"
          />
        )
      )}

      {slots.map(({ slot, level, sprite, rect: pad }) => {
        const def = BUILDINGS[slot.buildingKey];
        if (!def) return null;
        const queued = queuedTarget[slot.buildingKey];
        const built = level > 0;

        return (
          <Link
            key={slot.buildingKey}
            href={`/outpost/${villageId}/facility/${slot.buildingKey}`}
            aria-label={`${def.name}, ${built ? `level ${level}` : 'not built'}${queued ? `, upgrading to ${queued}` : ''}`}
            data-facility={slot.buildingKey}
            data-level={level}
            className="group absolute z-10 rounded-md focus-visible:outline-2 focus-visible:outline-indigo-400"
            style={{ left: pct(pad.left), top: pct(pad.top), width: pct(pad.width), height: pct(pad.height) }}
          >
            {sprite?.surround ? null : sprite ? (
              <Image
                src={sprite.src}
                alt=""
                fill
                sizes="(min-width: 1280px) 320px, 25vw"
                className="pointer-events-none object-contain drop-shadow-[0_6px_6px_rgba(0,0,0,0.45)]"
              />
            ) : built ? null : (
              <span
                aria-hidden="true"
                className="absolute inset-[6%] rounded-[50%] bg-gray-950/45 blur-md transition group-hover:bg-gray-950/25"
              />
            )}
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-md outline-1 -outline-offset-1 outline-white/0 transition group-hover:bg-white/5 group-hover:outline-white/40 group-focus-visible:outline-white/40"
            />
            <span className="pointer-events-none absolute inset-x-0 bottom-1 hidden justify-center opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100 sm:flex">
              <span className="rounded bg-gray-950/80 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-white">
                {def.name}
              </span>
            </span>
          </Link>
        );
      })}

      {surrounds.map((s) =>
        s.frontSrc ? (
          <Image
            key={s.frontSrc}
            src={s.frontSrc}
            alt=""
            fill
            sizes="(min-width: 1280px) 1216px, 100vw"
            className="pointer-events-none z-[11] object-cover select-none"
          />
        ) : null
      )}

      {OUTPOST_SLOTS.map((slot) => {
        const def = BUILDINGS[slot.buildingKey];
        if (!def) return null;
        const level = levels[slot.buildingKey] ?? 0;
        const queued = queuedTarget[slot.buildingKey];
        if (level === 0 && !queued) return null;
        const anchor = badgeAnchor(slot, level > 0 ? spriteForLevel(slot, level) : null);
        return (
          <span
            key={slot.buildingKey}
            aria-hidden="true"
            className={cx(
              'pointer-events-none absolute z-20 inline-flex items-center gap-x-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold shadow-md ring-1 sm:text-xs',
              level > 0 ? 'bg-emerald-500 text-emerald-950 ring-emerald-950/40' : 'bg-gray-900/85 text-gray-300 ring-white/20'
            )}
            style={{ left: pct(anchor.x), top: pct(anchor.y) }}
          >
            {level}
            {queued ? <span className={level > 0 ? 'text-emerald-900' : 'text-indigo-300'}>→{queued}</span> : null}
          </span>
        );
      })}
    </div>
  );
}

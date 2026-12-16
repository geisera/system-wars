'use client';

import { useEffect, useState } from 'react';

interface ScanningTurretProps {
  /** Horizontal sprite sheet: frames side by side, equal width. */
  sheet: string;
  /** Display time of each frame at normal speed, ms. */
  frameMs: number[];
  /** Frames where the sweep holds; a random extra pause may be added there. */
  holdFrames: number[];
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * One turret playing its scan frames on its own clock: random start frame,
 * random speed, and random pauses at the ends of each sweep, so neighbouring
 * turrets never move in lockstep. Server render and reduced motion show frame 0.
 */
export function ScanningTurret({ sheet, frameMs, holdFrames }: ScanningTurretProps) {
  const count = frameMs.length;
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const speed = rand(0.75, 1.35);
    let current = Math.floor(Math.random() * count);
    let timer: ReturnType<typeof setTimeout>;

    const step = () => {
      setFrame(current);
      let wait = frameMs[current] / speed;
      if (holdFrames.includes(current) && Math.random() < 0.6) wait += rand(300, 2600);
      current = (current + 1) % count;
      timer = setTimeout(step, wait);
    };
    timer = setTimeout(step, rand(0, 1500));
    return () => clearTimeout(timer);
  }, [count, frameMs, holdFrames]);

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 bg-no-repeat select-none"
      style={{
        backgroundImage: `url(${sheet})`,
        backgroundSize: `${count * 100}% 100%`,
        backgroundPositionX: `${(frame / (count - 1)) * 100}%`,
      }}
    />
  );
}

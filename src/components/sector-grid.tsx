'use client';

import { useActionState, useMemo, useState } from 'react';
import Link from 'next/link';
import { launchAttack, type ActionState } from '@/app/actions/game-actions';
import { UNITS, UNIT_ORDER } from '@/game/config/entities';
import { BONUSES } from '@/game/config/bonuses';
import { formatDuration, getSlowestUnitSpeed, getTravelDurationMs, sectorName } from '@/game/math/formulas';
import type { SectorOutpost } from '@/lib/game/queries';

interface Origin {
  id: string;
  name: string;
  x: number;
  y: number;
  units: Record<string, number>;
}

function outpostKind(o: SectorOutpost) {
  if (o.is_own) return 'own';
  if (o.owner_id) return 'rival';
  if (o.bonus_type) return 'anomaly';
  return 'abandoned';
}

const KIND_STYLE: Record<string, string> = {
  own: 'bg-sky-500 hover:bg-sky-400',
  rival: 'bg-rose-600 hover:bg-rose-500',
  abandoned: 'bg-slate-500 hover:bg-slate-400',
  anomaly: 'bg-violet-500 hover:bg-violet-400',
};

const KIND_LABEL: Record<string, string> = {
  own: 'Your outpost',
  rival: 'Rival outpost',
  abandoned: 'Abandoned Outpost',
  anomaly: 'Anomaly Outpost',
};

export function SectorGrid({
  center,
  radius,
  outposts,
  origins,
}: {
  center: { x: number; y: number };
  radius: number;
  outposts: SectorOutpost[];
  origins: Origin[];
}) {
  const [selected, setSelected] = useState<SectorOutpost | null>(null);
  const [deployOpen, setDeployOpen] = useState(false);

  const byCoord = useMemo(() => {
    const map = new Map<string, SectorOutpost>();
    for (const o of outposts) map.set(`${o.x}|${o.y}`, o);
    return map;
  }, [outposts]);

  const xs = Array.from({ length: radius * 2 + 1 }, (_, i) => center.x - radius + i);
  const ys = Array.from({ length: radius * 2 + 1 }, (_, i) => center.y - radius + i);
  const step = radius * 2 + 1;
  const nav = (dx: number, dy: number) => `/sector?x=${center.x + dx}&y=${center.y + dy}`;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-6 py-6 lg:flex-row">
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-3 font-mono text-sm text-slate-400">
          <Link href={nav(-step, 0)} className="hover:text-white">◀</Link>
          <Link href={nav(0, -step)} className="hover:text-white">▲</Link>
          <span>
            {center.x}|{center.y} · {sectorName(center.x, center.y)}
          </span>
          <Link href={nav(0, step)} className="hover:text-white">▼</Link>
          <Link href={nav(step, 0)} className="hover:text-white">▶</Link>
        </div>
        <div
          className="grid gap-px border border-slate-800 bg-slate-900"
          style={{ gridTemplateColumns: `repeat(${xs.length}, minmax(0, 1fr))` }}
        >
          {ys.map((y) =>
            xs.map((x) => {
              const o = byCoord.get(`${x}|${y}`);
              const isSelected = selected && o?.id === selected.id;
              return (
                <button
                  key={`${x}|${y}`}
                  title={o ? `${o.name} (${x}|${y}) ${o.points} pts` : `${x}|${y}`}
                  onClick={() => {
                    setSelected(o ?? null);
                    setDeployOpen(false);
                  }}
                  className={`h-5 w-5 sm:h-6 sm:w-6 ${o ? KIND_STYLE[outpostKind(o)] : 'bg-slate-950 hover:bg-slate-800'} ${
                    isSelected ? 'ring-2 ring-white' : ''
                  } ${x % 100 === 0 || y % 100 === 0 ? 'opacity-90' : ''}`}
                />
              );
            })
          )}
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-slate-400">
          {Object.entries(KIND_LABEL).map(([k, label]) => (
            <span key={k} className="flex items-center gap-1">
              <span className={`inline-block h-3 w-3 ${KIND_STYLE[k]}`} /> {label}
            </span>
          ))}
        </div>
      </div>

      <aside className="flex min-w-64 flex-1 flex-col gap-3">
        {!selected && <p className="text-sm text-slate-500">Select an outpost on the grid.</p>}
        {selected && (
          <div className="flex flex-col gap-2 rounded border border-slate-800 p-4">
            <h2 className="text-lg font-semibold">{selected.name}</h2>
            <p className="font-mono text-sm text-slate-400">
              {selected.x}|{selected.y} · {selected.points} pts
            </p>
            <p className="text-sm">{KIND_LABEL[outpostKind(selected)]}</p>
            {selected.owner_name && <p className="text-sm text-slate-400">Commander: {selected.owner_name}</p>}
            {selected.bonus_type && BONUSES[selected.bonus_type] && (
              <p className="text-sm text-violet-300">
                {BONUSES[selected.bonus_type].name}: {BONUSES[selected.bonus_type].description}
              </p>
            )}
            {selected.is_own ? (
              <Link href={`/outpost/${selected.id}`} className="text-sm text-sky-400 hover:underline">
                Open command view
              </Link>
            ) : (
              <button
                onClick={() => setDeployOpen(true)}
                className="w-fit rounded bg-rose-700 px-3 py-1 text-sm font-medium text-white hover:bg-rose-600"
              >
                Deploy Mobile Infantry
              </button>
            )}
          </div>
        )}
      </aside>

      {deployOpen && selected && !selected.is_own && (
        <DeployModal target={selected} origins={origins} onClose={() => setDeployOpen(false)} />
      )}
    </div>
  );
}

function DeployModal({
  target,
  origins,
  onClose,
}: {
  target: SectorOutpost;
  origins: Origin[];
  onClose: () => void;
}) {
  const sorted = [...origins].sort(
    (a, b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y)
  );
  const [originId, setOriginId] = useState(sorted[0]?.id ?? '');
  const origin = origins.find((o) => o.id === originId) ?? sorted[0];
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [state, action, pending] = useActionState(launchAttack, { ok: false } as ActionState);

  const slowest = getSlowestUnitSpeed(counts);
  const travelMs = origin && slowest > 0 ? getTravelDurationMs(origin, target, slowest) : 0;

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <form
        action={action}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col gap-3 rounded border border-slate-700 bg-slate-950 p-5"
      >
        <h2 className="text-lg font-semibold">
          Deploy against {target.name} ({target.x}|{target.y})
        </h2>
        <input type="hidden" name="targetId" value={target.id} />
        <label className="flex flex-col gap-1 text-sm">
          From
          <select
            name="originId"
            value={originId}
            onChange={(e) => setOriginId(e.target.value)}
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1"
          >
            {sorted.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.x}|{o.y}) · {Math.hypot(o.x - target.x, o.y - target.y).toFixed(1)} fields
              </option>
            ))}
          </select>
        </label>
        {UNIT_ORDER.map((key) => {
          const available = origin?.units[key] ?? 0;
          return (
            <label key={key} className="flex items-center justify-between gap-2 text-sm">
              <span>
                {UNITS[key].name} <span className="text-slate-500">({available} available)</span>
              </span>
              <span className="flex items-center gap-2">
                <input
                  name={`unit_${key}`}
                  type="number"
                  min={0}
                  max={available}
                  value={counts[key] ?? 0}
                  onChange={(e) =>
                    setCounts((c) => ({ ...c, [key]: Math.min(available, Math.max(0, Number(e.target.value) || 0)) }))
                  }
                  className="w-24 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono"
                />
                <button type="button" className="text-xs text-sky-400" onClick={() => setCounts((c) => ({ ...c, [key]: available }))}>
                  all
                </button>
              </span>
            </label>
          );
        })}
        <p className="font-mono text-xs text-slate-400">
          Travel time: {travelMs > 0 ? formatDuration(travelMs / 1000) : '—'}
        </p>
        {state.error && <p className="text-sm text-rose-400">{state.error}</p>}
        {state.ok && <p className="text-sm text-emerald-400">{state.message}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded border border-slate-700 px-3 py-1 text-sm">
            Close
          </button>
          <button
            disabled={pending || slowest === 0}
            className="rounded bg-rose-700 px-3 py-1 text-sm font-medium text-white hover:bg-rose-600 disabled:opacity-50"
          >
            {pending ? 'Launching…' : 'Launch attack'}
          </button>
        </div>
      </form>
    </div>
  );
}

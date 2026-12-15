'use client';

import { useActionState, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { launchAttack, type ActionState } from '@/app/actions/game-actions';
import { UNITS, UNIT_ORDER } from '@/game/config/entities';
import { BONUSES } from '@/game/config/bonuses';
import { formatDuration, getSlowestUnitSpeed, getTravelDurationMs, sectorName } from '@/game/math/formulas';
import type { SectorOutpost } from '@/lib/game/queries';
import { Countdown } from './countdown';
import { Alert, Badge, Card, EmptyState, btn, cx, input, label as labelCls, link } from './ui';

export interface TroopMovement {
  id: number;
  kind: 'ARMY_ARRIVE' | 'ARMY_RETURN';
  executeAt: string;
  originName: string;
  targetId: string | null;
  target: { name: string; x: number; y: number } | null;
  units: Record<string, number>;
}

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
  own: 'bg-indigo-500 hover:bg-indigo-400',
  rival: 'bg-red-500 hover:bg-red-400',
  abandoned: 'bg-gray-500 hover:bg-gray-400',
  anomaly: 'bg-purple-500 hover:bg-purple-400',
};

const KIND_TONE = { own: 'indigo', rival: 'red', abandoned: 'gray', anomaly: 'purple' } as const;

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
  movements,
}: {
  center: { x: number; y: number };
  radius: number;
  outposts: SectorOutpost[];
  origins: Origin[];
  movements: TroopMovement[];
}) {
  const [selected, setSelected] = useState<SectorOutpost | null>(null);
  const [deployOpen, setDeployOpen] = useState(false);

  const byCoord = useMemo(() => {
    const map = new Map<string, SectorOutpost>();
    for (const o of outposts) map.set(`${o.x}|${o.y}`, o);
    return map;
  }, [outposts]);

  const incomingTargets = useMemo(
    () => new Set(movements.filter((m) => m.kind === 'ARMY_ARRIVE' && m.targetId).map((m) => m.targetId as string)),
    [movements]
  );

  const xs = Array.from({ length: radius * 2 + 1 }, (_, i) => center.x - radius + i);
  const ys = Array.from({ length: radius * 2 + 1 }, (_, i) => center.y - radius + i);
  const step = radius * 2 + 1;
  const nav = (dx: number, dy: number) => `/sector?x=${center.x + dx}&y=${center.y + dy}`;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:flex-row lg:px-8">
      <div className="flex flex-col items-center gap-4">
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl/7 font-bold text-white sm:tracking-tight">Sector {sectorName(center.x, center.y)}</h1>
            <p className="mt-1 font-mono text-sm text-gray-400">
              Centered on {center.x}|{center.y}
            </p>
          </div>
          <span className="isolate inline-flex rounded-md shadow-xs">
            {[
              { href: nav(-step, 0), label: 'West', glyph: '◀', cls: 'rounded-l-md' },
              { href: nav(0, -step), label: 'North', glyph: '▲', cls: '-ml-px' },
              { href: nav(0, step), label: 'South', glyph: '▼', cls: '-ml-px' },
              { href: nav(step, 0), label: 'East', glyph: '▶', cls: '-ml-px rounded-r-md' },
            ].map((n) => (
              <Link
                key={n.label}
                href={n.href}
                aria-label={`Pan ${n.label}`}
                className={cx(
                  'relative inline-flex items-center bg-white/10 px-3 py-2 text-sm text-gray-300 inset-ring inset-ring-gray-700 hover:bg-white/20 hover:text-white focus:z-10',
                  n.cls
                )}
              >
                {n.glyph}
              </Link>
            ))}
          </span>
        </div>
        <div
          className="grid gap-px overflow-hidden rounded-lg bg-white/5 outline -outline-offset-1 outline-white/10"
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
                  className={`relative h-5 w-5 sm:h-6 sm:w-6 ${o ? KIND_STYLE[outpostKind(o)] : 'bg-gray-900 hover:bg-gray-800'} ${
                    isSelected ? 'z-10 ring-2 ring-white' : ''
                  } ${x % 100 === 0 || y % 100 === 0 ? 'opacity-90' : ''}`}
                >
                  {o && incomingTargets.has(o.id) && (
                    <span className="absolute inset-0 animate-pulse rounded-sm ring-2 ring-yellow-300" aria-label="Attack inbound" />
                  )}
                </button>
              );
            })
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {Object.entries(KIND_LABEL).map(([k, label]) => (
            <Badge key={k} tone={KIND_TONE[k as keyof typeof KIND_TONE]} dot>
              {label}
            </Badge>
          ))}
        </div>
      </div>

      <aside className="flex min-w-72 flex-1 flex-col gap-8">
        {!selected && (
          <Card title="Target">
            <EmptyState>Select an outpost on the grid.</EmptyState>
          </Card>
        )}
        {selected && (
          <Card
            title={selected.name}
            description={
              <span className="font-mono">
                {selected.x}|{selected.y} · {selected.points} pts
              </span>
            }
            action={
              <Badge tone={KIND_TONE[outpostKind(selected) as keyof typeof KIND_TONE]} dot>
                {KIND_LABEL[outpostKind(selected)]}
              </Badge>
            }
          >
            <dl className="divide-y divide-white/5 text-sm">
              {selected.owner_name && (
                <div className="flex justify-between gap-x-4 py-2">
                  <dt className="text-gray-400">Commander</dt>
                  <dd className="text-white">{selected.owner_name}</dd>
                </div>
              )}
              {selected.bonus_type && BONUSES[selected.bonus_type] && (
                <div className="flex justify-between gap-x-4 py-2">
                  <dt className="text-gray-400">{BONUSES[selected.bonus_type].name}</dt>
                  <dd className="text-right text-purple-300">{BONUSES[selected.bonus_type].description}</dd>
                </div>
              )}
            </dl>
            <div className="mt-4">
              {selected.is_own ? (
                <Link href={`/outpost/${selected.id}`} className={cx(link, 'text-sm')}>
                  Open command view <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <button onClick={() => setDeployOpen(true)} className={cx(btn.danger, btn.sm)}>
                  Deploy Mobile Infantry
                </button>
              )}
            </div>
          </Card>
        )}
        <MovementsPanel movements={movements} />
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/80 p-4" onClick={onClose}>
      <form
        action={action}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="deploy-title"
        className="flex w-full max-w-lg flex-col gap-5 rounded-lg bg-gray-800 px-4 pt-5 pb-4 shadow-xl outline -outline-offset-1 outline-white/10 sm:p-6"
      >
        <div>
          <h2 id="deploy-title" className="text-base font-semibold text-white">
            Deploy against {target.name}
          </h2>
          <p className="mt-1 font-mono text-sm text-gray-400">
            {target.x}|{target.y}
          </p>
        </div>
        <input type="hidden" name="targetId" value={target.id} />
        <div>
          <label htmlFor="deploy-origin" className={labelCls}>
            From
          </label>
          <select
            id="deploy-origin"
            name="originId"
            value={originId}
            onChange={(e) => setOriginId(e.target.value)}
            className={cx(input, 'mt-2 *:bg-gray-800')}
          >
            {sorted.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} ({o.x}|{o.y}) · {Math.hypot(o.x - target.x, o.y - target.y).toFixed(1)} fields
              </option>
            ))}
          </select>
        </div>
        {UNIT_ORDER.map((key) => {
          const available = origin?.units[key] ?? 0;
          return (
            <label key={key} className="flex items-center justify-between gap-3 text-sm">
              <span className="text-white">
                {UNITS[key].name} <span className="text-gray-400">({available} available)</span>
              </span>
              <span className="flex items-center rounded-md bg-white/5 pr-1.5 outline-1 -outline-offset-1 outline-white/10 focus-within:outline-2 focus-within:-outline-offset-2 focus-within:outline-indigo-500">
                <input
                  name={`unit_${key}`}
                  type="number"
                  min={0}
                  max={available}
                  value={counts[key] ?? 0}
                  onChange={(e) =>
                    setCounts((c) => ({ ...c, [key]: Math.min(available, Math.max(0, Number(e.target.value) || 0)) }))
                  }
                  className="w-24 bg-transparent py-1.5 pl-3 font-mono text-white focus:outline-none sm:text-sm/6"
                />
                <button
                  type="button"
                  className="shrink-0 rounded-sm px-1.5 font-mono text-xs text-gray-400 inset-ring inset-ring-white/10 hover:text-white"
                  onClick={() => setCounts((c) => ({ ...c, [key]: available }))}
                >
                  all
                </button>
              </span>
            </label>
          );
        })}
        <ArrivalPreview travelMs={travelMs} />
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.ok && (
          <div className="rounded-md bg-green-500/10 p-4 text-sm outline -outline-offset-1 outline-green-500/20">
            <p className="font-medium text-green-300">{state.message}</p>
            {state.arrivesAt && (
              <p className="mt-1">
                Time until attack:{' '}
                <span className="text-lg text-yellow-300">
                  <Countdown key={state.arrivesAt} to={state.arrivesAt} refreshOnDone={false} doneLabel="Attack landed" />
                </span>
                <span className="block text-xs text-gray-400" suppressHydrationWarning>
                  Lands at {formatClock(new Date(state.arrivesAt))}
                </span>
              </p>
            )}
          </div>
        )}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className={cx(btn.secondary, btn.sm)}>
            Close
          </button>
          <button disabled={pending || slowest === 0} className={cx(btn.danger, btn.sm)}>
            {pending ? 'Launching…' : 'Launch attack'}
          </button>
        </div>
      </form>
    </div>
  );
}

function formatClock(date: Date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/** Travel time plus a live "lands at" clock that advances while the dialog is open. */
function ArrivalPreview({ travelMs }: { travelMs: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (travelMs <= 0) {
    return <p className="font-mono text-xs text-gray-400">Select troops to see the time until attack.</p>;
  }
  return (
    <p className="font-mono text-xs text-gray-400">
      Time until attack: <span className="text-white">{formatDuration(travelMs / 1000)}</span> · lands at{' '}
      <span className="text-white" suppressHydrationWarning>{formatClock(new Date(now + travelMs))}</span> if sent now
    </p>
  );
}

function MovementsPanel({ movements }: { movements: TroopMovement[] }) {
  return (
    <Card title="Troop movements">
      {movements.length === 0 && <EmptyState>No troops in the field.</EmptyState>}
      <ul role="list" className="-my-2 divide-y divide-white/5 text-sm">
        {movements.map((m) => {
          const units = Object.entries(m.units)
            .filter(([, n]) => n > 0)
            .map(([k, n]) => `${n} ${UNITS[k]?.name ?? k}`)
            .join(', ');
          return (
            <li key={m.id} className="flex items-start justify-between gap-3 py-3">
              <span className="text-gray-300">
                <Badge tone={m.kind === 'ARMY_ARRIVE' ? 'red' : 'green'} dot>
                  {m.kind === 'ARMY_ARRIVE' ? 'Attack' : 'Return'}
                </Badge>{' '}
                {m.kind === 'ARMY_ARRIVE' ? `${m.originName} → ` : ''}
                {m.target ? `${m.target.name} (${m.target.x}|${m.target.y})` : 'unknown target'}
                {m.kind === 'ARMY_RETURN' && ` → ${m.originName}`}
                <span className="mt-1 block text-xs text-gray-500">{units}</span>
              </span>
              <span className="shrink-0 text-right text-gray-300">
                <Countdown to={m.executeAt} />
                <span className="mt-1 block text-xs text-gray-500" suppressHydrationWarning>
                  {m.kind === 'ARMY_ARRIVE' ? 'until attack' : 'until home'}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

'use client';

import { useState } from 'react';
import { markReportRead } from '@/app/actions/game-actions';
import { RESOURCES, RESOURCE_LABELS, UNITS } from '@/game/config/entities';
import type { BattleReportRow } from '@/lib/game/queries';
import { Badge, cx } from './ui';

type Place = { name: string; x: number; y: number };
type Units = Record<string, number>;

function UnitTable({ title, sent, survived }: { title: string; sent: Units; survived: Units }) {
  const keys = Object.keys(sent ?? {});
  return (
    <div className="rounded-md bg-white/5 p-4 outline -outline-offset-1 outline-white/10">
      <h4 className="text-sm/6 font-semibold text-white">{title}</h4>
      {keys.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">No troops</p>
      ) : (
        <table className="mt-2 min-w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-gray-500">
              <th className="pb-1 font-medium">Unit</th>
              <th className="pb-1 text-right font-medium">Sent</th>
              <th className="pb-1 text-right font-medium">Lost</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k}>
                <td className="py-1 text-gray-300">{UNITS[k]?.name ?? k}</td>
                <td className="py-1 text-right font-mono text-white">{sent[k]}</td>
                <td className="py-1 text-right font-mono text-red-400">−{sent[k] - (survived?.[k] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function ReportItem({ report, userId }: { report: BattleReportRow; userId: string }) {
  const isAttacker = report.attacker_owner_id === userId;
  const [read, setRead] = useState(isAttacker ? report.attacker_read : report.defender_read);
  const d = report.report_data as {
    luck: number;
    morale: number;
    wall_level: number;
    attacker: Place;
    defender: Place;
    attacker_sent: Units;
    attacker_survived: Units;
    defender_had: Units;
    defender_survived: Units;
    loot: Record<string, number>;
  };
  const won = (report.outcome === 'attacker_win') === isAttacker;

  return (
    <li>
      <details
        className="group"
        onToggle={(e) => {
          if ((e.target as HTMLDetailsElement).open && !read) {
            setRead(true);
            void markReportRead(report.id);
          }
        }}
      >
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 px-4 py-4 hover:bg-white/2.5 sm:px-6 [&::-webkit-details-marker]:hidden">
          <Badge tone={won ? 'green' : 'red'} dot>
            {won ? 'Victory' : 'Defeat'}
          </Badge>
          <span className={cx('min-w-0 flex-1 text-sm/6', read ? 'text-gray-400' : 'font-semibold text-white')}>
            {d.attacker.name} <span className="font-mono text-gray-500">({d.attacker.x}|{d.attacker.y})</span> attacks{' '}
            {d.defender.name} <span className="font-mono text-gray-500">({d.defender.x}|{d.defender.y})</span>
          </span>
          {!read && <Badge tone="indigo">New</Badge>}
          <span className="text-xs/5 text-gray-500" suppressHydrationWarning>
            {new Date(report.created_at).toLocaleString()}
          </span>
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" className="size-5 text-gray-500 group-open:rotate-90">
            <path
              fillRule="evenodd"
              d="M8.22 5.22a.75.75 0 0 1 1.06 0l4.25 4.25a.75.75 0 0 1 0 1.06l-4.25 4.25a.75.75 0 0 1-1.06-1.06L11.94 10 8.22 6.28a.75.75 0 0 1 0-1.06Z"
              clipRule="evenodd"
            />
          </svg>
        </summary>
        <div className="flex flex-col gap-4 border-t border-white/5 bg-gray-900/40 px-4 py-5 sm:px-6">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-white/10 sm:grid-cols-4">
            {[
              { name: 'Outcome', value: report.outcome === 'attacker_win' ? 'Attacker won' : 'Defender held' },
              { name: 'Luck', value: `${d.luck > 0 ? '+' : ''}${d.luck}%` },
              { name: 'Morale', value: `${d.morale}%` },
              { name: 'Fortifications', value: `Level ${d.wall_level}` },
            ].map((s) => (
              <div key={s.name} className="bg-gray-900 px-4 py-3">
                <dt className="text-xs/5 font-medium text-gray-400">{s.name}</dt>
                <dd className="mt-1 font-mono text-sm font-medium text-white">{s.value}</dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-4 sm:grid-cols-2">
            <UnitTable title="Attacker" sent={d.attacker_sent} survived={d.attacker_survived} />
            <UnitTable title="Defender" sent={d.defender_had} survived={d.defender_survived} />
          </div>
          {report.outcome === 'attacker_win' && (
            <p className="text-sm text-gray-400">
              <span className="font-semibold text-white">Loot</span>{' '}
              <span className="font-mono">
                {RESOURCES.map((r) => `${RESOURCE_LABELS[r]} ${d.loot?.[r] ?? 0}`).join(' · ')}
              </span>
            </p>
          )}
        </div>
      </details>
    </li>
  );
}

'use client';

import { useState } from 'react';
import { markReportRead } from '@/app/actions/game-actions';
import { RESOURCES, RESOURCE_LABELS, UNITS } from '@/game/config/entities';
import type { BattleReportRow } from '@/lib/game/queries';

type Place = { name: string; x: number; y: number };
type Units = Record<string, number>;

function UnitTable({ title, sent, survived }: { title: string; sent: Units; survived: Units }) {
  const keys = Object.keys(sent ?? {});
  return (
    <div>
      <h4 className="text-xs uppercase text-slate-500">{title}</h4>
      {keys.length === 0 ? (
        <p className="text-sm text-slate-500">No troops</p>
      ) : (
        <table className="text-sm">
          <tbody>
            {keys.map((k) => (
              <tr key={k}>
                <td className="pr-4">{UNITS[k]?.name ?? k}</td>
                <td className="pr-4 font-mono">{sent[k]}</td>
                <td className="font-mono text-rose-400">−{sent[k] - (survived?.[k] ?? 0)}</td>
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
    <li className="rounded border border-slate-800">
      <details
        onToggle={(e) => {
          if ((e.target as HTMLDetailsElement).open && !read) {
            setRead(true);
            void markReportRead(report.id);
          }
        }}
      >
        <summary className="flex cursor-pointer items-center gap-3 px-4 py-2">
          <span className={`h-2 w-2 rounded-full ${won ? 'bg-emerald-400' : 'bg-rose-500'}`} />
          <span className={read ? 'text-slate-400' : 'font-semibold'}>
            {d.attacker.name} ({d.attacker.x}|{d.attacker.y}) attacks {d.defender.name} ({d.defender.x}|{d.defender.y})
          </span>
          <span className="ml-auto text-xs text-slate-500" suppressHydrationWarning>
            {new Date(report.created_at).toLocaleString()}
          </span>
        </summary>
        <div className="flex flex-col gap-3 border-t border-slate-800 px-4 py-3">
          <p className="text-sm">
            {report.outcome === 'attacker_win' ? 'The attacker won.' : 'The defender held.'} Luck{' '}
            <span className="font-mono">{d.luck > 0 ? '+' : ''}{d.luck}%</span> · Morale{' '}
            <span className="font-mono">{d.morale}%</span> · Fortifications level{' '}
            <span className="font-mono">{d.wall_level}</span>
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <UnitTable title="Attacker" sent={d.attacker_sent} survived={d.attacker_survived} />
            <UnitTable title="Defender" sent={d.defender_had} survived={d.defender_survived} />
          </div>
          {report.outcome === 'attacker_win' && (
            <p className="font-mono text-sm">
              Loot: {RESOURCES.map((r) => `${RESOURCE_LABELS[r]} ${d.loot?.[r] ?? 0}`).join(' · ')}
            </p>
          )}
        </div>
      </details>
    </li>
  );
}

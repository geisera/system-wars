import { Suspense } from 'react';
import { ReportItem } from '@/components/report-item';
import { card } from '@/components/ui';
import { requireUser, type BattleReportRow } from '@/lib/game/queries';

export default function ReportsPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-white/10 pb-6">
        <h1 className="text-2xl/7 font-bold text-white sm:text-3xl sm:tracking-tight">Battle &amp; raid reports</h1>
        <p className="mt-2 text-sm/6 text-gray-400">Engagements involving your outposts, newest first.</p>
      </div>
      <Suspense fallback={<p className="mt-6 text-sm/6 text-gray-500">Decrypting reports…</p>}>
        <ReportList />
      </Suspense>
    </div>
  );
}

async function ReportList() {
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from('battle_reports')
    .select('id, attacker_owner_id, defender_owner_id, outcome, report_data, attacker_read, defender_read, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);

  const reports = (data ?? []) as BattleReportRow[];
  if (reports.length === 0) return <p className="mt-6 text-sm/6 text-gray-500">No engagements yet.</p>;

  return (
    <ul role="list" className={`mt-6 divide-y divide-white/5 overflow-hidden ${card}`}>
      {reports.map((r) => (
        <ReportItem key={r.id} report={r} userId={user.id} />
      ))}
    </ul>
  );
}

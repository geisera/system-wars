import { Suspense } from 'react';
import { ReportItem } from '@/components/report-item';
import { requireUser, type BattleReportRow } from '@/lib/game/queries';

export default function ReportsPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-6">
      <h1 className="mb-4 text-2xl font-semibold">Battle &amp; raid reports</h1>
      <Suspense fallback={<p className="text-slate-500">Decrypting reports…</p>}>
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
  if (reports.length === 0) return <p className="text-slate-500">No engagements yet.</p>;

  return (
    <ul className="flex flex-col gap-2">
      {reports.map((r) => (
        <ReportItem key={r.id} report={r} userId={user.id} />
      ))}
    </ul>
  );
}

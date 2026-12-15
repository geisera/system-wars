import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/game/queries';
import { SpawnForm } from './spawn-form';

export default function OnboardingPage() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="font-mono text-2xl tracking-widest text-sky-300">CHOOSE YOUR FRONTIER</h1>
      <p className="text-slate-400">
        New commanders land on the expanding rim around the core at 500|500. Pick a quadrant; two
        neutral outposts will be charted within 4–8 fields of your landing zone.
      </p>
      <Suspense fallback={<p className="text-slate-500">Loading…</p>}>
        <Gate />
      </Suspense>
    </main>
  );
}

async function Gate() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from('villages').select('id').eq('owner_id', user.id).limit(1);
  if (data && data.length > 0) redirect(`/outpost/${data[0].id}`);
  return <SpawnForm defaultName={user.email?.split('@')[0] ?? ''} />;
}

import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/game/queries';
import { HeroBackdrop, card, eyebrow } from '@/components/ui';
import { SpawnForm } from './spawn-form';

export default function OnboardingPage() {
  return (
    <main className="relative isolate flex flex-1 flex-col justify-center overflow-hidden px-6 py-16 lg:px-8">
      <HeroBackdrop />
      <div className="mx-auto w-full max-w-2xl">
        <p className={eyebrow}>Deployment</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-pretty text-white sm:text-5xl">Choose your frontier</h1>
        <p className="mt-6 text-lg/8 text-gray-400">
          New commanders land on the expanding rim around the core at 500|500. Pick a quadrant; two neutral outposts will be
          charted within 4–8 fields of your landing zone.
        </p>
        <div className={`mt-10 ${card} px-6 py-8 sm:px-8`}>
          <Suspense fallback={<p className="text-sm/6 text-gray-500">Loading…</p>}>
            <Gate />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function Gate() {
  const { supabase, user } = await requireUser();
  const { data } = await supabase.from('villages').select('id').eq('owner_id', user.id).limit(1);
  if (data && data.length > 0) redirect(`/outpost/${data[0].id}`);
  return <SpawnForm defaultName={user.email?.split('@')[0] ?? ''} />;
}

import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { HeroBackdrop, Logo, btn, cx } from '@/components/ui';

const FEATURES = [
  { name: 'Build.', description: 'Raise eight facilities, from the Command Bunker to Perimeter Fortifications.' },
  { name: 'Recruit.', description: 'Train Mobile Infantry in the Infantry Garrison to defend and raid.' },
  { name: 'Conquer.', description: 'Strike Abandoned and Anomaly Outposts across a 1000×1000 sector grid.' },
];

export default function Home() {
  return (
    <main className="relative isolate flex flex-1 overflow-hidden">
      <HeroBackdrop />
      <div className="mx-auto flex max-w-7xl flex-1 flex-col justify-center px-6 py-24 sm:py-32 lg:px-8">
        <div className="mx-auto max-w-2xl lg:mx-0">
          <Logo className="h-11 w-auto" />
          <div className="mt-16">
            <span className="rounded-full bg-indigo-500/10 px-3 py-1 text-sm/6 font-semibold text-indigo-400 ring-1 ring-indigo-500/25 ring-inset">
              Frontier open
            </span>
          </div>
          <h1 className="mt-10 text-5xl font-semibold tracking-tight text-pretty text-white sm:text-7xl">System Wars</h1>
          <p className="mt-8 text-lg font-medium text-pretty text-gray-400 sm:text-xl/8">
            Hold the frontier. Build your outpost, recruit Mobile Infantry, and raid Abandoned and Anomaly Outposts across a
            1000×1000 sector grid.
          </p>
          <div className="mt-10 flex items-center gap-x-6">
            <Suspense fallback={<p className="text-sm/6 text-gray-500">Establishing uplink…</p>}>
              <Entry />
            </Suspense>
          </div>
          <dl className="mt-16 grid max-w-xl grid-cols-1 gap-y-6 text-base/7 text-gray-400 lg:max-w-none">
            {FEATURES.map((f) => (
              <div key={f.name}>
                <dt className="inline font-semibold text-white">{f.name}</dt> <dd className="inline">{f.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </main>
  );
}

async function Entry() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <>
        <Link href="/login" className={cx(btn.primary, btn.md)}>
          Sign in to deploy
        </Link>
        <Link href="/login" className="text-sm/6 font-semibold text-white">
          Enlist <span aria-hidden="true">→</span>
        </Link>
      </>
    );
  }

  const { data } = await supabase
    .from('villages')
    .select('id')
    .eq('owner_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1);

  redirect(data && data.length > 0 ? `/outpost/${data[0].id}` : '/onboarding');
}

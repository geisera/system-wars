import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="font-mono text-3xl tracking-widest text-sky-300">SYSTEM WARS</h1>
      <p className="text-slate-400">
        Hold the frontier. Build your outpost, recruit Mobile Infantry, and raid Abandoned and Anomaly
        Outposts across a 1000×1000 sector grid.
      </p>
      <Suspense fallback={<p className="text-slate-500">Establishing uplink…</p>}>
        <Entry />
      </Suspense>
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
      <Link href="/login" className="w-fit rounded bg-sky-600 px-4 py-2 font-medium text-white hover:bg-sky-500">
        Sign in to deploy
      </Link>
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

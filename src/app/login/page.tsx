import { Suspense } from 'react';
import { AuthForm } from './auth-form';

export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="font-mono text-2xl tracking-widest text-sky-300">COMMAND UPLINK</h1>
      <Suspense fallback={null}>
        <ConfirmedNotice searchParams={searchParams} />
      </Suspense>
      <AuthForm />
    </main>
  );
}

async function ConfirmedNotice({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (sp.confirmed !== '1') return null;
  return <p className="text-sm text-emerald-400">Email confirmed. Sign in to continue.</p>;
}

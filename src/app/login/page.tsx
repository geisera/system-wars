import { Suspense } from 'react';
import { Alert, HeroBackdrop, Logo, card } from '@/components/ui';
import { AuthForm } from './auth-form';

export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <main className="relative isolate flex flex-1 flex-col justify-center overflow-hidden px-6 py-12 lg:px-8">
      <HeroBackdrop />
      <div className="sm:mx-auto sm:w-full sm:max-w-sm">
        <Logo className="mx-auto h-10 w-auto" />
        <h2 className="mt-10 text-center text-2xl/9 font-bold tracking-tight text-white">Command uplink</h2>
        <p className="mt-2 text-center text-sm/6 text-gray-400">Sign in, or enlist with a new email and password.</p>
      </div>
      <div className={`mt-10 sm:mx-auto sm:w-full sm:max-w-md ${card} px-6 py-10 sm:px-10`}>
        <Suspense fallback={null}>
          <ConfirmedNotice searchParams={searchParams} />
        </Suspense>
        <AuthForm />
      </div>
    </main>
  );
}

async function ConfirmedNotice({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (sp.confirmed !== '1') return null;
  return (
    <div className="mb-6">
      <Alert tone="success">Email confirmed. Sign in to continue.</Alert>
    </div>
  );
}

import { AuthForm } from './auth-form';

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="font-mono text-2xl tracking-widest text-sky-300">COMMAND UPLINK</h1>
      <AuthForm />
    </main>
  );
}

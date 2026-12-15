import Link from 'next/link';
import { signOut } from '@/app/actions/auth-actions';

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <nav className="flex items-center gap-6 border-b border-slate-800 bg-slate-950 px-6 py-3 text-sm">
        <Link href="/" className="font-mono tracking-widest text-sky-300">
          SYSTEM WARS
        </Link>
        <Link href="/" className="text-slate-300 hover:text-white">Outpost</Link>
        <Link href="/sector" className="text-slate-300 hover:text-white">Sector</Link>
        <Link href="/reports" className="text-slate-300 hover:text-white">Reports</Link>
        <form action={signOut} className="ml-auto">
          <button className="text-slate-500 hover:text-slate-200">Sign out</button>
        </form>
      </nav>
      <div className="flex-1">{children}</div>
    </div>
  );
}

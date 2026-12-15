import { Suspense } from 'react';
import Link from 'next/link';
import { signOut } from '@/app/actions/auth-actions';
import { NavLinkList, NavLinks } from '@/components/nav-links';
import { Logo } from '@/components/ui';

export default function GameLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <nav className="relative border-b border-white/10 bg-gray-800/50 after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-px after:bg-white/10">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-x-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-x-2.5">
            <Logo />
            <span className="hidden text-sm font-semibold tracking-widest text-white sm:inline">SYSTEM WARS</span>
          </Link>
          <div className="ml-2 sm:ml-6">
            <Suspense fallback={<NavLinkList pathname="" />}>
              <NavLinks />
            </Suspense>
          </div>
          <form action={signOut} className="ml-auto">
            <button className="rounded-md px-3 py-2 text-sm font-medium text-gray-400 hover:bg-white/5 hover:text-white">
              Sign out
            </button>
          </form>
        </div>
      </nav>
      <div className="flex-1">{children}</div>
    </div>
  );
}

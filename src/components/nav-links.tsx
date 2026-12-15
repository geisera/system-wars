'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx } from './ui';

const NAV = [
  {
    name: 'Outpost',
    href: '/',
    match: (p: string) => p === '/' || p.startsWith('/outpost'),
    icon: 'm2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25',
  },
  {
    name: 'Sector',
    href: '/sector',
    match: (p: string) => p.startsWith('/sector'),
    icon: 'M9 6.75V15m6-6v8.25m.503 3.498 4.875-2.437c.381-.19.622-.58.622-1.006V4.82c0-.836-.88-1.38-1.628-1.006l-3.869 1.934c-.317.159-.69.159-1.006 0L9.503 3.252a1.125 1.125 0 0 0-1.006 0L3.622 5.689C3.24 5.88 3 6.27 3 6.695V19.18c0 .836.88 1.38 1.628 1.006l3.869-1.934c.317-.159.69-.159 1.006 0l4.994 2.497c.317.158.69.158 1.006 0Z',
  },
  {
    name: 'Reports',
    href: '/reports',
    match: (p: string) => p.startsWith('/reports'),
    icon: 'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z',
  },
];

export function NavLinks() {
  return <NavLinkList pathname={usePathname()} />;
}

/** Static render used while the current path streams in. */
export function NavLinkList({ pathname }: { pathname: string }) {
  return (
    <div className="flex items-baseline gap-x-1 sm:gap-x-2">
      {NAV.map((item) => {
        const current = item.match(pathname);
        return (
          <Link
            key={item.name}
            href={item.href}
            aria-current={current ? 'page' : undefined}
            className={cx(
              current ? 'bg-gray-950/50 text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white',
              'flex items-center gap-x-2 rounded-md px-3 py-2 text-sm font-medium'
            )}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true" className="hidden size-5 shrink-0 sm:block">
              <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
            </svg>
            {item.name}
          </Link>
        );
      })}
    </div>
  );
}

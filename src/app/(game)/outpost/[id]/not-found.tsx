import Link from 'next/link';
import { btn, cx } from '@/components/ui';

export default function OutpostNotFound() {
  return (
    <main className="grid min-h-full place-items-center px-6 py-24 sm:py-32 lg:px-8">
      <div className="text-center">
        <p className="text-base font-semibold text-indigo-400">404</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance text-white sm:text-5xl">Outpost not found</h1>
        <p className="mt-6 text-lg font-medium text-pretty text-gray-400">That outpost is not under your command.</p>
        <div className="mt-10 flex items-center justify-center">
          <Link href="/" className={cx(btn.primary, btn.md)}>
            Return to your outpost
          </Link>
        </div>
      </div>
    </main>
  );
}

/** Shared class tokens and primitives matching the Tailwind Plus dark design language. */

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

const btnBase =
  'inline-flex items-center justify-center gap-x-1.5 rounded-md font-semibold shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export const btn = {
  primary: cx(btnBase, 'bg-indigo-500 text-white hover:bg-indigo-400 focus-visible:outline-indigo-500'),
  secondary: cx(btnBase, 'bg-white/10 text-white inset-ring inset-ring-white/5 hover:bg-white/20 focus-visible:outline-white/20'),
  danger: cx(btnBase, 'bg-red-500 text-white hover:bg-red-400 focus-visible:outline-red-500'),
  md: 'px-3.5 py-2.5 text-sm',
  sm: 'px-3 py-2 text-sm',
  xs: 'px-2.5 py-1.5 text-xs',
};

export const link = 'font-semibold text-indigo-400 hover:text-indigo-300';

export const input =
  'block w-full rounded-md bg-white/5 px-3 py-1.5 text-base text-white outline-1 -outline-offset-1 outline-white/10 placeholder:text-gray-500 focus:outline-2 focus:-outline-offset-2 focus:outline-indigo-500 sm:text-sm/6';

export const label = 'block text-sm/6 font-medium text-white';

export const card = 'rounded-lg bg-gray-800/50 outline -outline-offset-1 outline-white/10';

export const eyebrow = 'text-base/7 font-semibold text-indigo-400';

const BADGE_TONES = {
  gray: 'bg-gray-400/10 text-gray-400 inset-ring-gray-400/20 fill-gray-400',
  indigo: 'bg-indigo-400/10 text-indigo-400 inset-ring-indigo-400/30 fill-indigo-400',
  green: 'bg-green-400/10 text-green-400 inset-ring-green-500/20 fill-green-400',
  red: 'bg-red-400/10 text-red-400 inset-ring-red-400/20 fill-red-400',
  yellow: 'bg-yellow-400/10 text-yellow-500 inset-ring-yellow-400/20 fill-yellow-400',
  purple: 'bg-purple-400/10 text-purple-400 inset-ring-purple-400/30 fill-purple-400',
  cyan: 'bg-cyan-400/10 text-cyan-400 inset-ring-cyan-400/30 fill-cyan-400',
} as const;

export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({ tone = 'gray', dot, children }: { tone?: BadgeTone; dot?: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-x-1.5 rounded-full px-2 py-1 text-xs font-medium inset-ring',
        BADGE_TONES[tone]
      )}
    >
      {dot && (
        <svg viewBox="0 0 6 6" aria-hidden="true" className="size-1.5">
          <circle r={3} cx={3} cy={3} />
        </svg>
      )}
      {children}
    </span>
  );
}

export function Card({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx(card, className)}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/10 px-4 py-4 sm:px-6">
          <div>
            <h2 className="text-base/7 font-semibold text-white">{title}</h2>
            {description && <p className="mt-1 text-sm/6 text-gray-400">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={cx('px-4 py-4 sm:px-6', bodyClassName)}>{children}</div>
    </section>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="text-sm/6 text-gray-500">{children}</p>;
}

export function Alert({ tone, children }: { tone: 'error' | 'success'; children: React.ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        'rounded-md p-3 text-sm/6 outline -outline-offset-1',
        tone === 'error' ? 'bg-red-500/15 text-red-300 outline-red-500/25' : 'bg-green-500/10 text-green-300 outline-green-500/20'
      )}
    >
      {children}
    </div>
  );
}

/** Decorative grid + glow backdrop from the hero templates. */
export function HeroBackdrop() {
  return (
    <>
      <svg
        aria-hidden="true"
        className="absolute inset-0 -z-10 size-full mask-[radial-gradient(100%_100%_at_top_right,white,transparent)] stroke-white/10"
      >
        <defs>
          <pattern id="sw-hero-grid" x="50%" y={-1} width={200} height={200} patternUnits="userSpaceOnUse">
            <path d="M.5 200V.5H200" fill="none" />
          </pattern>
        </defs>
        <svg x="50%" y={-1} className="overflow-visible fill-gray-800/20">
          <path d="M-200 0h201v201h-201Z M600 0h201v201h-201Z M-400 600h201v201h-201Z M200 800h201v201h-201Z" strokeWidth={0} />
        </svg>
        <rect fill="url(#sw-hero-grid)" width="100%" height="100%" strokeWidth={0} />
      </svg>
      <div
        aria-hidden="true"
        className="absolute top-10 left-[calc(50%-4rem)] -z-10 transform-gpu blur-3xl sm:left-[calc(50%-18rem)] lg:top-[calc(50%-30rem)] lg:left-48 xl:left-[calc(50%-24rem)]"
      >
        <div
          style={{
            clipPath:
              'polygon(73.6% 51.7%, 91.7% 11.8%, 100% 46.4%, 97.4% 82.2%, 92.5% 84.9%, 75.7% 64%, 55.3% 47.5%, 46.5% 49.4%, 45% 62.9%, 50.3% 87.2%, 21.3% 64.1%, 0.1% 100%, 5.4% 51.1%, 21.4% 63.9%, 58.9% 0.2%, 73.6% 51.7%)',
          }}
          className="aspect-1108/632 w-277 bg-linear-to-r from-[#80caff] to-[#4f46e5] opacity-20"
        />
      </div>
    </>
  );
}

/** Brand mark: a simple chevron insignia. */
export function Logo({ className = 'h-8 w-auto' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cx('text-indigo-500', className)} fill="none">
      <path d="M16 3 4 9v8c0 6.6 5.1 11.4 12 12 6.9-.6 12-5.4 12-12V9L16 3Z" fill="currentColor" fillOpacity={0.2} />
      <path d="M16 3 4 9v8c0 6.6 5.1 11.4 12 12 6.9-.6 12-5.4 12-12V9L16 3Z" stroke="currentColor" strokeWidth={1.5} />
      <path d="m10 14 6 4 6-4M10 19l6 4 6-4" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

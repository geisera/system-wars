import Link from 'next/link';

export default function OutpostNotFound() {
  return (
    <div className="px-6 py-10">
      <p className="mb-2">That outpost is not under your command.</p>
      <Link href="/" className="text-sky-400 hover:underline">Return to your outpost</Link>
    </div>
  );
}

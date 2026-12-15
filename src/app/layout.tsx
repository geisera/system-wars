import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'System Wars',
  description: 'Persistent multiplayer military science fiction strategy.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full bg-gray-900 antialiased">
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}

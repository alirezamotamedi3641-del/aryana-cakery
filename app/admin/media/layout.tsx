import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Media Management Dashboard | Aryana Cakery',
  description: 'Private media management dashboard for Aryana Cakery.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function AdminMediaLayout({ children }: { children: React.ReactNode }) {
  return children;
}

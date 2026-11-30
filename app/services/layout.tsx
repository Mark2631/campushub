import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Campus Services | CampusTrader',
  description: 'Discover campus services published by CampusTrader management after provider review. Confirm availability, scope and price before making arrangements.',
  alternates: { canonical: 'https://campus-trader.vercel.app/services' },
  openGraph: {
    title: 'Campus Services | CampusTrader',
    description: 'A managed directory of services for campus communities in Kenya.',
    url: 'https://campus-trader.vercel.app/services',
    siteName: 'CampusTrader',
    type: 'website',
  },
};

export default function ServicesLayout({ children }: { children: ReactNode }) {
  return children;
}

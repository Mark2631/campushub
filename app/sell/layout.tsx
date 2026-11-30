import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Partner with CampusTrader | Suppliers and Service Providers',
  description: 'Contact CampusTrader management to submit products or services for review before catalogue publication.',
  alternates: {
    canonical: 'https://campus-trader.vercel.app/sell',
  },
  openGraph: {
    title: 'Partner with CampusTrader | Suppliers and Service Providers',
    description: 'Submit products and services for review by CampusTrader management before catalogue publication.',
    url: 'https://campus-trader.vercel.app/sell',
    siteName: 'CampusTrader',
    type: 'website',
  },
};

export default function SellLayout({ children }: { children: ReactNode }) {
  return children;
}

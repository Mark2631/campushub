import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Partner with CampusTrader | Student Marketplace Kenya',
  description: 'Contact CampusTrader management to submit products or services for review before catalogue publication.',
  alternates: {
    canonical: 'https://campus-trader.vercel.app/sell',
  },
  openGraph: {
    title: 'Partner with CampusTrader | Student Marketplace Kenya',
    description: 'List products and services for students and campus communities across Kenya.',
    url: 'https://campus-trader.vercel.app/sell',
    siteName: 'CampusTrader',
    type: 'website',
  },
};

export default function SellLayout({ children }: { children: ReactNode }) {
  return children;
}

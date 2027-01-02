import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Sell on CampusTrader | Meru Marketplace',
  description: 'Send product details and authentic photos to CampusTrader on WhatsApp. We review submissions before publishing products to buyers in Meru and Meru University.',
  alternates: {
    canonical: 'https://campustrader.co.ke/sell',
  },
  openGraph: {
    title: 'Sell on CampusTrader | Student Marketplace Kenya',
    description: 'Submit products and services for review by CampusTrader in Meru County, Kenya.',
    url: 'https://campustrader.co.ke/sell',
    siteName: 'CampusTrader',
    type: 'website',
  },
};

export default function SellLayout({ children }: { children: ReactNode }) {
  return children;
}

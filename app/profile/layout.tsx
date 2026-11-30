import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Account | CampusTrader',
  description: 'CampusTrader buyers can browse, save products and track orders without creating a customer profile.',
};

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return children;
}

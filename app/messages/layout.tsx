import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Enquiries | CampusTrader',
  description: 'Review your saved order enquiries to CampusTrader.',
};

export default function MessagesLayout({ children }: { children: ReactNode }) {
  return children;
}

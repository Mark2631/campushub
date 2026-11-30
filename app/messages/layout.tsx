import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Messages | CampusTrader',
  description: 'Buyer-seller messaging has been replaced with management-led WhatsApp support and guest order tracking.',
};

export default function MessagesLayout({ children }: { children: ReactNode }) {
  return children;
}

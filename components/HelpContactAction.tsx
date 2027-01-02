'use client';

import { MessageCircle } from 'lucide-react';
import { campusTraderWhatsAppLink } from '../lib/contact';
import { trackAnalyticsEvent } from '../lib/analytics';

export default function HelpContactAction() {
  return (
    <a
      href={campusTraderWhatsAppLink('Hello CampusTrader. I have a question about a product or order.')}
      onClick={() => trackAnalyticsEvent('contact', { contact_type: 'whatsapp_support' })}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:border-blue-300 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:border-white/10 dark:bg-[#0f172a] dark:text-slate-100"
    >
      <MessageCircle className="size-4" aria-hidden="true" />
      Contact CampusTrader on WhatsApp
    </a>
  );
}

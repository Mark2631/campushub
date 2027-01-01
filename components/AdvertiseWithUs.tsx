'use client';

import { MessageCircle } from 'lucide-react';
import { CAMPUS_TRADER_PHONE_DISPLAY, campusTraderWhatsAppLink } from '../lib/contact';
import { trackAnalyticsEvent } from '../lib/analytics';

export default function AdvertiseWithUs() {
  return (
    <section
      aria-label="Advertise or request through CampusTrader"
      className="mb-5 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-[#111827] px-4 py-3 shadow-sm dark:border-white/[0.08] dark:bg-[#111827] sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0">
        <p className="text-sm font-semibold text-white">Advertise or request anything from CampusTrader</p>
        <p className="mt-1 text-xs text-slate-300">Direct WhatsApp support · {CAMPUS_TRADER_PHONE_DISPLAY}</p>
      </div>
      <a
        href={campusTraderWhatsAppLink('Hi CampusTrader, I would like to advertise or request something.')}
        onClick={() => trackAnalyticsEvent('generate_lead', { lead_type: 'advertise_or_request' })}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with CampusTrader on WhatsApp"
        className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#111827]"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        <span>Chat with me</span>
      </a>
    </section>
  );
}

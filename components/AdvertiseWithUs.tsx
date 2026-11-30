'use client';

import { MessageCircle } from 'lucide-react';

const advertisingWhatsAppUrl =
  'https://wa.me/254745706087?text=' +
  encodeURIComponent('Hi, I would like to advertise a product or service on CampusTrader.');

export default function AdvertiseWithUs() {
  return (
    <section
      aria-label="Advertise with us"
      className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950"
    >
      <p className="min-w-0 text-sm font-medium text-zinc-800 dark:text-zinc-100">
        Advertise with us
      </p>
      <a
        href={advertisingWhatsAppUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Send an advertising enquiry on WhatsApp to +254 745 706 087"
        className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        <span>+254 745 706 087</span>
      </a>
    </section>
  );
}

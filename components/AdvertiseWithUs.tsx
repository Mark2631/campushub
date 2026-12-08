'use client';

import { MessageCircle } from 'lucide-react';

const advertisingWhatsAppUrl =
  'https://wa.me/254745706087?text=' +
  encodeURIComponent('Hi, I would like to advertise a product or service on CampusTrader.');

export default function AdvertiseWithUs() {
  return (
    <section
      aria-label="Advertise with us"
      className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-[#121824] px-3 py-3 shadow-sm dark:border-white/[0.07] dark:bg-[#121824]"
    >
      <p className="min-w-0 text-sm font-medium text-sm font-semibold text-white">
        Advertise with us
      </p>
      <a
        href={advertisingWhatsAppUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat with us on WhatsApp about advertising"
        className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg bg-gradient-to-r from-[#3978ff] to-[#984dff] px-3 py-2 text-xs font-semibold text-white shadow-[0_5px_18px_rgba(106,83,255,0.22)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        <span>Chat with me</span>
      </a>
    </section>
  );
}

'use client';

import { MessageCircle, PackagePlus } from 'lucide-react';

const publicWhatsAppNumber = '07457066087';
const advertisingWhatsAppUrl: string | null = null;

export default function AdvertiseWithUs() {
  return (
    <section
      aria-labelledby="advertise-with-us-title"
      className="mb-5 overflow-hidden rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-white to-emerald-50 p-4 shadow-sm dark:border-blue-900/60 dark:from-blue-950/50 dark:via-slate-950 dark:to-emerald-950/30 sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <PackagePlus className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">For suppliers and service providers</p>
            <h2 id="advertise-with-us-title" className="mt-1 text-lg font-bold text-slate-950 dark:text-white">Advertise with us</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
              Have a product or service students should know about? Send us the details and photos. We review suitable offers and publish selected listings on CampusTrader.
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">WhatsApp: {publicWhatsAppNumber} · confirm number to activate chat</p>
          </div>
        </div>
        {advertisingWhatsAppUrl ? (
          <a
            href={advertisingWhatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Advertise with CampusTrader on WhatsApp"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            Advertise on WhatsApp
          </a>
        ) : (
          <span aria-disabled="true" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-50 px-5 py-3 text-sm font-bold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            WhatsApp link pending number confirmation
          </span>
        )}
      </div>
    </section>
  );
}

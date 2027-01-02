'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MessageCircle, PackageCheck } from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import { campusTraderWhatsAppLink, CAMPUS_TRADER_PHONE_DISPLAY } from '../../lib/contact';

export default function OrdersPage() {
  const [reference, setReference] = useState('');

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-xl px-3 pb-10 pt-6 sm:px-5 sm:pt-8">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400"><ArrowLeft className="size-4" /> Back to catalogue</Link>
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-[#0f172a]">
          <span className="flex size-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300"><PackageCheck className="size-6" /></span>
          <h1 className="mt-4 text-2xl font-bold">Your CampusTrader order</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Orders are placed as a guest. CampusTrader confirms stock, delivery charges and timing with you directly on WhatsApp. Keep the order reference shown after checkout.</p>
          <label className="mt-5 block text-xs font-semibold">Order reference<input value={reference} onChange={e=>setReference(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,24))} placeholder="e.g. CTG-00001" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal uppercase dark:border-white/10 dark:bg-[#0b111b]" /></label>
          <a href={campusTraderWhatsAppLink(`Hello CampusTrader. Please help me with order ${reference.trim() || '[enter order reference]'}.`)} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white"><MessageCircle className="size-4" /> Ask about my order on WhatsApp</a>
          <p className="mt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">CampusTrader: {CAMPUS_TRADER_PHONE_DISPLAY}</p>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

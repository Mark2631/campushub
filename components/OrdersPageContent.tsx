'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft, Package, ShieldCheck } from 'lucide-react';
import BottomNav from './BottomNav';
import Header from './Header';
import OrdersActivity from './OrdersActivity';
import useUser from '../hooks/useUser';

type Props = { initialView: 'buying' | 'selling' };

export default function OrdersPageContent({ initialView }: Props) {
  const { user, loading } = useUser();
  const [activeTab, setActiveTab] = useState(initialView);

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#090d16] dark:text-white">
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-5 sm:py-8">
        <Link href="/profile" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-600 dark:text-zinc-400 dark:hover:text-blue-300">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Profile
        </Link>
        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600 dark:text-violet-300">Manage · Payments & orders</p>
          <h1 className="mt-2 text-3xl font-bold">Orders</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-zinc-400">Your purchase requests, payment verification and fulfillment updates in one place.</p>
        </div>

        {user ? (
          <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 dark:border-white/[0.07] dark:bg-[#121824]">
            <div className="flex items-center gap-3">
              <ShieldCheck className="size-5 text-blue-500" aria-hidden="true" />
              <h2 className="font-bold">How order status works</h2>
            </div>
            <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-zinc-400">CampusTrader coordinates supplier availability and delivery. A payment request or screenshot is not proof of payment; an order is marked secured only after the payment is verified by the backend.</p>
          </section>
        ) : null}

        {user ? (
          <section aria-label="Request shortcuts" className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setActiveTab('buying')} className="rounded-2xl border border-indigo-100 bg-indigo-50 p-4 text-left transition hover:border-indigo-300 dark:border-indigo-400/15 dark:bg-indigo-400/[0.07]">
              <span className="block text-sm font-bold text-indigo-700 dark:text-violet-200">My requests</span>
              <span className="mt-1 block text-xs leading-5 text-indigo-700/70 dark:text-violet-200/70">Orders you placed</span>
            </button>
            <button type="button" onClick={() => setActiveTab('selling')} className="rounded-2xl border border-violet-100 bg-violet-50 p-4 text-left transition hover:border-violet-300 dark:border-violet-400/15 dark:bg-violet-400/[0.07]">
              <span className="block text-sm font-bold text-violet-700 dark:text-violet-200">Incoming requests</span>
              <span className="mt-1 block text-xs leading-5 text-violet-700/70 dark:text-violet-200/70">Requests for your listings</span>
            </button>
          </section>
        ) : null}

        <div role="tablist" aria-label="Orders" className="mt-6 grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {(['buying', 'selling'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              id={`orders-tab-${tab}`}
              aria-selected={activeTab === tab}
              aria-controls="orders-panel"
              onClick={() => setActiveTab(tab)}
              className={`rounded-xl px-3 py-3 text-sm font-semibold capitalize ${activeTab === tab ? 'bg-gradient-to-r from-[#3978ff] to-[#984dff] text-white shadow-[0_5px_18px_rgba(106,83,255,0.22)]' : 'text-slate-500 dark:text-zinc-400'}`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div id="orders-panel" role="tabpanel" aria-labelledby={`orders-tab-${activeTab}`}>
          {loading ? (
            <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">Checking your session…</section>
          ) : user ? (
            <OrdersActivity userId={user.id} activeTab={activeTab} />
          ) : (
            <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <Package className="mx-auto size-10 text-slate-400" aria-hidden="true" />
              <h2 className="mt-4 text-lg font-bold">Sign in to view orders</h2>
              <Link href={`/signin?next=${encodeURIComponent('/orders')}`} className="mt-5 inline-flex rounded-2xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-5 py-3 text-sm font-semibold text-white">Sign in</Link>
            </section>
          )}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}

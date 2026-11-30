'use client';

import { useState } from 'react';
import Link from 'next/link';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import { supabase } from '../../lib/supabase';

type GuestOrderStatus = {
  order_number: string;
  listing_title: string;
  quantity: number;
  total_amount: number;
  campus: string;
  fulfillment_method: string;
  order_status: string;
  updated_at: string;
};

function statusLabel(value: string) {
  return value.replace(/_/g, ' ').replace(/\\b\\w/g, (letter) => letter.toUpperCase());
}

export default function OrdersPage() {
  const [reference, setReference] = useState('');
  const [token, setToken] = useState('');
  const [order, setOrder] = useState<GuestOrderStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function lookup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    setOrder(null);
    const { data, error } = await supabase.rpc('get_guest_marketplace_order_status', {
      p_order_number: reference.trim(),
      p_tracking_token: token.trim(),
    });
    setBusy(false);
    const row = (Array.isArray(data) ? data[0] : data) as GuestOrderStatus | null;
    if (error || !row?.order_number) {
      setMessage('No matching order was found. Check the order reference and private tracking token.');
      return;
    }
    setOrder(row);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900 dark:bg-slate-950 dark:text-white">
      <Header />
      <main className="mx-auto max-w-xl px-4 py-8 sm:py-12">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-300">CampusTrader</p>
        <h1 className="mt-2 text-3xl font-bold">Track your order</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">No account is needed. Use the order reference and private tracking token shown when you placed your request.</p>

        <form onSubmit={lookup} className="mt-6 grid gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <label className="grid gap-1 text-sm font-semibold">Order reference
            <input required value={reference} onChange={(event) => setReference(event.target.value)} placeholder="CTG-000001" autoCapitalize="characters" className="rounded-xl border border-slate-200 bg-white px-3 py-3 font-mono font-normal outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950" />
          </label>
          <label className="grid gap-1 text-sm font-semibold">Private tracking token
            <input required value={token} onChange={(event) => setToken(event.target.value)} placeholder="Paste the token from your order confirmation" className="rounded-xl border border-slate-200 bg-white px-3 py-3 font-mono text-xs font-normal outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950" />
          </label>
          {message ? <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">{message}</p> : null}
          <button type="submit" disabled={busy} className="rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Checking…' : 'Find my order'}</button>
        </form>

        {order ? (
          <section className="mt-5 rounded-3xl border border-emerald-200 bg-white p-5 dark:border-emerald-900 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-sm font-bold">{order.order_number}</p>
              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-200">{statusLabel(order.order_status)}</span>
            </div>
            <h2 className="mt-4 text-lg font-bold">{order.listing_title}</h2>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-slate-500 dark:text-slate-400">Quantity</dt><dd className="mt-1 font-semibold">{order.quantity}</dd></div>
              <div><dt className="text-slate-500 dark:text-slate-400">Request total</dt><dd className="mt-1 font-semibold">KSh {Number(order.total_amount).toLocaleString('en-KE')}</dd></div>
              <div><dt className="text-slate-500 dark:text-slate-400">Campus</dt><dd className="mt-1 font-semibold">{order.campus}</dd></div>
              <div><dt className="text-slate-500 dark:text-slate-400">Handover</dt><dd className="mt-1 font-semibold">{statusLabel(order.fulfillment_method)}</dd></div>
            </dl>
            <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">A pending request is not a confirmed purchase. CampusTrader confirms supplier availability, item condition, final price and collection or delivery arrangements before acceptance. Payment is cash at handover.</p>
          </section>
        ) : null}

        <Link href="/" className="mt-6 inline-flex text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">Continue browsing</Link>
      </main>
      <BottomNav />
    </div>
  );
}

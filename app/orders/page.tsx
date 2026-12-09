'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import useUser from '../../hooks/useUser';
import { supabase } from '../../lib/supabase';

type Enquiry = {
  id: string;
  items: Array<{ listing_id: string; title: string; quantity: number; unit_price: number | null; line_total: number | null }>;
  item_count: number;
  displayed_subtotal: number;
  status: 'new' | 'contacted' | 'converted' | 'closed';
  created_at: string;
  contacted_at: string | null;
  closed_at: string | null;
};

const money = (value: number) => 'KSh ' + Number(value || 0).toLocaleString('en-KE');

function statusLabel(status: Enquiry['status']) {
  if (status === 'new') return 'Awaiting CampusTrader review';
  if (status === 'contacted') return 'CampusTrader has followed up';
  if (status === 'converted') return 'Converted after manual confirmation';
  return 'Closed';
}

export default function OrdersPage() {
  const { user, loading } = useUser();
  const [rows, setRows] = useState<Enquiry[]>([]);
  const [loadingRows, setLoadingRows] = useState(true);
  const [error, setError] = useState('');

  const loadEnquiries = useCallback(async () => {
    if (!user) return;
    const { data, error: queryError } = await supabase
      .from('whatsapp_order_enquiries')
      .select('id,items,item_count,displayed_subtotal,status,created_at,contacted_at,closed_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (queryError) {
      setError('Your enquiry history could not be loaded. Refresh and try again.');
      setRows([]);
    } else {
      setError('');
      setRows((data || []) as Enquiry[]);
    }
    setLoadingRows(false);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadEnquiries();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [user, loadEnquiries]);

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-950 dark:bg-slate-950 dark:text-white">
      <Header />
      <main className="mx-auto max-w-3xl px-4 pb-10 pt-24">
        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-300">Your activity</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Your enquiries</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">Review the cart enquiries you have sent to CampusTrader. An enquiry is not a confirmed order, payment or delivery booking.</p>
        </div>

        {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Checking your account…</div> : !user ? (
          <section className="rounded-2xl border border-blue-100 bg-blue-50 p-6 dark:border-blue-400/15 dark:bg-blue-400/[0.07]">
            <h2 className="font-bold">Sign in to view your enquiries</h2>
            <p className="mt-2 text-sm text-blue-900/80 dark:text-blue-100/70">Your saved enquiry history is private to your account.</p>
            <Link href="/signin?next=%2Forders" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white">Sign in</Link>
          </section>
        ) : loadingRows ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Loading your enquiries…</div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
            {error}<button onClick={() => { setLoadingRows(true); void loadEnquiries(); }} className="ml-2 font-semibold underline">Retry</button>
          </div>
        ) : rows.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-bold">No enquiries yet</h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Add items to your cart and send an enquiry when you are ready.</p>
            <Link href="/" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white">Browse CampusTrader</Link>
          </section>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500 dark:text-slate-400">{rows.length} recent enquiries</p>
              <button onClick={() => { setLoadingRows(true); void loadEnquiries(); }} className="text-xs font-semibold text-blue-600 underline dark:text-blue-300">Refresh</button>
            </div>
            {rows.map((row) => (
              <article key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-blue-600 dark:text-blue-300">CT-{row.id.slice(0, 8).toUpperCase()}</p>
                    <p className="mt-1 text-xs text-slate-500">{new Date(row.created_at).toLocaleString('en-KE')}</p>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800">{statusLabel(row.status)}</span>
                </div>
                <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                  {row.items.map((item, index) => (
                    <div key={item.listing_id + '-' + index} className="flex items-center justify-between gap-3 px-3 py-3">
                      <div className="min-w-0"><p className="truncate text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs text-slate-500">Quantity: {item.quantity}</p></div>
                      <p className="shrink-0 text-xs font-semibold">{item.line_total == null ? 'Price to confirm' : money(item.line_total)}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-bold">Displayed subtotal: {money(Number(row.displayed_subtotal))}</p>
                  <a href="https://wa.me/254745706087" className="text-xs font-semibold text-blue-600 underline dark:text-blue-300">Contact CampusTrader</a>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}

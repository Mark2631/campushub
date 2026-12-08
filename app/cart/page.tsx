'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Minus, Package, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import useUser from '../../hooks/useUser';
import { readCart, writeCart, type CartItem } from '../../lib/cart';

const kes = (value: number) => `KSh ${value.toLocaleString('en-KE')}`;

export default function CartPage() {
  const { user, loading } = useUser();
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    const sync = () => setItems(readCart());
    sync();
    window.addEventListener('campustrader:cart-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('campustrader:cart-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const total = useMemo(() => items.reduce((sum, item) => sum + (item.price || 0) * item.quantity, 0), [items]);
  const hasUnpricedItems = items.some((item) => !item.price || item.price <= 0);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const update = (next: CartItem[]) => {
    setItems(next);
    writeCart(next);
  };

  function continueInWhatsApp() {
    if (!user || items.length === 0) return;

    const lines = items.map((item, index) => {
      const unitPrice = item.price && item.price > 0 ? kes(item.price) : 'Price to be confirmed';
      const lineTotal = item.price && item.price > 0 ? kes(item.price * item.quantity) : 'To be confirmed';
      return `${index + 1}. ${item.title}\n   Quantity: ${item.quantity}\n   Unit price: ${unitPrice}\n   Line total: ${lineTotal}`;
    });

    const message = [
      'Hello CampusTrader. I would like to enquire about ordering these items:',
      '',
      ...lines,
      '',
      `Displayed items subtotal: ${kes(total)}`,
      'Please confirm current availability, any price changes, delivery or collection options, and the final amount before I pay.',
      'I understand this WhatsApp message is an order enquiry, not a confirmed order or proof of payment.',
    ].join('\n');

    window.location.assign(`https://wa.me/254745706087?text=${encodeURIComponent(message)}`);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#090d16] dark:text-white">
      <Header />
      <main className="mx-auto max-w-3xl px-3 pb-10 pt-6 sm:px-5 sm:pt-8">
        <div className="mb-6 flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-indigo-600 dark:text-violet-300">Your selection</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Your cart</h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{itemCount} {itemCount === 1 ? 'item' : 'items'}</p>
          </div>
          <Link href="/" className="text-xs font-semibold text-indigo-600 transition hover:underline dark:text-violet-300">Continue shopping</Link>
        </div>

        {!loading && !user ? (
          <section className="rounded-[24px] border border-indigo-100 bg-indigo-50 p-5 text-sm leading-6 text-indigo-950 dark:border-indigo-400/15 dark:bg-indigo-400/[0.07] dark:text-indigo-100">
            <ShoppingCart className="size-6" aria-hidden="true" />
            <h2 className="mt-3 font-bold">Sign in to continue</h2>
            <p className="mt-1 text-xs leading-5 text-indigo-900/80 dark:text-indigo-100/70">Your cart is saved on this device. Sign in or create a free account to access your cart and continue with an order enquiry.</p>
            <Link href="/signin?next=%2Fcart" className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-4 text-xs font-bold text-white">Sign in to continue <ArrowRight className="size-4" aria-hidden="true" /></Link>
          </section>
        ) : null}

        {user && items.length === 0 ? (
          <section className="rounded-[24px] border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-white/[0.1] dark:bg-[#121824]">
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-violet-500/10 dark:text-violet-300"><Package className="size-6" aria-hidden="true" /></span>
            <h2 className="mt-4 text-base font-bold">Your cart is empty</h2>
            <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">Add products from the CampusTrader catalogue to get started.</p>
            <Link href="/" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-5 text-xs font-semibold text-white">Explore products <ArrowRight className="size-4" aria-hidden="true" /></Link>
          </section>
        ) : null}

        {user && items.length > 0 ? (
          <div className="space-y-4">
            <div className="space-y-3">
              {items.map((item) => (
                <article key={item.id} className="flex gap-3 rounded-[22px] border border-slate-200 bg-white p-3 shadow-sm dark:border-white/[0.07] dark:bg-[#121824] dark:shadow-none sm:gap-4 sm:p-4">
                  <Link href={`/listing/${item.id}`} aria-label={`View ${item.title}`} className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#0b111b] sm:size-28">
                    {item.image ? <Image src={item.image} alt={item.title} fill sizes="112px" unoptimized className="object-contain p-2" /> : <span className="flex h-full items-center justify-center px-2 text-center text-[10px] text-slate-400">{item.category}</span>}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/listing/${item.id}`} className="line-clamp-2 text-sm font-semibold leading-5 text-slate-950 dark:text-white">{item.title}</Link>
                    <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{item.condition} · {item.category}</p>
                    <p className="mt-2 text-sm font-bold text-indigo-700 dark:text-violet-300">{item.price && item.price > 0 ? kes(item.price) : 'Price on request'}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-white/[0.08] dark:bg-[#0b111b]">
                        <button type="button" onClick={() => update(items.map((entry) => entry.id === item.id ? { ...entry, quantity: Math.max(1, entry.quantity - 1) } : entry))} className="flex size-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-white/[0.06]" aria-label="Decrease quantity"><Minus className="size-3.5" aria-hidden="true" /></button>
                        <span className="min-w-7 text-center text-xs font-semibold tabular-nums">{item.quantity}</span>
                        <button type="button" onClick={() => update(items.map((entry) => entry.id === item.id ? { ...entry, quantity: Math.min(10, entry.quantity + 1) } : entry))} className="flex size-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-40 dark:text-slate-300 dark:hover:bg-white/[0.06]" aria-label="Increase quantity" disabled={item.quantity >= 10}><Plus className="size-3.5" aria-hidden="true" /></button>
                      </div>
                      <button type="button" onClick={() => update(items.filter((entry) => entry.id !== item.id))} className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 transition hover:text-rose-700 dark:text-rose-300"><Trash2 className="size-3.5" aria-hidden="true" /> Remove</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <section className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.07] dark:bg-[#121824] dark:shadow-none">
              <div className="flex items-center justify-between text-sm"><span className="text-slate-500 dark:text-slate-400">Items subtotal</span><strong className="text-lg font-bold">{kes(total)}</strong></div>
              <p className="mt-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">Delivery is not included. CampusTrader will reconfirm availability, any price changes, delivery or collection, and the final amount.</p>
              {hasUnpricedItems ? <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[10px] leading-5 text-amber-800 dark:bg-amber-400/[0.07] dark:text-amber-200">Some items have no displayed price. The team will quote these in WhatsApp before you commit.</p> : null}
              <button type="button" onClick={continueInWhatsApp} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-5 text-sm font-bold text-white shadow-[0_8px_22px_rgba(106,83,255,0.22)] transition hover:brightness-110">
                Continue in WhatsApp <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              <p className="mt-3 text-center text-[10px] leading-5 text-slate-500 dark:text-slate-500">This sends an order enquiry, not a confirmed order or payment. Your order is only confirmed after CampusTrader verifies stock and agrees the final details with you.</p>
            </section>
          </div>
        ) : null}
      </main>
      <BottomNav />
    </div>
  );
}

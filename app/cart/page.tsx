'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Minus, Package, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import useUser from '../../hooks/useUser';
import { supabase } from '../../lib/supabase';
import { readCart, writeCart, type CartItem } from '../../lib/cart';

const kes = (value: number) => `KSh ${value.toLocaleString('en-KE')}`;
const CART_ENQUIRY_KEY = 'campustrader-cart-enquiry-key';
const LAST_ENQUIRY_REF = 'campustrader-last-enquiry-reference';

type EnquiryItem = {
  listing_id: string;
  title: string;
  category: string;
  condition: string;
  quantity: number;
  unit_price: number | null;
  line_total: number | null;
};

export default function CartPage() {
  const { user, loading } = useUser();
  const [items, setItems] = useState<CartItem[]>([]);
  const [enquiryError, setEnquiryError] = useState('');
  const [submittingEnquiry, setSubmittingEnquiry] = useState(false);
  const [lastEnquiryReference, setLastEnquiryReference] = useState('');
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const sync = () => setItems(readCart());
    sync();
    setLastEnquiryReference(window.localStorage.getItem(LAST_ENQUIRY_REF) || '');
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
    idempotencyKeyRef.current = null;
    window.localStorage.removeItem(CART_ENQUIRY_KEY);
    window.localStorage.removeItem(LAST_ENQUIRY_REF);
    setLastEnquiryReference('');
  };

  async function continueInWhatsApp() {
    if (!user || items.length === 0 || submittingRef.current) return;
    submittingRef.current = true;
    setSubmittingEnquiry(true);
    setEnquiryError('');
    const idempotencyKey = idempotencyKeyRef.current ?? window.localStorage.getItem(CART_ENQUIRY_KEY) ?? globalThis.crypto.randomUUID();
    idempotencyKeyRef.current = idempotencyKey;
    window.localStorage.setItem(CART_ENQUIRY_KEY, idempotencyKey);

    try {
      const { data, error } = await supabase.rpc('create_whatsapp_order_enquiry', {
        p_idempotency_key: idempotencyKey,
        p_items: items.map((item) => ({ listing_id: item.id, quantity: item.quantity })),
      });
      const enquiry = Array.isArray(data) ? data[0] : data;
      const canonicalItems = (enquiry?.items || []) as EnquiryItem[];
      const canonicalSubtotal = Number(enquiry?.displayed_subtotal ?? 0);

      if (error || !enquiry?.id || canonicalItems.length === 0) {
        console.error('Could not save WhatsApp order enquiry:', error);
        setEnquiryError('We could not save your enquiry. Please check that the items are still available and try again.');
        submittingRef.current = false;
        setSubmittingEnquiry(false);
        return;
      }

      const reference = 'CT-' + String(enquiry.id).slice(0, 8).toUpperCase();
      const lines = canonicalItems.map((item, index) => {
        const unitPrice = item.unit_price && item.unit_price > 0 ? kes(item.unit_price) : 'Price to be confirmed';
        const lineTotal = item.line_total != null ? kes(item.line_total) : 'To be confirmed';
        return (index + 1) + '. ' + item.title + '\n   Quantity: ' + item.quantity + '\n   Unit price: ' + unitPrice + '\n   Line total: ' + lineTotal;
      });
      const message = [
        'Hello CampusTrader. I would like to enquire about ordering these items:',
        'Enquiry reference: ' + reference, '', ...lines, '',
        'Database-verified displayed subtotal: ' + kes(canonicalSubtotal),
        'Please confirm current availability, any price changes, delivery or collection options, and the final amount before I pay.',
        'I understand this WhatsApp message is an order enquiry, not a confirmed order or proof of payment.',
      ].join('\n');

      // Keep the cart until the customer chooses to clear it. WhatsApp may
      // be closed before the message is sent; the saved idempotency key lets
      // them reopen the same enquiry without creating a duplicate.
      setLastEnquiryReference(reference);
      window.localStorage.setItem(LAST_ENQUIRY_REF, reference);
      submittingRef.current = false;
      setSubmittingEnquiry(false);
      window.location.assign('https://wa.me/254745706087?text=' + encodeURIComponent(message));
    } catch (error) {
      console.error('Could not save WhatsApp order enquiry:', error);
      setEnquiryError('We could not save your enquiry. Please check your connection and try again.');
      submittingRef.current = false;
      setSubmittingEnquiry(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-3xl px-3 pb-10 pt-6 sm:px-5 sm:pt-8">
        <div className="mb-6 flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-blue-600 dark:text-blue-300">Your selection</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Your cart</h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{itemCount} {itemCount === 1 ? 'item' : 'items'}</p>
          </div>
          <div className="flex items-center gap-3">
            {items.length > 0 ? <button type="button" disabled={submittingEnquiry} onClick={() => update([])} className="text-xs font-semibold text-slate-500 transition hover:text-rose-600 disabled:opacity-40 dark:text-slate-400 dark:hover:text-rose-300">Clear cart</button> : null}
            <Link href="/" className="text-xs font-semibold text-blue-600 transition hover:underline dark:text-blue-300">Continue shopping</Link>
          </div>
        </div>

        {!loading && !user ? (
          <section className="rounded-[24px] border border-blue-100 bg-blue-50 p-5 text-sm leading-6 text-blue-950 dark:border-blue-400/15 dark:bg-blue-400/[0.07] dark:text-blue-100">
            <ShoppingCart className="size-6" aria-hidden="true" />
            <h2 className="mt-3 font-bold">Sign in to continue</h2>
            <p className="mt-1 text-xs leading-5 text-blue-900/80 dark:text-blue-100/70">Your cart is saved on this device. Sign in or create a free account to access your cart and continue with an order enquiry.</p>
            <Link href="/signin?next=%2Fcart" className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white">Sign in to continue <ArrowRight className="size-4" aria-hidden="true" /></Link>
          </section>
        ) : null}

        {user && items.length === 0 ? (
          <section className="rounded-[24px] border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-white/[0.1] dark:bg-[#0f172a]">
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300"><Package className="size-6" aria-hidden="true" /></span>
            <h2 className="mt-4 text-base font-bold">Your cart is empty</h2>
            <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">Add products from the CampusTrader catalogue to get started.</p>
            <Link href="/" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white">Explore products <ArrowRight className="size-4" aria-hidden="true" /></Link>
          </section>
        ) : null}

        {user && items.length > 0 ? (
          <div className="space-y-4">
            <div className="space-y-3">
              {items.map((item) => (
                <article key={item.id} className="flex gap-3 rounded-[22px] border border-slate-200 bg-white p-3 shadow-sm dark:border-white/[0.07] dark:bg-[#0f172a] dark:shadow-none sm:gap-4 sm:p-4">
                  <Link href={`/listing/${item.id}`} aria-label={`View ${item.title}`} className="relative size-24 shrink-0 overflow-hidden rounded-2xl bg-slate-100 dark:bg-[#0b111b] sm:size-28">
                    {item.image ? <Image src={item.image} alt={item.title} fill sizes="112px" unoptimized className="object-contain p-2" /> : <span className="flex h-full items-center justify-center px-2 text-center text-[10px] text-slate-400">{item.category}</span>}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link href={`/listing/${item.id}`} className="line-clamp-2 text-sm font-semibold leading-5 text-slate-950 dark:text-white">{item.title}</Link>
                    <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">{item.condition} · {item.category}</p>
                    <p className="mt-2 text-sm font-bold text-blue-700 dark:text-blue-300">{item.price && item.price > 0 ? kes(item.price) : 'Price on request'}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-white/[0.08] dark:bg-[#0b111b]">
                        <button type="button" onClick={() => update(items.map((entry) => entry.id === item.id ? { ...entry, quantity: Math.max(1, entry.quantity - 1) } : entry))} className="flex size-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-white/[0.06]" aria-label="Decrease quantity"><Minus className="size-3.5" aria-hidden="true" /></button>
                        <span className="min-w-7 text-center text-xs font-semibold tabular-nums">{item.quantity}</span>
                        <button type="button" onClick={() => update(items.map((entry) => entry.id === item.id ? { ...entry, quantity: Math.min(10, entry.quantity + 1) } : entry))} className="flex size-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-white/[0.06]" aria-label="Increase quantity" disabled={item.quantity >= 10}><Plus className="size-3.5" aria-hidden="true" /></button>
                      </div>
                      <button type="button" onClick={() => update(items.filter((entry) => entry.id !== item.id))} className="ml-auto inline-flex items-center gap-1 text-[10px] font-semibold text-rose-600 transition hover:text-rose-700 dark:text-rose-300"><Trash2 className="size-3.5" aria-hidden="true" /> Remove</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <section className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.07] dark:bg-[#0f172a] dark:shadow-none">
              <div className="flex items-center justify-between text-sm"><span className="text-slate-500 dark:text-slate-400">Items subtotal</span><strong className="text-lg font-bold">{kes(total)}</strong></div>
              <p className="mt-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">Delivery is not included. CampusTrader will reconfirm availability, any price changes, delivery or collection, and the final amount.</p>
              {hasUnpricedItems ? <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-[10px] leading-5 text-amber-800 dark:bg-amber-400/[0.07] dark:text-amber-200">Some items have no displayed price. The team will quote these in WhatsApp before you commit.</p> : null}
              {lastEnquiryReference ? <p role="status" className="mt-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs leading-5 text-blue-900 dark:border-blue-400/20 dark:bg-blue-400/[0.07] dark:text-blue-100">Enquiry {lastEnquiryReference} is saved. If you did not send the WhatsApp message, you can reopen it below. Your cart stays here until you clear it.</p> : null}
              <button type="button" onClick={continueInWhatsApp} disabled={submittingEnquiry} className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60">
                {submittingEnquiry ? 'Saving enquiry…' : lastEnquiryReference ? 'Reopen WhatsApp enquiry' : 'Continue in WhatsApp'} <ArrowRight className="size-4" aria-hidden="true" />
              </button>
              {enquiryError ? <p role="alert" className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700 dark:bg-rose-400/[0.07] dark:text-rose-200">{enquiryError}</p> : null}
              <p className="mt-3 text-center text-[10px] leading-5 text-slate-500 dark:text-slate-500">This sends an order enquiry, not a confirmed order or payment. Your order is only confirmed after CampusTrader verifies stock and agrees the final details with you.</p>
            </section>
          </div>
        ) : null}
      </main>
      <BottomNav />
    </div>
  );
}

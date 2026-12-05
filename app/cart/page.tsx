'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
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
  const update = (next: CartItem[]) => { setItems(next); writeCart(next); };

  return <div className="min-h-screen bg-slate-50 pb-28 text-slate-900 dark:bg-slate-950 dark:text-white">
    <Header />
    <main className="mx-auto max-w-3xl px-4 pb-10 pt-24">
      <div className="mb-6 flex items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-600">CampusTrader</p><h1 className="mt-1 text-2xl font-bold">Your cart</h1><p className="mt-1 text-sm text-slate-500">{items.length} {items.length === 1 ? 'item' : 'items'}</p></div><Link href="/" className="text-sm font-semibold text-blue-600">Continue shopping</Link></div>
      {!loading && !user ? <section className="rounded-2xl border border-blue-200 bg-blue-50 p-5 text-sm leading-6 text-blue-950 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100">Sign in or create a free account to access your cart and continue to checkout.<Link href="/signin?next=%2Fcart" className="mt-3 block rounded-xl bg-blue-600 px-4 py-3 text-center font-bold text-white">Sign in to continue</Link></section> : null}
      {user && items.length === 0 ? <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900"><h2 className="text-lg font-bold">Your cart is empty</h2><p className="mt-2 text-sm text-slate-500">Add products from the CampusTrader catalogue to get started.</p><Link href="/" className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white">Explore products</Link></section> : null}
      {user && items.length > 0 ? <div className="space-y-4">
        <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {items.map((item) => <article key={item.id} className="flex gap-3 p-4">
            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">{item.image ? <Image src={item.image} alt="" width={96} height={96} unoptimized className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-xs text-slate-400">{item.category}</div>}</div>
            <div className="min-w-0 flex-1"><Link href={`/listing/${item.id}`} className="line-clamp-2 text-sm font-semibold">{item.title}</Link><p className="mt-1 text-xs text-slate-500">{item.condition} · {item.category}</p><p className="mt-2 font-bold text-blue-600">{item.price ? kes(item.price) : 'Price unavailable'}</p>
              <div className="mt-2 flex items-center gap-2"><button type="button" onClick={() => update(items.map((entry) => entry.id === item.id ? { ...entry, quantity: Math.max(1, entry.quantity - 1) } : entry))} className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700" aria-label="Decrease quantity">−</button><span className="min-w-5 text-center text-sm">{item.quantity}</span><button type="button" onClick={() => update(items.map((entry) => entry.id === item.id ? { ...entry, quantity: Math.min(10, entry.quantity + 1) } : entry))} className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700" aria-label="Increase quantity" disabled={item.quantity >= 10}>+</button><button type="button" onClick={() => update(items.filter((entry) => entry.id !== item.id))} className="ml-auto text-xs font-semibold text-red-600">Remove</button></div>
            </div>
          </article>)}
        </div>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><div className="flex justify-between text-sm"><span>Items subtotal</span><strong>{kes(total)}</strong></div><p className="mt-2 text-xs leading-5 text-slate-500">The displayed prices are CampusTrader customer prices. Delivery timing and order terms will be confirmed before checkout.</p><button type="button" disabled className="mt-4 w-full cursor-not-allowed rounded-xl bg-blue-600 px-5 py-4 text-sm font-bold text-white opacity-60">Checkout is being configured</button><p className="mt-2 text-center text-xs text-slate-500">Your cart is saved on this device. Checkout will be enabled after CT&apos;s centralized payment and order workflow is connected.</p></section>
      </div> : null}
    </main>
    <BottomNav />
  </div>;
}

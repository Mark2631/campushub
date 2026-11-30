'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import { supabase } from '../../lib/supabase';

type WishlistListing = {
  id: string;
  title: string;
  price: number | null;
  condition: string | null;
  category: string;
  media_urls: string[] | null;
  campus: string;
};

const STORAGE_KEY = 'campustrader_guest_wishlist';

function readIds() {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export default function WishlistPage() {
  const [listings, setListings] = useState<WishlistListing[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const ids = readIds();
    if (ids.length === 0) {
      setListings([]);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('listings')
      .select('id, title, price, condition, category, media_urls, campus')
      .in('id', ids)
      .eq('status', 'active')
      .is('deleted_at', null);
    if (error) {
      console.error('Wishlist lookup failed:', error);
      setListings([]);
    } else {
      const rows = (data || []) as WishlistListing[];
      const byId = new Map(rows.map((row) => [row.id, row]));
      setListings(ids.flatMap((id) => byId.has(id) ? [byId.get(id)!] : []));
    }
    setLoading(false);
  }, []);

  // Load guest wishlist details after the browser has mounted.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  function remove(id: string) {
    const next = readIds().filter((value) => value !== id);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setListings((current) => current.filter((listing) => listing.id !== id));
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900 dark:bg-slate-950 dark:text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-300">Saved items</p>
        <h1 className="mt-2 text-3xl font-bold">Your wishlist</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Saved on this device. No account is required.</p>
        {loading ? <p className="mt-8 text-sm text-slate-500">Loading saved items…</p> : listings.length === 0 ? (
          <section className="mt-8 rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-bold">Your wishlist is empty</h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Save products while browsing and they will appear here on this device.</p>
            <Link href="/" className="mt-5 inline-flex rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white">Browse catalogue</Link>
          </section>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {listings.map((listing) => (
              <article key={listing.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <Link href={`/listing/${listing.id}`} className="block">
                  <div className="relative aspect-square bg-slate-100 dark:bg-slate-800">
                    {listing.media_urls?.[0] ? <Image src={listing.media_urls[0]} alt={listing.title} fill sizes="(max-width: 640px) 50vw, 25vw" className="object-cover" unoptimized /> : null}
                  </div>
                  <div className="p-3">
                    <p className="line-clamp-2 text-sm font-semibold">{listing.title}</p>
                    <p className="mt-2 font-bold text-blue-700 dark:text-blue-300">{listing.price == null ? 'Price to confirm' : `KSh ${Number(listing.price).toLocaleString('en-KE')}`}</p>
                    <p className="mt-1 text-xs text-slate-500">{listing.condition || 'Condition to confirm'} · {listing.campus}</p>
                  </div>
                </Link>
                <button type="button" onClick={() => remove(listing.id)} className="w-full border-t border-slate-200 px-3 py-2 text-xs font-semibold text-slate-500 hover:text-red-600 dark:border-slate-800">Remove</button>
              </article>
            ))}
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Heart, LoaderCircle, Trash2 } from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import ListingCard from '../../components/ListingCard';
import AuthPromptModal from '../../components/AuthPromptModal';
import useUser from '../../hooks/useUser';
import { supabase } from '../../lib/supabase';
import { getListingById, type Listing } from '../../lib/listings';

export default function SavedPage() {
  const { user, loading } = useUser();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [showAuth, setShowAuth] = useState(false);

  const loadSaved = useCallback(async () => {
    if (!user?.id) {
      setListings([]);
      setLoadingSaved(false);
      return;
    }

    setLoadingSaved(true);
    setError(null);
    try {
      const { data, error: queryError } = await supabase
        .from('saved_listings')
        .select('listing_id')
        .eq('user_id', user.id);

      if (queryError) throw queryError;
      const ids = [...new Set((data || []).map((row) => row.listing_id).filter((id): id is string => typeof id === 'string'))];
      const results = await Promise.all(ids.map((id) => getListingById(id)));
      const activeListings = results
        .map((result) => result.listing)
        .filter((listing): listing is Listing => Boolean(listing && String(listing.status || '').toLowerCase() === 'active'));

      setListings(activeListings);
    } catch (loadError) {
      console.error('Saved products could not be loaded:', loadError);
      setError('Saved products could not be loaded. Refresh and try again.');
    } finally {
      setLoadingSaved(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSaved();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadSaved]);

  async function removeSaved(listingId: string) {
    if (!user?.id || removingId) return;
    setRemovingId(listingId);
    const { error: deleteError } = await supabase
      .from('saved_listings')
      .delete()
      .eq('user_id', user.id)
      .eq('listing_id', listingId);
    setRemovingId(null);

    if (deleteError) {
      console.error('Saved product could not be removed:', deleteError);
      setError('This product could not be removed from Saved. Please retry.');
      return;
    }

    setListings((current) => current.filter((listing) => listing.id !== listingId));
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 dark:bg-[#090d16] dark:text-white">
      <Header />
      <main className="mx-auto max-w-6xl px-3 pb-28 pt-6 sm:px-5 sm:pt-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-indigo-600 dark:text-violet-300">Your collection</p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Saved products</h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Keep the products you want to come back to.</p>
          </div>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-violet-500/10 dark:text-violet-300">
            <Heart className="size-5" aria-hidden="true" />
          </span>
        </div>

        {loading || loadingSaved ? (
          <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => <div key={index} className="aspect-[0.8] animate-pulse rounded-[22px] bg-slate-200 dark:bg-white/[0.05]" />)}
          </div>
        ) : !user ? (
          <section className="mt-7 rounded-[24px] border border-slate-200 bg-white px-6 py-10 text-center dark:border-white/[0.07] dark:bg-[#121824]">
            <Heart className="mx-auto size-8 text-slate-400" aria-hidden="true" />
            <h2 className="mt-3 text-base font-bold">Sign in to see your saved products</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Your saved list stays linked to your account.</p>
            <button type="button" onClick={() => setShowAuth(true)} className="mt-4 rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-5 py-3 text-xs font-semibold text-white">Sign in</button>
          </section>
        ) : error ? (
          <section className="mt-7 rounded-[24px] border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-400/15 dark:bg-amber-400/[0.07] dark:text-amber-200">
            <p>{error}</p>
            <button type="button" onClick={() => void loadSaved()} className="mt-3 rounded-xl border border-current/20 px-3 py-2 text-xs font-semibold">Retry</button>
          </section>
        ) : listings.length === 0 ? (
          <section className="mt-7 rounded-[24px] border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-white/[0.1] dark:bg-[#121824]">
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-violet-500/10 dark:text-violet-300"><Heart className="size-6" aria-hidden="true" /></span>
            <h2 className="mt-4 text-base font-bold">Nothing saved yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-slate-500 dark:text-slate-400">Tap the heart on a product to keep it here for later.</p>
            <Link href="/" className="mt-4 inline-flex rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-5 py-3 text-xs font-semibold text-white">Explore products</Link>
          </section>
        ) : (
          <section className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {listings.map((listing) => (
              <div key={listing.id} className="min-w-0">
                <ListingCard listing={listing} />
                <button
                  type="button"
                  disabled={removingId !== null}
                  onClick={() => void removeSaved(listing.id)}
                  className="mt-2 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 transition hover:border-rose-300 hover:text-rose-600 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#121824] dark:text-slate-400 dark:hover:border-rose-400/30 dark:hover:text-rose-300"
                >
                  {removingId === listing.id ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : <Trash2 className="size-3.5" aria-hidden="true" />}
                  Remove from saved
                </button>
              </div>
            ))}
          </section>
        )}
      </main>
      <BottomNav />
      <AuthPromptModal open={showAuth} next="/saved" onClose={() => setShowAuth(false)} />
    </div>
  );
}

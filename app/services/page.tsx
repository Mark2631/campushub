'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import ListingCard from '../../components/ListingCard';
import useUser from '../../hooks/useUser';
import { getListings, Listing } from '../../lib/listings';

function isService(listing: Listing) {
  return String(listing.listing_type || '').toUpperCase() === 'SERVICE_ENQUIRY'
    || String(listing.condition || '').toLowerCase() === 'service';
}

export default function ServicesPage() {
  const { user, institution } = useUser();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      const campus = user?.id ? institution : 'MUST';
      const result = await getListings(60, 0, campus);
      if (!mounted) return;
      setListings(result.listings.filter((listing) => isService(listing) && listing.status === 'active'));
      setError(result.error || '');
      setLoading(false);
    };
    void load();
    return () => { mounted = false; };
  }, [institution, user?.id]);

  const visible = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return listings;
    return listings.filter((listing) => [listing.title, listing.description, listing.category, listing.location, listing.campus].join(' ').toLowerCase().includes(value));
  }, [listings, query]);

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900 dark:bg-slate-950 dark:text-white">
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-10">
        <Link href="/" className="text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">← Back to products</Link>
        <header className="mt-5 max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">Managed services directory</p>
          <h1 className="mt-2 text-3xl font-bold">Campus services</h1>
          <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-400">Discover services published by CampusTrader management after provider review. Contact management to confirm provider availability, service scope and price before making arrangements.</p>
        </header>

        <div className="mt-6 flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900">
          <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Search services, providers or locations" aria-label="Search services" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400" />
          {query ? <button type="button" onClick={() => setQuery('')} className="text-xs font-semibold text-blue-700 dark:text-blue-300">Clear</button> : null}
        </div>

        {error ? <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100">{error}</p> : null}
        {loading ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, index) => <div key={index} className="aspect-[3/4] animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />)}</div>
        ) : visible.length > 0 ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">{visible.map((listing) => <ListingCard key={listing.id} listing={listing} showCampus />)}</div>
        ) : (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-bold">No matching services</h2>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Management will publish services here after reviewing provider details.</p>
            <Link href="/sell" className="mt-4 inline-flex rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Partner with CampusTrader</Link>
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}

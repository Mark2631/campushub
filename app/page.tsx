'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Coffee,
  Headphones,
  Heart,
  Home as House,
  Package,
  Search,
  SlidersHorizontal,
  Sparkles,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import Header from '../components/Header';
import AdvertiseWithUs from '../components/AdvertiseWithUs';
import BottomNav from '../components/BottomNav';
import ListingCard from '../components/ListingCard';
import SafetyBanner from '../components/SafetyBanner';
import useUser from '../hooks/useUser';
import { getListings, type Listing } from '../lib/listings';
import { readCart, type CartItem } from '../lib/cart';
import { STANDARD_CATEGORIES, listingBelongsToCategory } from '../lib/categories';
import { isSponsoredPlacementActive } from '../lib/listingFreshness';

const pageSize = 24;

type Filters = {
  minPrice: string;
  maxPrice: string;
  condition: string;
  location: string;
  negotiableOnly: boolean;
};

const emptyFilters: Filters = {
  minPrice: '',
  maxPrice: '',
  condition: 'all',
  location: '',
  negotiableOnly: false,
};

const categoryIcons: Record<string, typeof Package> = {
  Electronics: Headphones,
  Fashion: House,
  Books: BookOpen,
  Food: Coffee,
  Services: Wrench,
  Business: Package,
  Furniture: House,
};

function formatKes(value: number) {
  return `KSh ${value.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;
}

function ListingSkeletons() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-[22px] border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#121824]">
          <div className="aspect-square animate-pulse bg-slate-200 dark:bg-white/[0.05]" />
          <div className="space-y-2 p-3">
            <div className="h-2.5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-white/[0.07]" />
            <div className="h-3.5 w-4/5 animate-pulse rounded bg-slate-200 dark:bg-white/[0.07]" />
            <div className="h-3.5 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-white/[0.07]" />
          </div>
        </div>
      ))}
    </div>
  );
}

function CartSummary({ items }: { items: CartItem[] }) {
  const count = items.reduce((total, item) => total + item.quantity, 0);
  const hasCompletePrices = items.every((item) => typeof item.price === 'number' && item.price > 0);
  const subtotal = items.reduce((total, item) => total + (item.price || 0) * item.quantity, 0);

  if (count === 0) return null;

  return (
    <div className="fixed inset-x-3 z-30 mx-auto max-w-xl rounded-[22px] border border-white/10 bg-[#171d2a]/95 p-2.5 shadow-[0_16px_50px_rgba(0,0,0,0.45)] backdrop-blur-xl sm:inset-x-6 sm:p-3"
      style={{ bottom: 'calc(5.6rem + env(safe-area-inset-bottom))' }}
    >
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/[0.07] text-slate-200">
          <Package className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-400">{count} item{count === 1 ? '' : 's'} in your cart</p>
          <p className="truncate text-sm font-bold text-white">{hasCompletePrices ? formatKes(subtotal) : 'Review your cart'}</p>
        </div>
        <Link href="/cart" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-2xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-4 text-sm font-semibold text-white shadow-[0_5px_20px_rgba(106,83,255,0.28)] transition hover:brightness-110">
          Checkout <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

export default function Home() {
  const { user, institution } = useUser();
  const [listings, setListings] = useState<Listing[]>([]);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [, startCategoryTransition] = useTransition();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [loadingListings, setLoadingListings] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showingMeruFallback, setShowingMeruFallback] = useState(false);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      setLoadingListings(true);
      setError(null);
      const primaryInstitution = user?.id ? institution : 'MUST';
      const result = await getListings(pageSize, 0, primaryInstitution);
      let rows = result.listings;
      let loadError = result.error;
      let usedFallback = false;

      if (!loadError && rows.length === 0 && primaryInstitution !== 'MUST') {
        const fallback = await getListings(pageSize, 0, 'MUST');
        if (fallback.listings.length > 0) {
          rows = fallback.listings;
          loadError = fallback.error;
          usedFallback = true;
        }
      }

      if (!mounted) return;
      setListings(rows.filter((listing) => String(listing.status || '').toLowerCase() === 'active'));
      setOffset(rows.length);
      setHasMore(rows.length === pageSize);
      setError(loadError);
      setShowingMeruFallback(usedFallback);
      setLoadingListings(false);
    };

    void load();
    const refresh = () => void load();
    window.addEventListener('campustrader:listings-refresh', refresh);
    return () => {
      mounted = false;
      window.removeEventListener('campustrader:listings-refresh', refresh);
    };
  }, [institution, user?.id]);

  useEffect(() => {
    const requestedCategory = new URLSearchParams(window.location.search).get('category');
    const matchingCategory = STANDARD_CATEGORIES.find((category) => category.toLowerCase() === requestedCategory?.toLowerCase());
    if (matchingCategory) startCategoryTransition(() => setActiveCategory(matchingCategory));
  }, []);

  useEffect(() => {
    const refreshCart = () => setCartItems(readCart());
    refreshCart();
    window.addEventListener('campustrader:cart-updated', refreshCart);
    window.addEventListener('storage', refreshCart);
    return () => {
      window.removeEventListener('campustrader:cart-updated', refreshCart);
      window.removeEventListener('storage', refreshCart);
    };
  }, []);

  const filteredListings = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return listings.filter((listing) => {
      const text = `${listing.title} ${listing.category} ${listing.description || ''} ${listing.location || ''}`.toLowerCase();
      const matchesCategory = activeCategory === 'All' || listingBelongsToCategory(listing, activeCategory);
      const matchesQuery = !normalizedQuery || text.includes(normalizedQuery);
      const price = typeof listing.price === 'number' && listing.price > 0 ? listing.price : null;
      const matchesMin = !filters.minPrice || (price !== null && price >= Number(filters.minPrice));
      const matchesMax = !filters.maxPrice || (price !== null && price <= Number(filters.maxPrice));
      const matchesCondition = filters.condition === 'all' || listing.condition.toLowerCase() === filters.condition.toLowerCase();
      const matchesLocation = !filters.location || (listing.location || '').toLowerCase().includes(filters.location.toLowerCase());
      const matchesNegotiable = !filters.negotiableOnly || listing.negotiable;

      return matchesCategory && matchesQuery && matchesMin && matchesMax && matchesCondition && matchesLocation && matchesNegotiable;
    });
  }, [activeCategory, filters, listings, query]);

  const sponsoredListings = useMemo(
    () => filteredListings.filter((listing) => isSponsoredPlacementActive(listing.is_sponsored, listing.sponsored_until)),
    [filteredListings],
  );

  const featuredListings = useMemo(() => {
    const sponsoredIds = new Set(sponsoredListings.map((listing) => listing.id));
    const remaining = filteredListings
      .filter((listing) => !sponsoredIds.has(listing.id))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return [...sponsoredListings, ...remaining].slice(0, 8);
  }, [filteredListings, sponsoredListings]);

  const recentListings = useMemo(
    () => [...filteredListings].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 6),
    [filteredListings],
  );

  const categoryOptions = ['All', ...STANDARD_CATEGORIES];
  const heroListing = featuredListings.find((listing) => listing.media_urls?.[0]) || featuredListings[0] || null;
  const hasActiveFilters = Boolean(query.trim() || activeCategory !== 'All' || filters.minPrice || filters.maxPrice || filters.location || filters.negotiableOnly || filters.condition !== 'all');

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const { listings: nextRows, error: nextError } = await getListings(pageSize, offset, institution);
    setLoadingMore(false);
    if (nextError) {
      setError(nextError);
      return;
    }
    const activeRows = nextRows.filter((listing) => String(listing.status || '').toLowerCase() === 'active');
    setListings((current) => {
      const next = [...current];
      activeRows.forEach((listing) => {
        if (!next.some((item) => item.id === listing.id)) next.push(listing);
      });
      return next;
    });
    setOffset((current) => current + nextRows.length);
    setHasMore(nextRows.length === pageSize);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 dark:bg-[#090d16] dark:text-[#f4f6fc]">
      <Header />
      <main className="mx-auto w-full max-w-6xl px-3 pb-44 pt-5 sm:px-5 sm:pt-7">
        <section className="mb-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-indigo-600 dark:text-violet-300">Discover</p>
            <h1 className="mt-1 text-[25px] font-bold leading-tight tracking-tight text-slate-950 dark:text-white sm:text-3xl">Premium campus finds</h1>
            <p className="mt-1.5 max-w-lg text-xs leading-5 text-slate-500 dark:text-slate-400 sm:text-sm">Products, services and everyday essentials, coordinated by CampusTrader.</p>
          </div>
          <Link href="/saved" aria-label="Open saved products" className="mb-1 hidden size-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-500 shadow-sm dark:border-white/[0.08] dark:bg-[#121824] dark:text-slate-300 sm:inline-flex">
            <Heart className="size-4" strokeWidth={1.8} aria-hidden="true" />
          </Link>
        </section>

        <section className="mb-4 flex gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition focus-within:border-indigo-400 focus-within:ring-2 focus-within:ring-indigo-500/10 dark:border-white/[0.08] dark:bg-[#121824] dark:shadow-none dark:focus-within:border-violet-500/50">
            <Search className="size-[18px] shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              type="search"
              placeholder="Search products and services..."
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
              aria-label="Search products and services"
            />
            {query ? (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear search" className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                <X className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </label>
          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            aria-label="Open filters"
            className="inline-flex size-[48px] shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-indigo-300 hover:text-indigo-600 dark:border-white/[0.08] dark:bg-[#121824] dark:text-slate-300 dark:shadow-none dark:hover:border-violet-500/50 dark:hover:text-violet-300"
          >
            <SlidersHorizontal className="size-[18px]" aria-hidden="true" />
          </button>
        </section>

        <section id="categories" aria-label="Shop categories" className="mb-5 -mx-3 overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex min-w-max gap-2 pb-1">
            {categoryOptions.map((category) => {
              const Icon = categoryIcons[category] || Package;
              const selected = activeCategory === category;
              return (
                <button
                  type="button"
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  aria-pressed={selected}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition ${
                    selected
                      ? 'border-transparent bg-gradient-to-r from-[#3978ff] to-[#984dff] text-white shadow-[0_5px_18px_rgba(106,83,255,0.22)]'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300 dark:border-white/[0.08] dark:bg-[#121824] dark:text-slate-300 dark:hover:border-violet-500/40'
                  }`}
                >
                  {category !== 'All' ? <Icon className="size-3.5" aria-hidden="true" /> : null}
                  {category}
                </button>
              );
            })}
          </div>
        </section>

        <section className="relative mb-7 overflow-hidden rounded-[26px] border border-indigo-100 bg-gradient-to-br from-[#141c2c] via-[#141629] to-[#20152f] p-5 text-white shadow-[0_16px_48px_rgba(45,54,111,0.12)] dark:border-white/[0.07] dark:shadow-[0_18px_50px_rgba(0,0,0,0.26)] sm:p-7">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-20 size-64 rounded-full bg-blue-500/20 blur-3xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 right-20 size-56 rounded-full bg-violet-500/20 blur-3xl" />
          <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_105px] items-center gap-2 sm:grid-cols-[1fr_220px] sm:gap-5">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.17em] text-violet-200">
                <Sparkles className="size-3" aria-hidden="true" /> The campus shop
              </span>
              <h2 className="mt-3 max-w-md text-[23px] font-bold leading-[1.12] tracking-tight sm:text-[31px]">Good finds. Less hassle.</h2>
              <p className="mt-2 max-w-md text-xs leading-5 text-slate-300 sm:text-sm sm:leading-6">Browse a curated catalogue. CT reviews supplier submissions, confirms availability and coordinates delivery.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href="#catalogue" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-4 text-xs font-semibold text-white shadow-[0_5px_18px_rgba(106,83,255,0.25)] transition hover:brightness-110">
                  Shop curated campus deals <ArrowRight className="size-3.5" aria-hidden="true" />
                </a>
                <Link href="/request" className="inline-flex min-h-10 items-center rounded-xl border border-white/15 bg-white/[0.06] px-4 text-xs font-semibold text-white transition hover:bg-white/[0.1]">
                  Request something
                </Link>
              </div>
            </div>
            <div className="relative mx-auto flex h-32 w-full max-w-[112px] items-center justify-center sm:h-40 sm:max-w-[190px]">
              {heroListing?.media_urls?.[0] ? (
                <div className="absolute inset-0 overflow-hidden rounded-[28px] border border-white/10 bg-white/[0.04] shadow-[0_18px_45px_rgba(0,0,0,0.25)]">
                  <Image src={heroListing.media_urls[0]} alt={heroListing.title} fill sizes="190px" quality={88} className="object-contain p-3" />
                </div>
              ) : (
                <div className="absolute inset-3 flex items-center justify-center rounded-[28px] border border-white/10 bg-white/[0.04]">
                  <div className="flex size-20 items-center justify-center rounded-[28px] bg-gradient-to-br from-blue-500/35 to-violet-500/35 shadow-[0_0_45px_rgba(109,89,255,0.3)]">
                    <Package className="size-10 text-white" strokeWidth={1.45} aria-hidden="true" />
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {showingMeruFallback ? (
          <p className="mb-5 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs leading-5 text-indigo-900 dark:border-indigo-400/15 dark:bg-indigo-400/[0.07] dark:text-indigo-200">
            There are no listings at your selected institution yet. These available catalogue items are from Meru University.
          </p>
        ) : null}

        <section id="catalogue" className="mb-8 scroll-mt-24">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-indigo-600 dark:text-violet-300">Handpicked for campus life</p>
              <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-950 dark:text-white sm:text-xl">
                {activeCategory === 'All' ? 'Featured products' : activeCategory}
              </h2>
            </div>
            <button type="button" onClick={() => { setActiveCategory('All'); setQuery(''); setFilters(emptyFilters); }} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition hover:text-indigo-600 dark:text-slate-400 dark:hover:text-violet-300">
              View all <ChevronRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          {error ? (
            <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/15 dark:bg-amber-400/[0.07] dark:text-amber-200">
              <p className="font-semibold">The catalogue could not be refreshed.</p>
              <p className="mt-1 text-xs">{error}</p>
              <button type="button" onClick={() => window.dispatchEvent(new Event('campustrader:listings-refresh'))} className="mt-3 rounded-xl border border-current/20 px-3 py-2 text-xs font-semibold">Try again</button>
            </div>
          ) : null}

          {loadingListings ? (
            <ListingSkeletons />
          ) : filteredListings.length > 0 ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
                {featuredListings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}
              </div>
              {hasMore ? (
                <div className="mt-5 flex justify-center">
                  <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-indigo-300 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#121824] dark:text-slate-200 dark:shadow-none dark:hover:border-violet-500/40">
                    {loadingMore ? 'Loading products…' : 'Load more products'} <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div className="rounded-[24px] border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-white/[0.1] dark:bg-[#121824]">
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-violet-500/10 dark:text-violet-300">
                <Package className="size-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-950 dark:text-white">
                {listings.length === 0 ? 'The catalogue is being prepared' : 'No matching products'}
              </h3>
              <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-slate-500 dark:text-slate-400">
                {listings.length === 0
                  ? 'New products will appear here as suppliers are reviewed and availability is confirmed.'
                  : 'Try another category or adjust your search and filters.'}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {listings.length === 0 ? (
                  <Link href="/request" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-4 text-xs font-semibold text-white">
                    Request something <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <button type="button" onClick={() => { setActiveCategory('All'); setQuery(''); setFilters(emptyFilters); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200">
                    Clear filters
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {!hasActiveFilters && recentListings.length > 0 ? (
          <section className="mb-8">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-indigo-600 dark:text-violet-300">Fresh from the catalogue</p>
                <h2 className="mt-1 text-lg font-bold text-slate-950 dark:text-white">Recently added</h2>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
              {recentListings.slice(0, 4).map((listing) => <ListingCard key={`recent-${listing.id}`} listing={listing} />)}
            </div>
          </section>
        ) : null}

        {!hasActiveFilters ? (
          <section className="mb-8 flex flex-col gap-4 rounded-[24px] border border-indigo-100 bg-indigo-50 p-4 dark:border-violet-400/15 dark:bg-violet-400/[0.06] sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-indigo-600 dark:text-violet-300">Looking for something specific?</p>
              <h2 className="mt-1 text-base font-bold text-slate-950 dark:text-white">We can help source it.</h2>
              <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">Send a request for a product, repair, laundry, printing or a campus errand.</p>
            </div>
            <Link href="/request" className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-4 text-xs font-semibold text-white">Make a request <ArrowRight className="size-3.5" aria-hidden="true" /></Link>
          </section>
        ) : null}

        {!hasActiveFilters ? (
          <section className="mb-8 rounded-[24px] border border-slate-200 bg-white p-4 dark:border-white/[0.07] dark:bg-[#111824] sm:p-5">
            <div className="mb-4">
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-indigo-600 dark:text-violet-300">Simple by design</p>
              <h2 className="mt-1 text-lg font-bold text-slate-950 dark:text-white">How CampusTrader works</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-300"><Search className="size-4" aria-hidden="true" /></span>
                <div><p className="text-xs font-bold text-slate-900 dark:text-white">1. Browse</p><p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">Explore products and services in the campus catalogue.</p></div>
              </div>
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-300"><CheckCircle2 className="size-4" aria-hidden="true" /></span>
                <div><p className="text-xs font-bold text-slate-900 dark:text-white">2. Place an order</p><p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">Confirm the item and delivery details with CampusTrader.</p></div>
              </div>
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-400/10 dark:text-indigo-300"><Truck className="size-4" aria-hidden="true" /></span>
                <div><p className="text-xs font-bold text-slate-900 dark:text-white">3. We coordinate</p><p className="mt-1 text-[11px] leading-5 text-slate-500 dark:text-slate-400">Availability and delivery are coordinated with you.</p></div>
              </div>
            </div>
          </section>
        ) : null}

        <div className="mb-6">
          <SafetyBanner />
        </div>

        <AdvertiseWithUs />

        <footer className="border-t border-slate-200 py-5 dark:border-white/[0.07]">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">CampusTrader</p>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-slate-500 dark:text-slate-500">A managed campus shopping platform. Supplier submissions are reviewed, availability is confirmed and delivery is coordinated through CampusTrader.</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/help" className="inline-flex text-xs font-semibold text-indigo-600 hover:underline dark:text-violet-300">How it works and safety guidance</Link>
            <Link href="/sell" className="inline-flex text-xs font-semibold text-indigo-600 hover:underline dark:text-violet-300">Submit a supplier item</Link>
          </div>
        </footer>
      </main>

      <CartSummary items={cartItems} />
      <BottomNav />

      {filtersOpen ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center">
          <div role="dialog" aria-modal="true" aria-labelledby="filters-title" className="w-full max-w-md rounded-[26px] border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/[0.08] dark:bg-[#111824]">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><h2 id="filters-title" className="text-lg font-bold text-slate-950 dark:text-white">Filters</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Narrow the catalogue to what you need.</p></div>
              <button type="button" onClick={() => setFiltersOpen(false)} aria-label="Close filters" className="flex size-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300"><X className="size-4" aria-hidden="true" /></button>
            </div>
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Minimum price<input inputMode="numeric" value={filters.minPrice} onChange={(event) => setFilters((current) => ({ ...current, minPrice: event.target.value }))} placeholder="KSh 0" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Maximum price<input inputMode="numeric" value={filters.maxPrice} onChange={(event) => setFilters((current) => ({ ...current, maxPrice: event.target.value }))} placeholder="KSh 10,000" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
              </div>
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Condition<select value={filters.condition} onChange={(event) => setFilters((current) => ({ ...current, condition: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white"><option value="all">All conditions</option><option value="new">New</option><option value="used">Pre-owned</option><option value="refurbished">Refurbished</option><option value="service">Service</option></select></label>
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Location<input value={filters.location} onChange={(event) => setFilters((current) => ({ ...current, location: event.target.value }))} placeholder="Search campus or area" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
              <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 dark:border-white/[0.08] dark:text-slate-300"><span>Negotiable prices only</span><input type="checkbox" checked={filters.negotiableOnly} onChange={(event) => setFilters((current) => ({ ...current, negotiableOnly: event.target.checked }))} className="size-4 accent-indigo-600" /></label>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setFilters(emptyFilters); setFiltersOpen(false); }} className="min-h-11 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 dark:border-white/[0.1] dark:text-slate-200">Reset</button>
              <button type="button" onClick={() => setFiltersOpen(false)} className="min-h-11 rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] text-xs font-semibold text-white">Show results</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}


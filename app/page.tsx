'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, useTransition } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Coffee,
  Headphones,
  Heart,
  Home as House,
  Package,
  Search,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react';
import Header from '../components/Header';
import AdvertiseWithUs from '../components/AdvertiseWithUs';
import BottomNav from '../components/BottomNav';
import ShareCampusTrader from '../components/ShareCampusTrader';
import ListingCard from '../components/ListingCard';
import useUser from '../hooks/useUser';
import { getListings, type Listing } from '../lib/listings';
import { readCart, type CartItem } from '../lib/cart';
import { STANDARD_CATEGORIES, listingBelongsToCategory } from '../lib/categories';
import { institutionLabel, normalizeInstitution, SUPPORTED_INSTITUTIONS } from '../lib/validation';
import { isSponsoredPlacementActive } from '../lib/listingFreshness';

const pageSize = 100;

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
  'Home & Living': House,
  'Books & Stationery': BookOpen,
  'Food & Drinks': Coffee,
  'Accommodation & Rentals': House,
  Services: Wrench,
  'Beauty & Personal Care': House,
  'Sports & Outdoors': Package,
  'Business Offers': Package,
  Other: Package,
};

function categorySectionId(category: string) {
  return `category-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

function isServiceListing(listing: Listing) {
  return String(listing.condition || '').toLowerCase() === 'service'
    || String(listing.listing_type || '').toUpperCase().includes('SERVICE');
}

function isRecentlyAdded(listing: Listing) {
  const createdAt = new Date(listing.created_at).getTime();
  const age = Date.now() - createdAt;
  return Number.isFinite(createdAt) && age >= 0 && age <= 48 * 60 * 60 * 1000;
}

function formatKes(value: number) {
  return `KSh ${value.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;
}

function ListingSkeletons() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-[22px] border border-slate-200 bg-white dark:border-white/[0.07] dark:bg-[#0f172a]">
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
        <Link href="/cart" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-2xl bg-blue-600 px-4 text-sm font-semibold text-white  transition hover:brightness-110">
          View cart <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

export default function Home() {
  const { user, institution, setInstitution } = useUser();
  const primaryInstitution = institution || 'MUST';
  const [catalogueInstitution, setCatalogueInstitution] = useState(primaryInstitution);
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
  const [showHomeActions, setShowHomeActions] = useState(true);

  useEffect(() => {
    try { void Promise.resolve().then(() => setShowHomeActions(window.localStorage.getItem('campustrader-home-actions-dismissed') !== 'yes')); } catch { /* keep actions visible */ }
  }, []);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      setLoadingListings(true);
      setHasMore(false);
      setError(null);
      const selectedInstitution = primaryInstitution;
      setCatalogueInstitution(selectedInstitution);
      const result = await getListings(pageSize, 0, selectedInstitution);
      let rows = result.listings;
      let loadError = result.error;
      let usedFallback = false;

      if (!loadError && rows.length === 0 && selectedInstitution !== 'MUST') {
        const fallback = await getListings(pageSize, 0, 'MUST');
        if (fallback.listings.length > 0) {
          rows = fallback.listings;
          loadError = fallback.error;
          usedFallback = true;
        }
      }

      if (!mounted) return;
      setCatalogueInstitution(usedFallback ? 'MUST' : selectedInstitution);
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
  }, [primaryInstitution, user?.id]);

  useEffect(() => {
    const requestedCategory = new URLSearchParams(window.location.search).get('category');
    const matchingCategory = STANDARD_CATEGORIES.find((category) => category.toLowerCase() === requestedCategory?.toLowerCase());
    if (matchingCategory) startCategoryTransition(() => setActiveCategory(matchingCategory));
  }, []);

  useEffect(() => {
    if (activeCategory === 'All') return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(categorySectionId(activeCategory))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeCategory]);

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
      const matchesQuery = !normalizedQuery || text.includes(normalizedQuery);
      const price = typeof listing.price === 'number' && listing.price > 0 ? listing.price : null;
      const matchesMin = !filters.minPrice || (price !== null && price >= Number(filters.minPrice));
      const matchesMax = !filters.maxPrice || (price !== null && price <= Number(filters.maxPrice));
      const matchesCondition = filters.condition === 'all' || listing.condition.toLowerCase() === filters.condition.toLowerCase();
      const matchesLocation = !filters.location || (listing.location || '').toLowerCase().includes(filters.location.toLowerCase());
      const matchesNegotiable = !filters.negotiableOnly || listing.negotiable;

      return matchesQuery && matchesMin && matchesMax && matchesCondition && matchesLocation && matchesNegotiable;
    });
  }, [filters, listings, query]);

  const categorySections = useMemo(() => STANDARD_CATEGORIES.map((category) => {
    const categoryRows = filteredListings
      .filter((listing) => listingBelongsToCategory(listing, category))
      .sort((a, b) => {
        const priority = (listing: Listing) => {
          if (isSponsoredPlacementActive(listing.is_sponsored, listing.sponsored_until)) return 0;
          if (isServiceListing(listing)) return 1;
          if (listing.sellerType === 'business') return 2;
          if (isRecentlyAdded(listing)) return 3;
          return 4;
        };
        const priorityDifference = priority(a) - priority(b);
        return priorityDifference || new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    return { category, listings: categoryRows };
  }).filter((section) => section.listings.length > 0), [filteredListings]);

  const categoryOptions = ['All', ...STANDARD_CATEGORIES];

  function scrollToCategory(category: string) {
    setActiveCategory(category);
    const targetId = category === 'All' ? 'category-shelves' : categorySectionId(category);
    window.requestAnimationFrame(() => {
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const { listings: nextRows, error: nextError } = await getListings(pageSize, offset, catalogueInstitution);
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
    <div className="min-h-screen bg-slate-50 text-slate-950 dark:bg-[#020617] dark:text-[#f8fafc]">
      <Header />
      <main className="mx-auto w-full max-w-6xl px-3 pb-44 pt-20 sm:px-5 sm:pt-24">
        {showHomeActions ? (
          <section aria-label="CampusTrader quick actions" className="mb-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Need a hand?</p>
              <button type="button" onClick={() => { setShowHomeActions(false); try { window.localStorage.setItem('campustrader-home-actions-dismissed', 'yes'); } catch { /* local state still dismisses */ } }} aria-label="Close quick actions" className="inline-flex size-8 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800"><X className="size-4" aria-hidden="true" /></button>
            </div>
            <div className="grid gap-3 sm:grid-cols-[1.2fr_0.8fr]">
              <Link href="/request" className="group flex min-h-[104px] items-center justify-between gap-4 rounded-[22px] border border-blue-200 bg-blue-50 p-4 transition hover:border-blue-400 dark:border-blue-400/20 dark:bg-blue-400/[0.07]">
                <span className="min-w-0"><span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">CampusTrader concierge</span><span className="mt-1 block text-base font-bold text-slate-950 dark:text-white">Can’t find what you need?</span><span className="mt-1 block text-xs text-slate-600 dark:text-slate-300">Tell us what you need. We’ll check availability, confirm the price and coordinate fulfilment.</span></span>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white"><ArrowRight className="size-5" aria-hidden="true" /></span>
              </Link>
              <Link href="/sell" className="flex min-h-[104px] items-center justify-between gap-3 rounded-[22px] border border-slate-200 bg-white p-4 transition hover:border-blue-300 dark:border-white/[0.08] dark:bg-[#0f172a]">
                <span><span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">Supply side</span><span className="mt-1 block text-sm font-bold">Submit an item</span><span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">Send products to our team for review.</span></span>
                <span className="text-blue-600 dark:text-blue-300"><ArrowRight className="size-5" aria-hidden="true" /></span>
              </Link>
            </div>
            <div className="mt-3 grid gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/[0.08] dark:bg-[#0f172a] sm:grid-cols-3">
              <div className="flex gap-2"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">1</span><span><strong className="block text-xs">Tell us what you need</strong><span className="mt-1 block text-[11px] leading-4 text-slate-500 dark:text-slate-400">Describe the product, service or delivery.</span></span></div>
              <div className="flex gap-2"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">2</span><span><strong className="block text-xs">We confirm availability and price</strong><span className="mt-1 block text-[11px] leading-4 text-slate-500 dark:text-slate-400">Our team checks suppliers and shares the full cost.</span></span></div>
              <div className="flex gap-2"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] font-bold text-white">3</span><span><strong className="block text-xs">We coordinate delivery</strong><span className="mt-1 block text-[11px] leading-4 text-slate-500 dark:text-slate-400">Agree on collection or an available rider before committing.</span></span></div>
            </div>
          </section>
        ) : null}

        <section className="mb-5 flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">CampusTrader</p>
            <h1 className="mt-1 text-[25px] font-bold leading-tight tracking-tight text-slate-950 dark:text-white sm:text-3xl">Campus marketplace</h1>
            <div className="mt-2 flex items-center gap-2 sm:hidden">
              <label htmlFor="mobile-institution-select" className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Shopping at</label>
              <select
                id="mobile-institution-select"
                value={institution}
                onChange={(event) => setInstitution(normalizeInstitution(event.target.value))}
                className="max-w-[min(68vw,260px)] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0f172a] dark:text-slate-200"
              >
                {SUPPORTED_INSTITUTIONS.map((option) => (
                  <option key={option} value={option}>{institutionLabel(option)}</option>
                ))}
              </select>
            </div>
          </div>
          <Link href="/saved" aria-label="Open saved products" className="mb-1 hidden size-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-500 shadow-sm dark:border-white/[0.08] dark:bg-[#0f172a] dark:text-slate-300 sm:inline-flex">
            <Heart className="size-4" strokeWidth={1.8} aria-hidden="true" />
          </Link>
        </section>

        <section className="mb-4 flex gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm transition focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/10 dark:border-white/[0.08] dark:bg-[#0f172a] dark:shadow-none dark:focus-within:border-blue-500/50">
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
            className="inline-flex size-[48px] shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-blue-300 hover:text-blue-600 dark:border-white/[0.08] dark:bg-[#0f172a] dark:text-slate-300 dark:shadow-none dark:hover:border-blue-500/50 dark:hover:text-blue-300"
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
                  onClick={() => scrollToCategory(category)}
                  aria-pressed={selected}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition ${
                    selected
                      ? 'border-transparent bg-blue-600 text-white '
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 dark:border-white/[0.08] dark:bg-[#0f172a] dark:text-slate-300 dark:hover:border-blue-500/40'
                  }`}
                >
                  {category !== 'All' ? <Icon className="size-3.5" aria-hidden="true" /> : null}
                  {category}
                </button>
              );
            })}
          </div>
        </section>

        {showingMeruFallback ? (
          <p className="mb-5 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs leading-5 text-blue-900 dark:border-blue-400/15 dark:bg-blue-400/[0.07] dark:text-blue-200">
            There are no listings at your selected institution yet. These available catalogue items are from Meru University.
          </p>
        ) : null}

        <section id="category-shelves" className="scroll-mt-24 space-y-8">
          {error ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/15 dark:bg-amber-400/[0.07] dark:text-amber-200">
              <p className="font-semibold">The catalogue could not be refreshed.</p>
              <p className="mt-1 text-xs">{error}</p>
              <button type="button" onClick={() => window.dispatchEvent(new Event('campustrader:listings-refresh'))} className="mt-3 rounded-xl border border-current/20 px-3 py-2 text-xs font-semibold">Try again</button>
            </div>
          ) : null}

          {loadingListings ? (
            <ListingSkeletons />
          ) : categorySections.length > 0 ? (
            categorySections.map(({ category, listings: categoryRows }) => (
              <section key={category} id={categorySectionId(category)} className="scroll-mt-24">
                <div className="mb-3 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-700 dark:text-blue-300">
                      {categoryRows.length} {categoryRows.length === 1 ? 'listing' : 'listings'}
                    </p>
                    <h2 className="mt-1 text-lg font-bold tracking-tight text-slate-950 dark:text-white sm:text-xl">{category}</h2>
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">Swipe to browse</span>
                </div>
                <div className="-mx-3 overflow-x-auto px-3 pb-2 [scrollbar-width:thin]" aria-label={`${category} listings`}>
                    <div className="flex w-max gap-3 sm:gap-4">
                      {categoryRows.map((listing) => (
                        <div key={listing.id} className="w-[min(44vw,220px)] shrink-0">
                          <ListingCard listing={listing} recentlyAdded={isRecentlyAdded(listing)} />
                        </div>
                      ))}
                    </div>
                  </div>
              </section>
            ))
          ) : (
            <div className="rounded-[24px] border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-white/[0.1] dark:bg-[#0f172a]">
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
                <Package className="size-6" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-base font-bold text-slate-950 dark:text-white">
                {listings.length === 0 ? 'The catalogue is being prepared' : 'No matching listings'}
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-slate-500 dark:text-slate-400">
                {listings.length === 0
                  ? 'Listings appear here after supplier submissions are reviewed and activated.'
                  : 'Try a different search or adjust your filters.'}
              </p>
              {listings.length === 0 ? (
                <Link href="/request" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white">
                  Request something <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              ) : (
                <button type="button" onClick={() => { setQuery(''); setFilters(emptyFilters); }} className="mt-4 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200">
                  Clear filters
                </button>
              )}
            </div>
          )}

          {hasMore ? (
            <div className="flex justify-center pt-1">
              <button type="button" disabled={loadingMore} onClick={() => void loadMore()} className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-300 disabled:opacity-50 dark:border-white/[0.08] dark:bg-[#0f172a] dark:text-slate-200 dark:shadow-none dark:hover:border-blue-500/40">
                {loadingMore ? 'Loading more…' : 'Load more listings'} <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </section>

        <AdvertiseWithUs />

        <footer className="border-t border-slate-200 py-5 dark:border-white/[0.07]">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">CampusTrader</p>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-slate-500 dark:text-slate-500">A managed campus shopping platform. Supplier submissions are reviewed, availability is confirmed and delivery is coordinated through CampusTrader.</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/help" className="inline-flex text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300">How it works and safety guidance</Link>
            <Link href="/sell" className="inline-flex text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300">Submit an item</Link>
            <Link href="/request" className="inline-flex text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300">Request anything</Link>
            <Link href="/orders" className="inline-flex text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300">My enquiries</Link>
          </div>
          <ShareCampusTrader className="mt-4" />
        </footer>
      </main>

      <CartSummary items={cartItems} />
      <BottomNav />

      {filtersOpen ? (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center">
          <div role="dialog" aria-modal="true" aria-labelledby="filters-title" className="w-full max-w-md rounded-[26px] border border-slate-200 bg-white p-5 shadow-2xl dark:border-white/[0.08] dark:bg-[#0f172a]">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div><h2 id="filters-title" className="text-lg font-bold text-slate-950 dark:text-white">Filters</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Narrow the catalogue to what you need.</p></div>
              <button type="button" onClick={() => setFiltersOpen(false)} aria-label="Close filters" className="flex size-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-white/[0.06] dark:text-slate-300"><X className="size-4" aria-hidden="true" /></button>
            </div>
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Minimum price<input inputMode="numeric" value={filters.minPrice} onChange={(event) => setFilters((current) => ({ ...current, minPrice: event.target.value }))} placeholder="KSh 0" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
                <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Maximum price<input inputMode="numeric" value={filters.maxPrice} onChange={(event) => setFilters((current) => ({ ...current, maxPrice: event.target.value }))} placeholder="KSh 10,000" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
              </div>
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Condition<select value={filters.condition} onChange={(event) => setFilters((current) => ({ ...current, condition: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white"><option value="all">All conditions</option><option value="new">New</option><option value="used">Pre-owned</option><option value="refurbished">Refurbished</option><option value="service">Service</option></select></label>
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Location<input value={filters.location} onChange={(event) => setFilters((current) => ({ ...current, location: event.target.value }))} placeholder="Search campus or area" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
              <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 dark:border-white/[0.08] dark:text-slate-300"><span>Negotiable prices only</span><input type="checkbox" checked={filters.negotiableOnly} onChange={(event) => setFilters((current) => ({ ...current, negotiableOnly: event.target.checked }))} className="size-4 accent-blue-600" /></label>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setFilters(emptyFilters); setFiltersOpen(false); }} className="min-h-11 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 dark:border-white/[0.1] dark:text-slate-200">Reset</button>
              <button type="button" onClick={() => setFiltersOpen(false)} className="min-h-11 rounded-xl bg-blue-600 text-xs font-semibold text-white">Show results</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}


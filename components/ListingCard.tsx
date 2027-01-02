'use client';

import Image from 'next/image';
import { useState } from 'react';
import Link from 'next/link';
import { ImageOff } from 'lucide-react';
import type { Listing } from '../lib/listings';
import { isSponsoredPlacementActive } from '../lib/listingFreshness';
import QuickAddButton from './QuickAddButton';

function conditionLabel(condition: string) {
  const value = condition.trim().toLowerCase();
  if (value === 'new') return 'New';
  if (value === 'refurbished') return 'Refurbished';
  if (value === 'service') return 'Service';
  return 'Pre-owned';
}

export default function ListingCard({ listing, recentlyAdded = false }: { listing: Listing; recentlyAdded?: boolean }) {
  const firstImage = Array.isArray(listing.media_urls) ? listing.media_urls[0] : null;
  const [imageFailed, setImageFailed] = useState(false);
  const isSponsored = isSponsoredPlacementActive(listing.is_sponsored, listing.sponsored_until);
  const isService = String(listing.condition || '').toLowerCase() === 'service'
    || String(listing.listing_type || '').toUpperCase().includes('SERVICE');
  const contextLabels = [
    isService ? 'For hire' : null,
    listing.sellerType === 'business' ? 'Business' : null,
    recentlyAdded ? 'New' : null,
  ].filter((label): label is string => Boolean(label));

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-[0_8px_26px_rgba(15,23,42,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-blue-300 dark:border-white/[0.07] dark:bg-[#0f172a] dark:shadow-[0_12px_35px_rgba(0,0,0,0.18)] dark:hover:border-blue-500/40">
      <Link
        href={`/listing/${listing.id}`}
        prefetch={false}
        aria-label={`View listing: ${listing.title}, ${listing.price != null && listing.price > 0 ? `KSh ${listing.price.toLocaleString('en-KE')}` : 'price on request'}`}
        className="block min-w-0"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-[#0c111a]">
          {firstImage && !imageFailed ? (
            <Image
              src={firstImage}
              alt={listing.title}
              fill
              quality={88}
              sizes="(max-width: 640px) 50vw, 25vw"
              className="object-contain p-2.5 transition-transform duration-300 group-hover:scale-[1.035] sm:p-3"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center text-slate-500 dark:text-slate-500">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-slate-200 text-slate-500 dark:bg-white/[0.05] dark:text-slate-400">
                <ImageOff className="size-5" aria-hidden="true" />
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em]">{listing.category}</span>
            </div>
          )}
          {isSponsored ? (
            <span className="absolute left-2.5 top-2.5 rounded-full border border-amber-300/20 bg-amber-300/95 px-2.5 py-1 text-[9px] font-bold uppercase tracking-wide text-amber-950 shadow-sm">
              Sponsored
            </span>
          ) : null}
          {contextLabels.length > 0 ? (
            <div className="absolute right-2.5 top-2.5 flex flex-col items-end gap-1">
              {contextLabels.map((label) => (
                <span key={label} className="rounded-full border border-blue-200 bg-white/95 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-blue-700 shadow-sm dark:border-blue-400/20 dark:bg-[#020617]/90 dark:text-blue-200">
                  {label}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="min-w-0 px-3 pt-3 sm:px-3.5">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.15em] text-blue-600 dark:text-blue-300">
            {listing.category}
          </p>
          <h3 className="mt-1.5 line-clamp-2 min-h-10 text-[13px] font-semibold leading-5 text-slate-950 dark:text-slate-50 sm:text-sm">
            {listing.title}
          </h3>
          <p className="mt-1 pb-1 text-[10px] text-slate-500 dark:text-slate-400">
            {conditionLabel(listing.condition)}
            {listing.location ? <><span aria-hidden="true"> · </span>{listing.location}</> : null}
          </p>
        </div>
      </Link>

      <div className="mt-auto flex items-center justify-between gap-2 px-3 pb-3 pt-2 sm:px-3.5 sm:pb-3.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-tight text-slate-950 dark:text-white sm:text-base">
            {listing.price != null && listing.price > 0
              ? `KSh ${listing.price.toLocaleString('en-KE')}`
              : 'Price on request'}
          </p>
          {listing.compare_at_price && listing.price && listing.compare_at_price > listing.price ? (
            <span className="text-[9px] text-slate-400 line-through">KSh {listing.compare_at_price.toLocaleString('en-KE')}</span>
          ) : null}
          {listing.negotiable ? (
            <span className="text-[9px] font-medium text-slate-500 dark:text-slate-400">Negotiable</span>
          ) : null}
        </div>
        <QuickAddButton listing={listing} />
      </div>
    </article>
  );
}

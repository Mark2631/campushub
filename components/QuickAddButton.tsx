'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Check } from 'lucide-react';
import type { Listing } from '../lib/listings';
import { readCart, writeCart } from '../lib/cart';
import useUser from '../hooks/useUser';

export default function QuickAddButton({ listing }: { listing: Listing }) {
  const router = useRouter();
  const { user, loading, showToast } = useUser();
  const [added, setAdded] = useState(false);
  const unavailable = listing.price == null || listing.price <= 0;

  function addToCart() {
    if (unavailable) {
      router.push(`/listing/${listing.id}`);
      return;
    }
    try {
      const current = readCart();
      const existing = current.find((item) => item.id === listing.id);
      const next = existing
        ? current.map((item) => item.id === listing.id
            ? { ...item, quantity: Math.min(item.quantity + 1, 10) }
            : item)
        : [...current, {
            id: listing.id,
            title: listing.title,
            price: listing.price,
            image: listing.media_urls?.[0] || null,
            condition: listing.condition,
            category: listing.category,
            quantity: 1,
          }];

      writeCart(next);
      setAdded(true);

      // Preserve the selected item before asking a guest to sign in.
      if (!user) {
        router.push(`/signin?next=${encodeURIComponent('/cart')}`);
      }
    } catch {
      showToast({ type: 'error', message: 'Could not save this item to your cart. Please try again.' });
    }
  }

  return (
    <button
      type="button"
      onClick={addToCart}
      disabled={loading}
      aria-label={unavailable ? `View ${listing.title} for price details` : `Add ${listing.title} to cart`}
      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white shadow-[0_5px_18px_rgba(91,91,255,0.18)] transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
    >
      {added ? <Check className="size-3.5" aria-hidden="true" /> : <Plus className="size-3.5" aria-hidden="true" />}
      {unavailable ? 'View' : added ? 'Added' : 'Add'}
    </button>
  );
}

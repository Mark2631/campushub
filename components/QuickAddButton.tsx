'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Check } from 'lucide-react';
import type { Listing } from '../lib/listings';
import { readCart, writeCart } from '../lib/cart';
import { trackAnalyticsEvent } from '../lib/analytics';

export default function QuickAddButton({ listing }: { listing: Listing }) {
  const router = useRouter();
  const [added, setAdded] = useState(false);
  const unavailable = listing.price == null || listing.price <= 0;

  function addToCart() {
    if (unavailable) {
      router.push(`/listing/${listing.id}`);
      return;
    }
    const current = readCart();
    const existing = current.find((item) => item.id === listing.id && !item.variantLabel);
    const next = existing
      ? current.map((item) => item.id === listing.id && !item.variantLabel
          ? { ...item, quantity: Math.min(item.quantity + 1, 10) }
          : item)
      : [...current, {
          id: listing.id,
          title: listing.title,
          price: listing.price,
          compareAtPrice: listing.compare_at_price ?? null,
          deliveryFee: listing.delivery_fee ?? null,
          image: listing.media_urls?.[0] || null,
          condition: listing.condition,
          category: listing.category,
          quantity: 1,
        }];

    writeCart(next);
    trackAnalyticsEvent('add_to_cart', { currency: 'KES', value: listing.price, items: [{ item_id: listing.id, item_name: listing.title, price: listing.price, quantity: 1 }] });
    setAdded(true);
  }

  return (
    <button
      type="button"
      onClick={addToCart}
      aria-label={unavailable ? `View ${listing.title} for price details` : `Add ${listing.title} to cart`}
      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-[0.98]"
    >
      {added ? <Check className="size-3.5" aria-hidden="true" /> : <Plus className="size-3.5" aria-hidden="true" />}
      {unavailable ? 'View' : added ? 'Added' : 'Add'}
    </button>
  );
}

'use client';

import { useRouter } from 'next/navigation';
import type { CartItem } from '../lib/cart';
import { readCart, writeCart } from '../lib/cart';
import { trackAnalyticsEvent } from '../lib/analytics';

type ListingForCart = Omit<CartItem, 'quantity'>;

export default function AddToCartButton({ listing }: { listing: ListingForCart }) {
  const router = useRouter();

  function add() {
    if (listing.price == null || listing.price <= 0) return;
    const current = readCart();
    const existing = current.find((item) => item.id === listing.id && (item.variantLabel || '') === (listing.variantLabel || ''));
    const next = existing
      ? current.map((item) => item.id === listing.id && (item.variantLabel || '') === (listing.variantLabel || '')
        ? { ...item, quantity: Math.min(item.quantity + 1, 10) }
        : item)
      : [...current, { ...listing, quantity: 1 }];
    writeCart(next);
    trackAnalyticsEvent('add_to_cart', { currency: 'KES', value: listing.price, items: [{ item_id: listing.id, item_name: listing.title, price: listing.price, quantity: 1 }] });
    router.push('/cart');
  }

  return (
    <button
      type="button"
      onClick={add}
      disabled={listing.price == null || listing.price <= 0}
      className="w-full rounded-xl bg-blue-600 px-5 py-4 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      Add to cart
    </button>
  );
}

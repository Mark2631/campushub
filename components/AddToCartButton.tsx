'use client';

import { useRouter } from 'next/navigation';
import useUser from '../hooks/useUser';
import type { CartItem } from '../lib/cart';

export default function AddToCartButton({ listing }: { listing: Omit<CartItem, 'quantity'> }) {
  const { user, loading } = useUser();
  const router = useRouter();

  function add() {
    if (!user) {
      router.push(`/signin?next=${encodeURIComponent('/cart')}`);
      return;
    }
    try {
      const current: CartItem[] = JSON.parse(localStorage.getItem('campustrader-cart') || '[]');
      const existing = current.find((item) => item.id === listing.id);
      const next = existing
        ? current.map((item) => item.id === listing.id ? { ...item, quantity: Math.min(item.quantity + 1, 10) } : item)
        : [...current, { ...listing, quantity: 1 }];
      localStorage.setItem('campustrader-cart', JSON.stringify(next));
      window.dispatchEvent(new Event('campustrader:cart-updated'));
      router.push('/cart');
    } catch {
      window.alert('Your cart could not be updated. Please try again.');
    }
  }

  return <button type="button" onClick={add} disabled={loading || listing.price == null || listing.price <= 0} className="w-full rounded-xl bg-blue-600 px-5 py-4 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">{loading ? 'Checking account…' : 'Add to cart'}</button>;
}

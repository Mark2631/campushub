'use client';

import { useEffect, useState } from 'react';

const STORAGE_KEY = 'campustrader_guest_wishlist';

function readWishlist(): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export default function SaveListingButton({ listingId }: { listingId: string }) {
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  // Browser storage is only available after hydration.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSavedIds(readWishlist());
    setReady(true);
  }, []);

  const isSaved = savedIds.includes(listingId);

  function handleSave() {
    const next = isSaved ? savedIds.filter((id) => id !== listingId) : [...savedIds, listingId];
    setSavedIds(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Keep the current page state usable when browser storage is unavailable.
    }
  }

  return (
    <button
      type="button"
      disabled={!ready}
      onClick={handleSave}
      aria-pressed={isSaved}
      className="w-full rounded-2xl border border-gray-300 bg-white px-5 py-4 text-sm font-semibold text-gray-900 transition hover:bg-gray-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-900"
    >
      {isSaved ? 'Saved · Remove from wishlist' : 'Save to wishlist'}
    </button>
  );
}

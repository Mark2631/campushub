'use client';

import { useState } from 'react';
import { supabase } from '../lib/supabase';

export default function SponsoredListingManager({
  listingId,
  isSponsored,
  isSponsoredActive,
  sponsoredUntil,
}: {
  listingId: string;
  isSponsored: boolean;
  isSponsoredActive: boolean;
  sponsoredUntil?: string | null;
}) {
  const [duration, setDuration] = useState('7');
  const [placementExists, setPlacementExists] = useState(isSponsored);
  const [placementActive, setPlacementActive] = useState(isSponsoredActive);
  const [placementExpiry, setPlacementExpiry] = useState(sponsoredUntil || null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const updatePlacement = async (days: number) => {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const { error } = await supabase.rpc('admin_set_listing_sponsorship', {
        p_listing_id: listingId,
        p_duration_days: days,
      });
      if (error) {
        console.error('Sponsored placement update failed:', error);
        setStatus('Could not update placement. Please retry or refresh the admin dashboard.');
        return;
      }
      const nextExpiry = days > 0 ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString() : null;
      setPlacementExists(days > 0);
      setPlacementActive(days > 0);
      setPlacementExpiry(nextExpiry);
      setStatus(days > 0 ? `Sponsored placement active for ${days} days.` : 'Sponsored placement removed.');
    } catch (error) {
      console.error('Sponsored placement request failed:', error);
      setStatus('The update could not reach the server. Your existing placement was not changed; retry when connected.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
      <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">Sponsored placement · admin</p>
      <p className="mt-1 text-xs leading-5 text-amber-900/80 dark:text-amber-100/70">Fixed-duration promotion. Expired placements stop appearing as sponsored automatically; extend them here only when the paid period is renewed.</p>
      <p className="mt-2 text-xs font-semibold text-amber-900 dark:text-amber-100">{placementActive && placementExpiry ? `Active until ${new Date(placementExpiry).toLocaleString('en-KE')}` : placementExists ? 'Expired — not currently promoted' : 'Not sponsored'}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <select value={duration} onChange={(event) => setDuration(event.target.value)} className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm text-amber-950 dark:border-amber-900 dark:bg-zinc-950 dark:text-white">
          <option value="3">3 days</option>
          <option value="7">7 days</option>
          <option value="14">14 days</option>
          <option value="30">30 days</option>
        </select>
        <button type="button" disabled={busy} onClick={() => void updatePlacement(Number(duration))} className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-amber-950 disabled:opacity-50">{busy ? 'Saving…' : placementActive ? 'Extend placement' : 'Sponsor listing'}</button>
        {placementExists ? <button type="button" disabled={busy} onClick={() => void updatePlacement(0)} className="rounded-lg border border-amber-400 px-3 py-2 text-sm font-semibold text-amber-950 dark:text-amber-100 disabled:opacity-50">Remove</button> : null}
      </div>
      {status ? <p role="status" className="mt-3 text-xs text-amber-900 dark:text-amber-100">{status}</p> : null}
    </section>
  );
}

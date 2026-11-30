'use client';

import { useRef, useState, type FormEvent } from 'react';
import { normalizeKenyanPhone } from '../lib/phoneValidation';
import { supabase } from '../lib/supabase';

type Props = {
  listingId: string;
  listingTitle: string;
  listingPrice: number;
  listingCampus: string;
  deliveryAvailable?: boolean;
};

type CreatedGuestOrder = {
  order_number: string;
  tracking_token: string;
  order_status: string;
};

function money(value: number) {
  return `KSh ${value.toLocaleString('en-KE', { maximumFractionDigits: 2 })}`;
}

export default function BuyOrderButton({ listingId, listingTitle, listingPrice, listingCampus, deliveryAvailable = false }: Props) {
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [campus, setCampus] = useState(listingCampus || 'MUST');
  const [fulfillment, setFulfillment] = useState<'campus_collection' | 'delivery_requested'>('campus_collection');
  const [dropoff, setDropoff] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<CreatedGuestOrder | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const trackingToken = useRef<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    const normalizedPhone = normalizeKenyanPhone(phone);
    if (!name.trim() || !normalizedPhone) {
      setError('Enter your name and a valid Kenyan phone number.');
      return;
    }
    if (fulfillment === 'delivery_requested' && dropoff.trim().length < 4) {
      setError('Enter your campus, hostel or delivery landmark.');
      return;
    }

    idempotencyKey.current ??= crypto.randomUUID() + crypto.randomUUID();
    trackingToken.current ??= crypto.randomUUID();
    setBusy(true);
    try {
      const { data, error: rpcError } = await supabase.rpc('create_guest_marketplace_order', {
        p_listing_id: listingId,
        p_quantity: quantity,
        p_guest_name: name.trim(),
        p_guest_phone: normalizedPhone,
        p_campus: campus.trim(),
        p_fulfillment_method: fulfillment,
        p_dropoff_location: fulfillment === 'delivery_requested' ? dropoff.trim() : null,
        p_idempotency_key: idempotencyKey.current,
        p_tracking_token: trackingToken.current,
      });

      if (rpcError) {
        const message = rpcError.message || '';
        if (message.includes('LISTING_NOT_AVAILABLE')) setError('This item is no longer available. Contact CampusTrader to confirm alternatives.');
        else if (message.includes('ORDER_RATE_LIMITED')) setError('Too many order attempts from this number. Please try again later.');
        else if (message.includes('DELIVERY_NOT_AVAILABLE')) setError('Delivery is not currently available for this item. Choose campus collection instead.');
        else if (message.includes('INVALID_KENYAN_PHONE_NUMBER')) setError('Enter a valid Kenyan phone number.');
        else setError('We could not place the order. Please check your details and try again.');
        return;
      }

      const row = (Array.isArray(data) ? data[0] : data) as CreatedGuestOrder | null;
      if (!row?.order_number || !row.tracking_token) {
        setError('The order response was incomplete. Do not submit again yet; contact CampusTrader support.');
        return;
      }

      setCreated(row);
      const saved = {
        orderNumber: row.order_number,
        trackingToken: row.tracking_token,
        listingTitle,
        createdAt: new Date().toISOString(),
      };
      try {
        const current = JSON.parse(window.localStorage.getItem('campustrader_guest_orders') || '[]');
        const next = Array.isArray(current) ? [saved, ...current.filter((item) => item?.orderNumber !== saved.orderNumber)].slice(0, 10) : [saved];
        window.localStorage.setItem('campustrader_guest_orders', JSON.stringify(next));
      } catch {
        // The reference and token remain visible for the buyer to save manually.
      }
    } catch (submitError) {
      console.error('Guest order submission failed:', submitError);
      setError('A network error interrupted the request. Retry using the same form.');
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <div className="w-full rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100">
        <p className="text-sm font-bold">Order request received</p>
        <p className="mt-1 text-xs leading-5">This is not yet a confirmed order. CampusTrader will check stock, price, condition and handover with the supplier.</p>
        <div className="mt-3 rounded-xl bg-white p-3 dark:bg-slate-950">
          <p className="text-xs text-slate-500 dark:text-slate-400">Order reference</p>
          <p className="font-mono text-lg font-bold">{created.order_number}</p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Private tracking token — keep it with your reference</p>
          <p className="break-all font-mono text-sm font-semibold">{created.tracking_token}</p>
        </div>
        <a href="/orders" className="mt-3 inline-flex text-sm font-bold underline underline-offset-4">Track this order</a>
        <button type="button" onClick={() => setOpen(false)} className="ml-4 text-sm font-semibold">Close</button>
      </div>
    );
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full rounded-2xl bg-blue-600 px-5 py-4 text-sm font-bold text-white transition hover:bg-blue-700">
        Request this item · {money(listingPrice)}
      </button>
      {open ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/70 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="guest-order-title">
          <form onSubmit={submit} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 text-slate-900 shadow-2xl sm:rounded-3xl dark:bg-slate-900 dark:text-white">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-300">Guest checkout</p>
                <h2 id="guest-order-title" className="mt-1 text-xl font-bold">Request {listingTitle}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{money(listingPrice)} each · No account required</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-xl px-3 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">✕</button>
            </div>

            <div className="mt-5 grid gap-3">
              <label className="grid gap-1 text-sm font-semibold">Your name
                <input required minLength={2} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" className="rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="grid gap-1 text-sm font-semibold">Phone number
                <input required type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="07xx xxx xxx" autoComplete="tel" className="rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="grid gap-1 text-sm font-semibold">Your campus
                <input required minLength={2} maxLength={100} value={campus} onChange={(event) => setCampus(event.target.value)} placeholder="Campus or institution" className="rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950" />
              </label>
              <label className="grid gap-1 text-sm font-semibold">Quantity
                <select value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} className="rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal dark:border-slate-700 dark:bg-slate-950">
                  {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <fieldset className="grid gap-2">
                <legend className="text-sm font-semibold">How would you like to receive it?</legend>
                <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
                  <input type="radio" checked={fulfillment === 'campus_collection'} onChange={() => setFulfillment('campus_collection')} className="mt-1" />
                  <span><strong className="block">Campus collection</strong><span className="text-xs text-slate-500 dark:text-slate-400">Management will confirm the collection point and time.</span></span>
                </label>
                {deliveryAvailable ? (
                  <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
                    <input type="radio" checked={fulfillment === 'delivery_requested'} onChange={() => setFulfillment('delivery_requested')} className="mt-1" />
                    <span><strong className="block">Request delivery</strong><span className="text-xs text-slate-500 dark:text-slate-400">This supplier lists delivery. Management confirms the route and fee.</span></span>
                  </label>
                ) : (
                  <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">Campus collection is the available handover option shown for this item. Contact management if you need to discuss another arrangement.</p>
                )}
              </fieldset>
              {fulfillment === 'delivery_requested' ? (
                <label className="grid gap-1 text-sm font-semibold">Delivery landmark
                  <input required minLength={4} maxLength={300} value={dropoff} onChange={(event) => setDropoff(event.target.value)} placeholder="Hostel, gate or nearby landmark" className="rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950" />
                </label>
              ) : null}
              <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
                <div className="flex justify-between"><span>Items</span><strong>{money(listingPrice * quantity)}</strong></div>
                <div className="mt-1 flex justify-between"><span>Payment at handover</span><strong>Cash on delivery / collection</strong></div>
                <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">No payment is collected now. Final price and any delivery fee are confirmed by CampusTrader before your order is accepted.</p>
              </div>
              {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}
              <button type="submit" disabled={busy} className="rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Sending request…' : 'Place order request'}</button>
              <p className="text-center text-xs leading-5 text-slate-500 dark:text-slate-400">Your request remains pending until management verifies availability, condition, price and handover.</p>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}

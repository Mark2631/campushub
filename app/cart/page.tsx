'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Minus, Package, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import { readCart, writeCart, type CartItem } from '../../lib/cart';
import { normalizeKenyanPhone } from '../../lib/phoneValidation';
import { trackAnalyticsEvent } from '../../lib/analytics';

const kes = (value: number) => `KSh ${value.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;

type GuestOrderResult = {
  id: string;
  order_number: string;
  subtotal: number;
  discount_total: number;
  delivery_fee: number;
  total_amount: number;
  delivery_fee_pending: boolean;
  share_code: string;
  referral_discount: number;
  reward_discount: number;
};

export default function CartPage() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [rewardCode, setRewardCode] = useState('');
  const [copiedShareCode, setCopiedShareCode] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<GuestOrderResult | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    const sync = () => setItems(readCart());
    sync();
    window.addEventListener('campustrader:cart-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('campustrader:cart-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const subtotal = useMemo(() => items.reduce((sum, item) => {
    const regularPrice = item.compareAtPrice && item.price && item.compareAtPrice > item.price ? item.compareAtPrice : (item.price || 0);
    return sum + regularPrice * item.quantity;
  }, 0), [items]);
  const discounts = useMemo(() => items.reduce((sum, item) => {
    const compare = Number(item.compareAtPrice || 0);
    const price = Number(item.price || 0);
    return sum + (compare > price ? (compare - price) * item.quantity : 0);
  }, 0), [items]);
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const deliveryFeeEstimate = items.length > 0 && items.every((item) => item.deliveryFee != null)
    ? Math.max(...items.map((item) => Number(item.deliveryFee || 0)))
    : null;
  const provisionalTotal = Math.max(0, subtotal - discounts + (deliveryFeeEstimate ?? 0));
  const hasUnpricedItems = items.some((item) => !item.price || item.price <= 0);

  function update(next: CartItem[]) {
    setItems(next);
    writeCart(next);
  }

  async function placeCashOnDeliveryOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (submitting.current || busy) return;
    const normalizedPhone = normalizeKenyanPhone(phone);
    if (name.trim().length < 2) { setError('Enter the name we should use for delivery.'); return; }
    if (!normalizedPhone) { setError('Enter a valid Kenyan mobile number.'); return; }
    if (location.trim().length < 5) { setError('Enter a campus, estate, hostel or clear delivery landmark.'); return; }
    if (!items.length || hasUnpricedItems) { setError('Remove unavailable or unpriced products before checkout.'); return; }

    trackAnalyticsEvent('begin_checkout', { currency: 'KES', value: provisionalTotal, items: items.map((item) => ({ item_id: item.id, item_name: item.title, price: item.price, quantity: item.quantity })) });
    submitting.current = true;
    setBusy(true);
    try {
      const { supabase } = await import('../../lib/supabase');
      const { data, error: rpcError } = await supabase.rpc('create_guest_cod_order_with_rewards', {
        p_customer_name: name.trim(),
        p_customer_phone: normalizedPhone,
        p_delivery_location: location.trim(),
        p_customer_note: note.trim(),
        p_items: items.map((item) => ({
          listing_id: item.id,
          quantity: item.quantity,
          variant_label: item.variantLabel || '',
        })),
        p_referral_code: referralCode.trim() || null,
        p_reward_code: rewardCode.trim() || null,
      });
      const result = (Array.isArray(data) ? data[0] : data) as GuestOrderResult | null;
      if (rpcError || !result?.id || !result.order_number) {
        console.error('Guest COD order failed:', rpcError);
        setError(rpcError?.message?.includes('INSUFFICIENT_STOCK')
          ? 'One or more products no longer have enough stock. Review your cart and try again.'
          : rpcError?.message?.includes('INVALID_REFERRAL_CODE')
            ? 'That referral code could not be found. Check it or remove it and try again.'
            : rpcError?.message?.includes('INVALID_OR_USED_REWARD_CODE')
              ? 'That reward code is invalid, already used or belongs to a different phone number.'
              : 'We could not place the order. Check your details and connection, then try again.');
        return;
      }
      setOrder(result);
      trackAnalyticsEvent('purchase', { transaction_id: result.order_number, currency: 'KES', value: result.total_amount, shipping: result.delivery_fee, coupon: [referralCode.trim(), rewardCode.trim()].filter(Boolean).join(','), items: items.map((item) => ({ item_id: item.id, item_name: item.title, price: item.price, quantity: item.quantity })) });
      writeCart([]);
      setItems([]);
    } catch (submitError) {
      console.error('Guest COD checkout failed:', submitError);
      setError('Checkout is temporarily unavailable. Your cart has been kept so you can retry.');
    } finally {
      setBusy(false);
      submitting.current = false;
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-3 pb-10 pt-6 sm:px-5 sm:pt-8">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400"><ArrowLeft className="size-4" /> Continue shopping</Link>

        {order ? (
          <section className="mx-auto mt-6 max-w-xl rounded-2xl border border-blue-200 bg-white p-6 shadow-sm dark:border-blue-400/20 dark:bg-[#0f172a]">
            <span className="flex size-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-400/10 dark:text-blue-300"><ShieldCheck className="size-6" /></span>
            <p className="mt-4 text-xs font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">Order received</p>
            <h1 className="mt-1 text-2xl font-bold">Thank you. We have your order.</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Reference <strong>{order.order_number}</strong>. CampusTrader will contact you on WhatsApp to confirm stock, delivery charges and the delivery arrangement.</p>
            <div className="mt-4 space-y-2 rounded-xl bg-slate-50 p-4 text-sm dark:bg-white/[0.04]">
              <p className="flex justify-between"><span>Items</span><strong>{kes(order.subtotal)}</strong></p>
              {order.discount_total > 0 ? <p className="flex justify-between text-blue-700 dark:text-blue-300"><span>Total discounts and credits</span><strong>−{kes(order.discount_total)}</strong></p> : null}
              {order.referral_discount > 0 ? <p className="flex justify-between text-blue-700 dark:text-blue-300"><span>Friend referral discount</span><strong>−{kes(order.referral_discount)}</strong></p> : null}
              {order.reward_discount > 0 ? <p className="flex justify-between text-blue-700 dark:text-blue-300"><span>Reward credit used</span><strong>−{kes(order.reward_discount)}</strong></p> : null}
              <p className="flex justify-between"><span>Delivery</span><strong>{order.delivery_fee_pending ? 'To be confirmed' : kes(order.delivery_fee)}</strong></p>
              <div className="flex justify-between border-t border-slate-200 pt-2 dark:border-white/10"><span>{order.delivery_fee_pending ? 'Provisional total' : 'Total payable'}</span><strong>{kes(order.total_amount)}</strong></div>
            </div>
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-400/20 dark:bg-blue-400/[0.07]">
              <p className="text-xs font-bold text-blue-950 dark:text-blue-100">Your referral code: {order.share_code}</p>
              <p className="mt-1 text-[11px] leading-5 text-blue-900/80 dark:text-blue-100/80">Share this with a friend. They receive KSh 50 off their first eligible order, and you earn KSh 100 credit after their order is completed.</p>
              <button type="button" onClick={() => { void navigator.clipboard?.writeText(order.share_code).then(() => setCopiedShareCode(true)).catch(() => setCopiedShareCode(false)); }} className="mt-2 rounded-lg border border-blue-300 px-3 py-2 text-[11px] font-bold text-blue-800 dark:border-blue-300/30 dark:text-blue-100">{copiedShareCode ? 'Code copied' : 'Copy referral code'}</button>
            </div>
            <p className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">Payment method: Cash on delivery. Do not send money before CampusTrader confirms the order and delivery details.</p>
            <Link href="/" className="mt-5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white">Back to catalogue <ArrowRight className="size-4" /></Link>
          </section>
        ) : (
          <>
            <div className="mb-5 mt-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-600 dark:text-blue-300">Guest checkout · Cash on delivery</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Your cart</h1>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{itemCount} {itemCount === 1 ? 'item' : 'items'} · No account required</p>
            </div>

            {items.length === 0 ? (
              <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-white/[0.1] dark:bg-[#0f172a]">
                <Package className="mx-auto size-8 text-slate-400" />
                <h2 className="mt-3 text-base font-bold">Your cart is empty</h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Choose a product to get started.</p>
                <Link href="/" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-semibold text-white">Browse products <ArrowRight className="size-4" /></Link>
              </section>
            ) : (
              <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_0.75fr]">
                <section className="space-y-3">
                  {items.map((item) => (
                    <article key={item.id + (item.variantLabel || '')} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/[0.08] dark:bg-[#0f172a] sm:p-4">
                      <Link href={`/listing/${item.id}`} className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-[#0b111b]">
                        {item.image ? <Image src={item.image} alt={item.title} fill sizes="96px" unoptimized className="object-contain p-2" /> : <span className="flex h-full items-center justify-center text-[10px] text-slate-400">{item.category}</span>}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link href={`/listing/${item.id}`} className="line-clamp-2 text-sm font-semibold">{item.title}</Link>
                        {item.variantLabel ? <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{item.variantLabel}</p> : null}
                        <div className="mt-2 flex flex-wrap items-baseline gap-2">
                          <strong className="text-sm">{item.price ? kes(item.price) : 'Price unavailable'}</strong>
                          {item.compareAtPrice && item.price && item.compareAtPrice > item.price ? <span className="text-[11px] text-slate-400 line-through">{kes(item.compareAtPrice)}</span> : null}
                        </div>
                        <div className="mt-3 flex items-center gap-2">
                          <button type="button" onClick={() => update(items.map(row => row.id === item.id && (row.variantLabel || '') === (item.variantLabel || '') ? {...row, quantity: Math.max(1,row.quantity-1)} : row))} aria-label={`Decrease quantity of ${item.title}`} className="flex size-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10"><Minus className="size-3.5" /></button>
                          <span className="min-w-6 text-center text-xs font-semibold">{item.quantity}</span>
                          <button type="button" onClick={() => update(items.map(row => row.id === item.id && (row.variantLabel || '') === (item.variantLabel || '') ? {...row, quantity: Math.min(10,row.quantity+1)} : row))} aria-label={`Increase quantity of ${item.title}`} className="flex size-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10"><Plus className="size-3.5" /></button>
                          <button type="button" onClick={() => update(items.filter(row => !(row.id === item.id && (row.variantLabel || '') === (item.variantLabel || ''))))} className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-red-600"><Trash2 className="size-3.5" /> Remove</button>
                        </div>
                      </div>
                    </article>
                  ))}
                </section>

                <form onSubmit={placeCashOnDeliveryOrder} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/[0.08] dark:bg-[#0f172a] sm:p-5">
                  <div>
                    <h2 className="text-base font-bold">Delivery details</h2>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Only the details needed to fulfil your order.</p>
                  </div>
                  <label className="block text-xs font-semibold">Full name *<input value={name} onChange={e=>setName(e.target.value)} required autoComplete="name" maxLength={100} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
                  <label className="block text-xs font-semibold">Phone number *<input value={phone} onChange={e=>setPhone(e.target.value)} required type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" maxLength={20} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
                  <label className="block text-xs font-semibold">Delivery location *<textarea value={location} onChange={e=>setLocation(e.target.value)} required rows={2} maxLength={300} placeholder="Campus, hostel, estate and a clear landmark" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
                  <label className="block text-xs font-semibold">Delivery instructions <span className="font-normal text-slate-400">(optional)</span><textarea value={note} onChange={e=>setNote(e.target.value)} rows={2} maxLength={500} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
                  <label className="block text-xs font-semibold">Friend referral code <span className="font-normal text-slate-400">(optional)</span><input value={referralCode} onChange={e=>setReferralCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g,'').slice(0,32))} maxLength={32} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal uppercase dark:border-white/10 dark:bg-[#0b111b]" /></label>
                  <label className="block text-xs font-semibold">Reward credit code <span className="font-normal text-slate-400">(optional)</span><input value={rewardCode} onChange={e=>setRewardCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g,'').slice(0,32))} maxLength={32} placeholder="CTCREDIT-..." className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal uppercase dark:border-white/10 dark:bg-[#0b111b]" /><span className="mt-1 block text-[10px] font-normal text-slate-400">Reward credits are tied to the phone number used for checkout.</span></label>
                  <div className="rounded-xl bg-slate-50 p-3 text-xs dark:bg-white/[0.04]">
                    <p className="flex justify-between"><span>Subtotal</span><strong>{kes(subtotal)}</strong></p>
                    {discounts > 0 ? <p className="mt-1 flex justify-between text-blue-700 dark:text-blue-300"><span>Discounts</span><strong>−{kes(discounts)}</strong></p> : null}
                    <p className="mt-1 flex justify-between"><span>Delivery</span><strong>{deliveryFeeEstimate == null ? 'Confirmed by CampusTrader' : kes(deliveryFeeEstimate)}</strong></p>
                    <p className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm dark:border-white/10"><span>{deliveryFeeEstimate == null ? 'Provisional total' : 'Total payable'}</span><strong>{kes(provisionalTotal)}</strong></p>
                  </div>
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-950 dark:border-blue-400/20 dark:bg-blue-400/[0.07] dark:text-blue-100">
                    <strong>Cash on delivery.</strong> CampusTrader confirms stock and the delivery charge with you on WhatsApp. Pay only when your order is delivered.
                  </div>
                  {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700 dark:bg-red-400/[0.08] dark:text-red-200">{error}</p> : null}
                  <button type="submit" disabled={busy || hasUnpricedItems} className="min-h-12 w-full rounded-xl bg-blue-600 px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Placing order…' : 'Place cash-on-delivery order'}</button>
                  <p className="text-center text-[10px] leading-4 text-slate-500 dark:text-slate-400">No registration. No M-PESA prompt. No payment before delivery.</p>
                </form>
              </div>
            )}
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}

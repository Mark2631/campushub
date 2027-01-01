'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MessageCircle, RefreshCw } from 'lucide-react';
import Header from '../../../components/Header';
import BottomNav from '../../../components/BottomNav';
import useUser from '../../../hooks/useUser';
import { supabase } from '../../../lib/supabase';
import { normalizeKenyanPhone } from '../../../lib/phoneValidation';

type OrderItem = { listing_id: string; title: string; image_url: string | null; variant_label: string | null; unit_price: number; compare_at_price: number | null; quantity: number; line_total: number; review_token: string };
type GuestOrder = { id: string; order_number: string; customer_name: string; customer_phone: string; delivery_location: string; customer_note: string | null; subtotal: number; discount_total: number; delivery_fee: number; total_amount: number; status: string; referral_code: string | null; referral_reward_status: string; customer_share_code?: string | null; referrer_phone?: string | null; referral_reward_code?: string | null; admin_note: string | null; created_at: string; items: OrderItem[] };
const statuses = ['pending_confirmation','confirmed','preparing','out_for_delivery','completed','cancelled'];
const kes = (value: number) => `KSh ${Number(value || 0).toLocaleString('en-KE')}`;

export default function AdminOrdersPage() {
  const { loading, adminLoading, isAdmin } = useUser();
  const [orders, setOrders] = useState<GuestOrder[]>([]);
  const [drafts, setDrafts] = useState<Record<string,{status:string;deliveryFee:string;note:string}>>({});
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase.rpc('admin_list_guest_cod_orders');
    if (loadError) { setError('Could not load guest orders. Confirm the database migration and admin access.'); return; }
    const rows = Array.isArray(data) ? data as GuestOrder[] : [];
    setOrders(rows);
    setDrafts((current) => {
      const next = { ...current };
      rows.forEach((order) => { if (!next[order.id]) next[order.id] = { status: order.status, deliveryFee: String(order.delivery_fee ?? 0), note: order.admin_note || '' }; });
      return next;
    });
    setError('');
  }, []);

  useEffect(() => { if (isAdmin) void Promise.resolve().then(() => load()); }, [isAdmin, load]);

  async function save(order: GuestOrder) {
    const draft = drafts[order.id];
    if (!draft || !Number.isFinite(Number(draft.deliveryFee)) || Number(draft.deliveryFee) < 0) {
      setError('Enter a valid delivery charge.'); return;
    }
    setBusyId(order.id); setError(''); setMessage('');
    const { error: updateError } = await supabase.rpc('admin_update_guest_cod_order', {
      p_order_id: order.id,
      p_status: draft.status,
      p_delivery_fee: Number(draft.deliveryFee),
      p_admin_note: draft.note.trim() || null,
    });
    if (updateError) setError(updateError.message.includes('ORDER_ALREADY_FINAL') ? 'This order is already completed or cancelled.' : 'Order update failed. Please retry.');
    else { setMessage(`${order.order_number} updated.`); await load(); }
    setBusyId('');
  }

  if (loading || adminLoading) return <div className="min-h-screen bg-slate-50 dark:bg-[#020617]"><Header /><main className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-500">Checking admin access…</main></div>;
  if (!isAdmin) return <div className="min-h-screen bg-slate-50 dark:bg-[#020617]"><Header /><main className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-xl font-bold">Admin access required</h1><Link href="/" className="mt-4 inline-block text-sm text-blue-600">Return to CampusTrader</Link></main></div>;

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-3 py-6 sm:px-5">
        <div className="mb-5 flex items-center justify-between gap-3"><div><Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500"><ArrowLeft className="size-4" /> Admin dashboard</Link><h1 className="mt-2 text-2xl font-bold">Guest COD orders</h1><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Customer details, order items, delivery charges and manual WhatsApp follow-up.</p></div><button type="button" onClick={()=>void load()} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold dark:border-white/10 dark:bg-[#0f172a]"><RefreshCw className="size-3.5" /> Refresh</button></div>
        {error ? <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-400/[0.08] dark:text-red-200">{error}</p> : null}
        {message ? <p role="status" className="mb-3 rounded-xl bg-blue-50 p-3 text-xs text-blue-800 dark:bg-blue-400/[0.08] dark:text-blue-200">{message}</p> : null}
        <div className="space-y-3">
          {orders.map((order) => {
            const draft = drafts[order.id] || { status: order.status, deliveryFee: String(order.delivery_fee), note: order.admin_note || '' };
            const customerMessage = `Hello ${order.customer_name}, this is CampusTrader. We are following up on order ${order.order_number}. Your items subtotal is ${kes(order.subtotal)} and discount is ${kes(order.discount_total)}. Delivery is ${kes(Number(draft.deliveryFee || 0))}. Current total: ${kes(Math.max(0, order.subtotal-order.discount_total+Number(draft.deliveryFee || 0)))}. Please confirm the delivery location: ${order.delivery_location}`;
            const customerPhone = normalizeKenyanPhone(order.customer_phone)?.replace(/[^0-9]/g, '') || '';
            const customerWhatsAppUrl = customerPhone ? `https://wa.me/${customerPhone}?text=${encodeURIComponent(customerMessage)}` : '#';
            const referrerPhone = normalizeKenyanPhone(order.referrer_phone || '')?.replace(/[^0-9]/g, '') || '';
            const referralRewardMessage = `Hello. Your friend completed a CampusTrader order using your referral code. Your KSh 100 reward credit is ${order.referral_reward_code}. Use it on your next cash-on-delivery order with the same phone number.`;
            const referralRewardUrl = referrerPhone && order.referral_reward_code ? `https://wa.me/${referrerPhone}?text=${encodeURIComponent(referralRewardMessage)}` : '#';
            const reviewLinks = (order.items || []).map((item) => `${item.title}: https://campustrader.co.ke/review/${item.review_token}`).join('\n');
            const reviewRequestMessage = `Hello ${order.customer_name}, thank you for completing your CampusTrader order ${order.order_number}. Please leave a verified review for the item(s) you received:\n${reviewLinks}`;
            const reviewRequestUrl = customerPhone ? `https://wa.me/${customerPhone}?text=${encodeURIComponent(reviewRequestMessage)}` : '#';
            return (
              <article key={order.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0f172a]">
                <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-600 dark:text-blue-300">{order.order_number} · {new Date(order.created_at).toLocaleString('en-KE')}</p><h2 className="mt-1 text-base font-bold">{order.customer_name}</h2><p className="mt-1 text-xs text-slate-500">{order.customer_phone} · {order.delivery_location}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-bold dark:bg-white/[0.06]">{order.status.replaceAll('_',' ')}</span></div>
                <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-white/[0.06] dark:border-white/[0.06]">
                  {(order.items || []).map((item,index)=><div key={item.listing_id} className="flex items-start justify-between gap-3 p-3 text-xs"><div className="min-w-0"><p className="font-semibold">{index+1}. {item.title}</p>{item.variant_label ? <p className="mt-1 text-[10px] text-slate-500">{item.variant_label}</p> : null}<p className="mt-1 text-[10px] text-slate-500">Qty {item.quantity} × {kes(item.unit_price)}</p></div><strong>{kes(item.line_total)}</strong></div>)}
                </div>
                <div className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-white/[0.04] sm:grid-cols-3"><p className="flex justify-between"><span>Subtotal</span><strong>{kes(order.subtotal)}</strong></p><p className="flex justify-between"><span>Discount</span><strong>−{kes(order.discount_total)}</strong></p><p className="flex justify-between"><span>Total</span><strong>{kes(order.total_amount)}</strong></p></div>
                {order.customer_note ? <p className="mt-3 text-xs text-slate-500">Customer note: {order.customer_note}</p> : null}
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  <label className="text-[11px] font-semibold">Order status<select value={draft.status} onChange={e=>setDrafts(v=>({...v,[order.id]:{...draft,status:e.target.value}}))} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-white/10 dark:bg-[#0b111b]">{statuses.map(status=><option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}</select></label>
                  <label className="text-[11px] font-semibold">Delivery charge (KSh)<input value={draft.deliveryFee} onChange={e=>setDrafts(v=>({...v,[order.id]:{...draft,deliveryFee:e.target.value}}))} type="number" min="0" step="1" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-white/10 dark:bg-[#0b111b]" /></label>
                  <label className="text-[11px] font-semibold">Admin note<input value={draft.note} onChange={e=>setDrafts(v=>({...v,[order.id]:{...draft,note:e.target.value}}))} maxLength={500} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs dark:border-white/10 dark:bg-[#0b111b]" /></label>
                </div>
                <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busyId===order.id} onClick={()=>void save(order)} className="min-h-10 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white disabled:opacity-50">{busyId===order.id?'Saving…':'Save order update'}</button><a href={customerWhatsAppUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-4 text-xs font-semibold dark:border-white/10"><MessageCircle className="size-4" /> WhatsApp customer</a>{order.status === 'completed' ? <a href={reviewRequestUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-blue-200 px-4 text-xs font-semibold text-blue-700 dark:border-blue-400/20 dark:text-blue-200">Request verified review</a> : null}</div>
                {order.customer_share_code ? <p className="mt-3 text-[10px] text-slate-500">Customer share code: <strong>{order.customer_share_code}</strong></p> : null}
                {order.referral_code ? <div className="mt-3 flex flex-wrap items-center gap-2 text-[10px] text-slate-500"><span>Referred by code {order.referral_code} · Reward status: {order.referral_reward_status}</span>{order.referral_reward_code ? <a href={referralRewardUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-blue-600 underline dark:text-blue-300">Send KSh 100 reward to referrer</a> : null}</div> : null}
              </article>
            );
          })}
          {!orders.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-[#0f172a]">No guest orders have been placed yet.</div> : null}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}

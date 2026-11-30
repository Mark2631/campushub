'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type GuestOrder = {
  id: string;
  order_number: string;
  listing_title_snapshot: string;
  quantity: number;
  total_amount: number;
  guest_name: string;
  guest_phone: string;
  campus: string;
  fulfillment_method: string;
  dropoff_location: string | null;
  order_status: string;
  management_note: string | null;
  created_at: string;
};

const statuses = [
  'pending_confirmation',
  'confirmed',
  'declined',
  'ready_for_collection',
  'out_for_delivery',
  'completed',
  'cancelled',
];

function label(value: string) {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AdminGuestOrders() {
  const [orders, setOrders] = useState<GuestOrder[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase
      .from('guest_orders')
      .select('id, order_number, listing_title_snapshot, quantity, total_amount, guest_name, guest_phone, campus, fulfillment_method, dropoff_location, order_status, management_note, created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (queryError) {
      setError('Guest orders could not be loaded. Check the database migration and admin access.');
      setOrders([]);
    } else {
      const rows = (data || []) as GuestOrder[];
      setOrders(rows);
      setNotes(Object.fromEntries(rows.map((row) => [row.id, row.management_note || ''])));
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function updateOrder(order: GuestOrder, nextStatus: string) {
    if (busyId) return;
    setBusyId(order.id);
    setError('');
    const confirmedAt = nextStatus === 'confirmed' ? new Date().toISOString() : order.order_status === 'confirmed' ? undefined : null;
    const update: Record<string, string | null> = {
      order_status: nextStatus,
      management_note: (notes[order.id] || '').trim() || null,
      updated_at: new Date().toISOString(),
    };
    if (confirmedAt !== undefined) update.confirmed_at = confirmedAt;
    const { error: updateError } = await supabase.from('guest_orders').update(update).eq('id', order.id);
    if (updateError) setError('The order status could not be updated. Refresh and try again.');
    else await load();
    setBusyId(null);
  }

  return (
    <section className="mb-8 rounded-3xl border border-blue-900/50 bg-zinc-950 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-300">Managed checkout</p>
          <h2 className="mt-1 text-xl font-bold text-white">Guest orders</h2>
          <p className="mt-1 text-sm text-zinc-400">Confirm supplier availability, item condition, final price and handover before accepting.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="rounded-xl border border-zinc-700 px-3 py-2 text-sm font-semibold text-zinc-200 disabled:opacity-50">Refresh</button>
      </div>
      {error ? <p role="alert" className="mt-4 rounded-xl bg-red-950/50 p-3 text-sm text-red-200">{error}</p> : null}
      {loading ? <p className="mt-5 text-sm text-zinc-400">Loading guest orders…</p> : orders.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">No guest orders have been placed yet.</p>
      ) : (
        <div className="mt-5 space-y-4">
          {orders.map((order) => (
            <article key={order.id} className="rounded-2xl border border-zinc-800 bg-black/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-sm font-bold text-blue-200">{order.order_number}</p>
                  <h3 className="mt-1 font-bold text-white">{order.listing_title_snapshot}</h3>
                  <p className="mt-1 text-xs text-zinc-400">{order.quantity} item(s) · KSh {Number(order.total_amount).toLocaleString('en-KE')} · {order.campus}</p>
                </div>
                <span className="rounded-full border border-zinc-700 px-3 py-1 text-xs font-semibold text-zinc-200">{label(order.order_status)}</span>
              </div>
              <div className="mt-3 grid gap-2 text-sm text-zinc-300 sm:grid-cols-2">
                <p><span className="text-zinc-500">Buyer:</span> {order.guest_name} · {order.guest_phone}</p>
                <p><span className="text-zinc-500">Handover:</span> {label(order.fulfillment_method)}{order.dropoff_location ? ` · ${order.dropoff_location}` : ''}</p>
                <p><span className="text-zinc-500">Payment:</span> Cash at handover</p>
                <p><span className="text-zinc-500">Placed:</span> {new Date(order.created_at).toLocaleString('en-KE')}</p>
              </div>
              <label className="mt-4 grid gap-1 text-xs font-semibold text-zinc-400">Management note / confirmed terms
                <textarea rows={2} value={notes[order.id] || ''} onChange={(event) => setNotes((current) => ({ ...current, [order.id]: event.target.value }))} placeholder="Supplier confirmed stock, condition, final price, collection point or delivery fee…" className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-normal text-white outline-none focus:border-blue-500" />
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <select aria-label={`Status for ${order.order_number}`} value={order.order_status} onChange={(event) => void updateOrder(order, event.target.value)} disabled={busyId === order.id} className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white disabled:opacity-50">
                  {statuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}
                </select>
                <button type="button" onClick={() => void updateOrder(order, order.order_status)} disabled={busyId === order.id} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busyId === order.id ? 'Saving…' : 'Save note'}</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

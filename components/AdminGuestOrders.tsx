'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

type GuestOrder = {
  id: string;
  seller_id: string;
  supplier_name?: string;
  supplier_phone?: string;
  supplier_contact_phone: string | null;
  order_number: string;
  listing_title_snapshot: string;
  listing_condition_snapshot: string;
  quantity: number;
  total_amount: number;
  guest_name: string;
  guest_phone: string;
  campus: string;
  fulfillment_method: string;
  dropoff_location: string | null;
  order_status: string;
  management_note: string | null;
  confirmed_total: number | null;
  confirmed_condition: string | null;
  confirmed_handover_details: string | null;
  delivery_fee: number;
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
  const [finalTotals, setFinalTotals] = useState<Record<string, string>>({});
  const [conditions, setConditions] = useState<Record<string, string>>({});
  const [handover, setHandover] = useState<Record<string, string>>({});
  const [deliveryFees, setDeliveryFees] = useState<Record<string, string>>({});
  const [supplierPhones, setSupplierPhones] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase
      .from('guest_orders')
      .select('id, seller_id, supplier_contact_phone, order_number, listing_title_snapshot, listing_condition_snapshot, quantity, total_amount, guest_name, guest_phone, campus, fulfillment_method, dropoff_location, order_status, management_note, confirmed_total, confirmed_condition, confirmed_handover_details, delivery_fee, created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (queryError) {
      setError('Guest orders could not be loaded. Check the database migration and admin access.');
      setOrders([]);
    } else {
      const rows = (data || []) as GuestOrder[];
      const supplierIds = Array.from(new Set(rows.map((row) => row.seller_id).filter(Boolean)));
      const supplierResponse = supplierIds.length
        ? await supabase.from('profiles').select('id, full_name, phone_number').in('id', supplierIds)
        : { data: [], error: null };
      const supplierMap = new Map((supplierResponse.data || []).map((profile) => [
        profile.id,
        { name: profile.full_name || 'Supplier contact', phone: profile.phone_number || '' },
      ]));
      const enrichedRows = rows.map((row) => ({
        ...row,
        supplier_name: supplierMap.get(row.seller_id)?.name || 'Supplier contact',
        supplier_phone: supplierMap.get(row.seller_id)?.phone || '',
      }));
      setOrders(enrichedRows);
      setNotes(Object.fromEntries(enrichedRows.map((row) => [row.id, row.management_note || ''])));
      setFinalTotals(Object.fromEntries(enrichedRows.map((row) => [row.id, row.confirmed_total == null ? '' : String(row.confirmed_total)])));
      setConditions(Object.fromEntries(enrichedRows.map((row) => [row.id, row.confirmed_condition || ''])));
      setHandover(Object.fromEntries(enrichedRows.map((row) => [row.id, row.confirmed_handover_details || ''])));
      setDeliveryFees(Object.fromEntries(enrichedRows.map((row) => [row.id, row.confirmed_total == null ? '' : String(row.delivery_fee)])));
      setSupplierPhones(Object.fromEntries(enrichedRows.map((row) => [row.id, row.supplier_contact_phone || row.supplier_phone || ''])));
    }
    setLoading(false);
  }, []);

  // Load the management order queue after authorization and mount.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { void load(); }, [load]);

  async function updateOrder(order: GuestOrder, nextStatus: string) {
    if (busyId) return;
    const total = Number(finalTotals[order.id]);
    const fee = Number(deliveryFees[order.id]);
    const condition = (conditions[order.id] || '').trim();
    const handoverDetails = (handover[order.id] || '').trim();
    const supplierPhone = (supplierPhones[order.id] || '').replace(/[^0-9+]/g, '');

    if (supplierPhone && !/^\+?[0-9]{10,13}$/.test(supplierPhone)) {
      setError('Enter a valid supplier phone number or leave the field blank.');
      return;
    }
    if (['ready_for_collection', 'out_for_delivery'].includes(nextStatus) && order.order_status !== 'confirmed') {
      setError('Confirm the supplier, condition, price and handover terms before preparing the order.');
      return;
    }
    if (nextStatus === 'completed' && !['ready_for_collection', 'out_for_delivery'].includes(order.order_status)) {
      setError('Mark the order ready for collection or out for delivery before completing it.');
      return;
    }
    if (nextStatus === 'ready_for_collection' && order.fulfillment_method !== 'campus_collection') {
      setError('This buyer requested delivery. Use Out for delivery after confirming the delivery details.');
      return;
    }
    if (nextStatus === 'out_for_delivery' && order.fulfillment_method !== 'delivery_requested') {
      setError('This buyer requested campus collection. Use Ready for collection.');
      return;
    }

    if (nextStatus === 'confirmed') {
      if (!supplierPhone || (notes[order.id] || '').trim().length < 10) {
        setError('Record the supplier contact number and a note confirming that management checked stock and the current price before confirming this order.');
        return;
      }
    }

    if (['confirmed', 'ready_for_collection', 'out_for_delivery', 'completed'].includes(nextStatus)) {
      if (!finalTotals[order.id]?.trim() || !Number.isFinite(total) || total <= 0 || !condition || handoverDetails.length < 4 || !deliveryFees[order.id]?.trim() || !Number.isFinite(fee) || fee < 0) {
        setError('Before confirming or progressing this order, enter a valid final total, verified condition, handover details and delivery fee.');
        return;
      }
      if (nextStatus === 'out_for_delivery' && order.fulfillment_method !== 'delivery_requested') {
        setError('This buyer requested campus collection. Confirm the handover with them before changing the order to delivery.');
        return;
      }
    }

    setBusyId(order.id);
    setError('');
    const update = {
      order_status: nextStatus,
      management_note: (notes[order.id] || '').trim() || null,
      supplier_contact_phone: supplierPhone || null,
      confirmed_total: Number.isFinite(total) && total > 0 ? total : null,
      confirmed_condition: condition || null,
      confirmed_handover_details: handoverDetails || null,
      delivery_fee: Number.isFinite(fee) && fee >= 0 ? fee : 0,
      confirmed_at: nextStatus === 'confirmed' ? new Date().toISOString() : order.order_status === 'pending_confirmation' ? null : undefined,
      updated_at: new Date().toISOString(),
    };
    const { error: updateError } = await supabase.from('guest_orders').update(update).eq('id', order.id);
    if (updateError) setError('The order could not be updated. Refresh and try again.');
    else await load();
    setBusyId(null);
  }

  return (
    <section className="mb-8 rounded-3xl border border-blue-900/50 bg-zinc-950 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-300">Managed checkout</p>
          <h2 className="mt-1 text-xl font-bold text-white">Guest orders</h2>
          <p className="mt-1 text-sm text-zinc-400">Contact the buyer, verify supplier stock and condition, then confirm the final price and handover terms.</p>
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
                  <p className="mt-1 text-xs text-zinc-400">{order.quantity} item(s) · Listed total KSh {Number(order.total_amount).toLocaleString('en-KE')} · {order.campus}</p>
                </div>
                <span className="rounded-full border border-zinc-700 px-3 py-1 text-xs font-semibold text-zinc-200">{label(order.order_status)}</span>
              </div>
              <div className="mt-3 grid gap-2 text-sm text-zinc-300 sm:grid-cols-2">
                <p><span className="text-zinc-500">Buyer:</span> {order.guest_name} · {order.guest_phone}</p>
                <p><span className="text-zinc-500">Handover requested:</span> {label(order.fulfillment_method)}{order.dropoff_location ? ` · ${order.dropoff_location}` : ''}</p>
                <p><span className="text-zinc-500">Payment:</span> Cash at handover</p>
                <p><span className="text-zinc-500">Placed:</span> {new Date(order.created_at).toLocaleString('en-KE')}</p>
              </div>
              <a href={`https://wa.me/${order.guest_phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello ${order.guest_name}, this is CampusTrader regarding order ${order.order_number} for ${order.listing_title_snapshot}.`)}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex rounded-lg border border-emerald-800 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-950/50">WhatsApp buyer</a>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <span>Supplier: {order.supplier_name}</span>
                {(supplierPhones[order.id] || order.supplier_phone) ? <a href={`https://wa.me/${(supplierPhones[order.id] || order.supplier_phone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello, this is CampusTrader. Please confirm current stock, condition and price for order ${order.order_number} — ${order.listing_title_snapshot}.`)}`} target="_blank" rel="noreferrer" className="rounded-lg border border-blue-800 px-3 py-2 font-bold text-blue-300 hover:bg-blue-950/50">WhatsApp supplier</a> : <span>No supplier phone recorded yet</span>}
              </div>
              <label className="mt-3 grid gap-1 text-xs font-semibold text-zinc-400">Supplier contact phone
                <input value={supplierPhones[order.id] || ''} onChange={(event) => setSupplierPhones((current) => ({ ...current, [order.id]: event.target.value }))} placeholder="07xx xxx xxx" className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-normal text-white outline-none focus:border-blue-500" />
              </label>

              <div className="mt-4 grid gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-semibold text-zinc-400">Final total payable (KSh, including delivery)
                  <input inputMode="decimal" value={finalTotals[order.id] || ''} onChange={(event) => setFinalTotals((current) => ({ ...current, [order.id]: event.target.value }))} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-normal text-white outline-none focus:border-blue-500" />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-zinc-400">Delivery fee included above (KSh)
                  <input inputMode="decimal" value={deliveryFees[order.id] ?? ''} placeholder="0 if no delivery fee" onChange={(event) => setDeliveryFees((current) => ({ ...current, [order.id]: event.target.value }))} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-normal text-white outline-none focus:border-blue-500" />
                </label>
                <label className="grid gap-1 text-xs font-semibold text-zinc-400">Condition confirmed with supplier
                  <select value={conditions[order.id] || ''} onChange={(event) => setConditions((current) => ({ ...current, [order.id]: event.target.value }))} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
                    <option value="">Select verified condition</option>
                    <option value="new">New</option>
                    <option value="used">Pre-owned</option>
                    <option value="refurbished">Refurbished</option>
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-semibold text-zinc-400">Confirmed collection point / delivery details
                  <input value={handover[order.id] || ''} onChange={(event) => setHandover((current) => ({ ...current, [order.id]: event.target.value }))} placeholder="Enter the agreed collection point or delivery arrangement" className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm font-normal text-white outline-none focus:border-blue-500" />
                </label>
              </div>
              <label className="mt-3 grid gap-1 text-xs font-semibold text-zinc-400">Internal management note
                <textarea rows={2} value={notes[order.id] || ''} onChange={(event) => setNotes((current) => ({ ...current, [order.id]: event.target.value }))} placeholder="Supplier contact, stock check, inspection or issue notes…" className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-normal text-white outline-none focus:border-blue-500" />
              </label>
              <div className="mt-3 flex flex-wrap gap-2">
                <select aria-label={`Status for ${order.order_number}`} value={order.order_status} onChange={(event) => void updateOrder(order, event.target.value)} disabled={busyId === order.id} className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white disabled:opacity-50">
                  {statuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}
                </select>
                <button type="button" onClick={() => void updateOrder(order, order.order_status)} disabled={busyId === order.id} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busyId === order.id ? 'Saving…' : 'Save details'}</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

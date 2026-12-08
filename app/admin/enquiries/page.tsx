'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Header from '../../../components/Header';
import BottomNav from '../../../components/BottomNav';
import useUser from '../../../hooks/useUser';
import { supabase } from '../../../lib/supabase';

type Enquiry = {
  id: string;
  user_id: string;
  items: Array<{ listing_id: string; title: string; category: string; condition: string; quantity: number; unit_price: number | null; line_total: number | null }>;
  item_count: number;
  displayed_subtotal: number;
  status: 'new' | 'contacted' | 'converted' | 'closed';
  admin_note: string | null;
  created_at: string;
  contacted_at: string | null;
};

type Customer = {
  id: string;
  full_name: string | null;
  email: string | null;
  phone_number: string | null;
  campus: string | null;
};

const money = (value: number) => 'KSh ' + Number(value || 0).toLocaleString('en-KE');

export default function AdminEnquiriesPage() {
  const { loading, isAdmin, adminLoading } = useUser();
  const [rows, setRows] = useState<Enquiry[]>([]);
  const [customers, setCustomers] = useState<Record<string, Customer>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [loadingRows, setLoadingRows] = useState(true);

  const loadRows = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingRows(true);
    const { data, error: queryError } = await supabase
      .from('whatsapp_order_enquiries')
      .select('id,user_id,items,item_count,displayed_subtotal,status,admin_note,created_at,contacted_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (queryError) {
      setError('Could not load order enquiries. Check the database connection and admin permissions.');
      setRows([]);
      setCustomers({});
      setLoadingRows(false);
      return;
    }

    const nextRows = (data || []) as Enquiry[];
    setRows(nextRows);
    setNotes((current) => {
      const next = { ...current };
      nextRows.forEach((row) => {
        if (next[row.id] === undefined) next[row.id] = row.admin_note || '';
      });
      return next;
    });

    const userIds = Array.from(new Set(nextRows.map((row) => row.user_id)));
    if (userIds.length) {
      const { data: profiles, error: profileError } = await supabase
        .from('profiles')
        .select('id,full_name,email,phone_number,campus')
        .in('id', userIds);
      if (profileError) {
        setError('Enquiries loaded, but customer contact details could not be retrieved.');
        setCustomers({});
      } else {
        setError('');
        setCustomers(Object.fromEntries(((profiles || []) as Customer[]).map((profile) => [profile.id, profile])));
      }
    } else {
      setError('');
      setCustomers({});
    }
    setLoadingRows(false);
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) void loadRows();
    else if (!loading && !adminLoading) setLoadingRows(false);
  }, [isAdmin, loading, adminLoading, loadRows]);

  async function updateStatus(row: Enquiry, status: Enquiry['status']) {
    setBusyId(row.id);
    setError('');
    const now = new Date().toISOString();
    const patch = {
      status,
      updated_at: now,
      ...(status === 'contacted' ? { contacted_at: now } : {}),
      ...(status === 'closed' ? { closed_at: now } : {}),
      ...(status === 'new' ? { contacted_at: null, closed_at: null } : {}),
    };
    const { error: updateError } = await supabase
      .from('whatsapp_order_enquiries')
      .update(patch)
      .eq('id', row.id)
      .select('id')
      .maybeSingle();
    if (updateError) setError('Could not update this enquiry. Refresh and try again.');
    else await loadRows();
    setBusyId('');
  }

  async function saveNote(row: Enquiry) {
    setBusyId(row.id);
    setError('');
    const { error: updateError } = await supabase
      .from('whatsapp_order_enquiries')
      .update({ admin_note: notes[row.id] || null, updated_at: new Date().toISOString() })
      .eq('id', row.id)
      .select('id')
      .maybeSingle();
    if (updateError) setError('Could not save the administrator note.');
    else await loadRows();
    setBusyId('');
  }

  if (loading || adminLoading) return <div className="min-h-screen bg-slate-950 text-white"><Header /><main className="mx-auto max-w-5xl p-5 pt-24">Checking administrator access…</main><BottomNav /></div>;
  if (!isAdmin) return <div className="min-h-screen bg-slate-950 text-white"><Header /><main className="mx-auto max-w-5xl p-5 pt-24"><h1 className="text-xl font-bold">Access denied</h1><p className="mt-2 text-sm text-slate-400">This queue is restricted to CampusTrader administrators.</p><Link className="mt-4 inline-block text-blue-300 underline" href="/admin">Return to admin dashboard</Link></main><BottomNav /></div>;

  return (
    <div className="min-h-screen bg-slate-950 pb-24 text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-10 pt-8">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-300">Operations</p><h1 className="mt-1 text-2xl font-bold">WhatsApp order enquiries</h1><p className="mt-2 text-sm text-slate-400">Saved cart enquiries awaiting availability checks and customer follow-up. These are not confirmed orders or payments.</p></div>
          <Link href="/admin" className="shrink-0 text-sm font-semibold text-blue-300 hover:underline">Admin dashboard</Link>
        </div>
        <div className="mb-4 flex items-center justify-between"><p className="text-sm text-slate-400">{rows.length} recent enquiries</p><button type="button" onClick={() => void loadRows()} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-900">Refresh</button></div>
        {error ? <p role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p> : null}
        {loadingRows ? <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">Loading enquiries…</div> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No WhatsApp order enquiries have been saved yet.</div> : (
          <div className="space-y-3">
            {rows.map((row) => {
              const customer = customers[row.user_id];
              return (
                <article key={row.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-blue-300">CT-{row.id.slice(0, 8).toUpperCase()}</p>
                      <p className="mt-1 text-xs text-slate-500">{new Date(row.created_at).toLocaleString('en-KE')}</p>
                      <p className="mt-1 text-sm font-semibold">{customer?.full_name || 'CampusTrader customer'}</p>
                      <p className="text-xs text-slate-400">{customer?.campus || 'Campus not recorded'}</p>
                      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        {customer?.phone_number ? <a className="text-blue-300 underline" href={`tel:${customer.phone_number}`}>{customer.phone_number}</a> : <span className="text-amber-300">No phone number saved</span>}
                        {customer?.email ? <a className="text-blue-300 underline" href={`mailto:${customer.email}`}>{customer.email}</a> : null}
                      </div>
                      <p className="mt-1 text-[10px] text-slate-600">Customer ID: {row.user_id}</p>
                    </div>
                    <span className="rounded-full border border-slate-700 px-3 py-1 text-xs font-semibold capitalize">{row.status}</span>
                  </div>
                  <div className="mt-4 divide-y divide-slate-800 rounded-xl border border-slate-800">
                    {row.items.map((item, index) => <div key={item.listing_id + '-' + index} className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 text-sm"><div><p className="font-semibold">{item.title}</p><p className="mt-1 text-xs text-slate-500">{item.category} · {item.condition} · Qty {item.quantity}</p></div><p className="text-xs font-semibold text-slate-300">{item.line_total == null ? 'Price to confirm' : money(item.line_total)}</p></div>)}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-bold">Database-verified subtotal: {money(Number(row.displayed_subtotal))}</p><div className="flex flex-wrap gap-2">
                    {row.status === 'new' ? <button disabled={busyId === row.id} onClick={() => void updateStatus(row,'contacted')} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold disabled:opacity-50">Mark contacted</button> : null}
                    {row.status !== 'converted' && row.status !== 'closed' ? <button disabled={busyId === row.id} onClick={() => void updateStatus(row,'converted')} className="rounded-lg border border-blue-500/40 px-3 py-2 text-xs font-semibold text-blue-200 disabled:opacity-50">Mark converted</button> : null}
                    {row.status !== 'closed' ? <button disabled={busyId === row.id} onClick={() => void updateStatus(row,'closed')} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">Close</button> : <button disabled={busyId === row.id} onClick={() => void updateStatus(row,'new')} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">Reopen</button>}
                  </div></div>
                  <div className="mt-4">
                    <label className="block text-xs font-semibold text-slate-400" htmlFor={`note-${row.id}`}>Internal note</label>
                    <textarea id={`note-${row.id}`} value={notes[row.id] ?? ''} onChange={(event) => setNotes((current) => ({ ...current, [row.id]: event.target.value }))} rows={2} maxLength={2000} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500" placeholder="Stock confirmation, supplier follow-up, delivery arrangement…" />
                    <button disabled={busyId === row.id} onClick={() => void saveNote(row)} className="mt-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">Save note</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}

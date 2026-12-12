'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { MessageCircle, RefreshCw } from 'lucide-react';
import Header from '../../../components/Header';
import BottomNav from '../../../components/BottomNav';
import useUser from '../../../hooks/useUser';
import { supabase } from '../../../lib/supabase';

type RequestRow = {
  id: string;
  user_id: string | null;
  title: string;
  description: string | null;
  category: string | null;
  min_price: number | null;
  max_price: number | null;
  location: string | null;
  status: string;
  created_at: string;
};
type AdminMeta = {
  contacted_at: string | null;
  closed_at: string | null;
};
type ContactRow = {
  request_id: string;
  contact_name: string;
  contact_phone: string;
  request_kind: string;
  needed_by: string | null;
};
const money = (value: number) => 'KSh ' + Number(value || 0).toLocaleString('en-KE');

function whatsappNumber(value: string) {
  return value.replace(/\D/g, '');
}

export default function AdminRequestsPage() {
  const { loading, isAdmin, adminLoading, user } = useUser();
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [contacts, setContacts] = useState<Record<string, ContactRow>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [adminMeta, setAdminMeta] = useState<Record<string, AdminMeta>>({});
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [loadingRows, setLoadingRows] = useState(true);

  const loadRows = useCallback(async () => {
    if (!isAdmin) return;
    const { data, error: queryError } = await supabase
      .from('item_requests')
      .select('id,user_id,title,description,category,min_price,max_price,location,status,created_at')
      .order('created_at', { ascending: false })
      .limit(150);
    if (queryError) {
      setError('Could not load customer requests. Check administrator permissions and refresh.');
      setRows([]);
      setContacts({});
      setLoadingRows(false);
      return;
    }

    const nextRows = (data || []) as RequestRow[];
    setRows(nextRows);
    if (nextRows.length) {
      let loadError = '';
      const { data: adminNoteRows, error: adminNoteError } = await supabase
        .from('item_request_admin_notes')
        .select('request_id,admin_note,contacted_at,closed_at')
        .in('request_id', nextRows.map((row) => row.id));
      if (adminNoteError) {
        loadError = 'Requests loaded, but private administrator notes could not be retrieved.';
        setAdminMeta({});
      } else {
        const noteRows = (adminNoteRows || []) as Array<{ request_id: string; admin_note: string | null; contacted_at: string | null; closed_at: string | null }>;
        setAdminMeta(Object.fromEntries(noteRows.map((row) => [row.request_id, { contacted_at: row.contacted_at, closed_at: row.closed_at }])));
        setNotes(Object.fromEntries(noteRows.map((row) => [row.request_id, row.admin_note || ''])));
      }

      const { data: contactRows, error: contactError } = await supabase
        .from('item_request_contacts')
        .select('request_id,contact_name,contact_phone,request_kind,needed_by')
        .in('request_id', nextRows.map((row) => row.id));
      if (contactError) {
        loadError = 'Requests loaded, but private customer contact details could not be retrieved.';
        setContacts({});
      } else {
        setContacts(Object.fromEntries(((contactRows || []) as ContactRow[]).map((row) => [row.request_id, row])));
      }
      setError(loadError);
    } else {
      setContacts({});
      setNotes({});
      setAdminMeta({});
      setError('');
    }
    setLoadingRows(false);
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) void Promise.resolve().then(() => loadRows());
  }, [isAdmin, loadRows]);

  async function updateStatus(row: RequestRow, status: string) {
    setBusyId(row.id);
    setError('');
    const now = new Date().toISOString();
    const { error: updateError } = await supabase.from('item_requests')
      .update({ status, updated_at: now })
      .eq('id', row.id).select('id').maybeSingle();
    if (updateError) {
      setError('Could not update this request. Refresh and try again.');
    } else {
      const currentMeta = adminMeta[row.id] || { contacted_at: null, closed_at: null };
      const metaPatch = {
        request_id: row.id,
        admin_note: notes[row.id] || null,
        contacted_at: status === 'contacted' ? now : status === 'open' ? null : currentMeta.contacted_at,
        closed_at: status === 'closed' || status === 'fulfilled' ? now : status === 'open' ? null : currentMeta.closed_at,
        updated_by: user?.id || null,
        updated_at: now,
      };
      const { error: metaError } = await supabase.from('item_request_admin_notes').upsert(metaPatch, { onConflict: 'request_id' });
      await loadRows();
      if (metaError) setError('Request status was updated, but its private follow-up timestamp could not be saved.');
    }
    setBusyId('');
  }

  async function saveNote(row: RequestRow) {
    setBusyId(row.id);
    setError('');
    const currentMeta = adminMeta[row.id] || { contacted_at: null, closed_at: null };
    const { error: updateError } = await supabase.from('item_request_admin_notes').upsert({
      request_id: row.id,
      admin_note: notes[row.id] || null,
      contacted_at: currentMeta.contacted_at,
      closed_at: currentMeta.closed_at,
      updated_by: user?.id || null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'request_id' });
    if (updateError) setError('Could not save the internal note.');
    else await loadRows();
    setBusyId('');
  }

  if (loading || adminLoading) return <div className="min-h-screen bg-slate-950 text-white"><Header /><main className="mx-auto max-w-5xl p-5 pt-24">Checking administrator access…</main><BottomNav /></div>;
  if (!isAdmin) return <div className="min-h-screen bg-slate-950 text-white"><Header /><main className="mx-auto max-w-5xl p-5 pt-24"><h1 className="text-xl font-bold">Access denied</h1><Link href="/admin" className="mt-4 inline-block text-blue-300 underline">Return to admin dashboard</Link></main><BottomNav /></div>;

  return (
    <div className="min-h-screen bg-slate-950 pb-24 text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-10 pt-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-300">Operations</p><h1 className="mt-1 text-2xl font-bold">Customer requests</h1><p className="mt-2 max-w-2xl text-sm text-slate-400">Requests submitted through the concierge form. The customer still receives the WhatsApp handoff; this queue gives CT a saved record and follow-up details.</p></div>
          <div className="flex flex-wrap gap-3 text-sm font-semibold"><Link href="/admin/suppliers" className="text-blue-300 hover:underline">Supplier submissions</Link><Link href="/admin" className="text-blue-300 hover:underline">Dashboard</Link></div>
        </div>
        <div className="mb-4 flex items-center justify-between"><p className="text-sm text-slate-400">{rows.length} saved requests</p><button type="button" onClick={() => { setLoadingRows(true); void loadRows(); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-900"><RefreshCw className="size-3.5" /> Refresh</button></div>
        {error ? <p role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p> : null}
        {loadingRows ? <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">Loading customer requests…</div> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No customer requests have been received yet.</div> : (
          <div className="space-y-3">
            {rows.map((row) => {
              const contact = contacts[row.id];
              const range = row.min_price != null || row.max_price != null
                ? `${row.min_price != null ? money(Number(row.min_price)) : 'No minimum'} – ${row.max_price != null ? money(Number(row.max_price)) : 'No maximum'}`
                : 'Budget not specified';
              const phone = contact?.contact_phone ? whatsappNumber(contact.contact_phone) : '';
              const message = `Hello ${contact?.contact_name || 'there'}, this is CampusTrader following up on request CT-REQ-${row.id.slice(0,8).toUpperCase()} for "${row.title}". We are checking availability and will confirm the full price and fulfilment details before you commit.`;
              const wa = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : '';
              return (
                <article key={row.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><p className="text-xs font-bold text-blue-300">CT-REQ-{row.id.slice(0,8).toUpperCase()}</p><h2 className="mt-1 text-lg font-bold">{row.title}</h2><p className="mt-1 text-xs text-slate-400">{row.category || 'Other'} · {contact?.request_kind || 'Request'} · {new Date(row.created_at).toLocaleString('en-KE')}</p></div>
                    <span className="rounded-full border border-slate-700 px-3 py-1 text-xs font-semibold capitalize">{row.status}</span>
                  </div>
                  {row.description ? <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-300">{row.description}</p> : null}
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Customer contact</p><p className="mt-1 text-sm font-semibold">{contact?.contact_name || 'Not recorded'}</p>{contact?.contact_phone ? <a href={`tel:${contact.contact_phone}`} className="mt-1 inline-block text-sm text-blue-300 underline">{contact.contact_phone}</a> : <p className="mt-1 text-xs text-amber-300">No phone number recorded</p>}{contact?.needed_by ? <p className="mt-2 text-xs text-slate-400">Needed by: {contact.needed_by}</p> : null}{adminMeta[row.id]?.contacted_at ? <p className="mt-2 text-xs text-slate-500">Contacted: {new Date(adminMeta[row.id].contacted_at || '').toLocaleString('en-KE')}</p> : null}{adminMeta[row.id]?.closed_at ? <p className="mt-1 text-xs text-slate-500">Closed/fulfilled: {new Date(adminMeta[row.id].closed_at || '').toLocaleString('en-KE')}</p> : null}</div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Request details</p><p className="mt-1 text-sm">{row.location || 'Location not recorded'}</p><p className="mt-1 text-xs text-slate-400">{range}</p><p className="mt-2 text-[10px] text-slate-600">{row.user_id ? 'Signed-in customer' : 'Guest request'}</p></div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">{wa ? <a href={wa} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"><MessageCircle className="size-4" /> Continue in WhatsApp</a> : null}
                      {row.status === 'open' ? <button disabled={busyId===row.id} onClick={()=>void updateStatus(row,'contacted')} className="rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Mark contacted</button> : null}
                      {row.status !== 'fulfilled' ? <button disabled={busyId===row.id} onClick={()=>void updateStatus(row,'fulfilled')} className="rounded-xl border border-slate-700 px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Mark fulfilled</button> : null}
                      {row.status !== 'closed' ? <button disabled={busyId===row.id} onClick={()=>void updateStatus(row,'closed')} className="rounded-xl border border-slate-700 px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Close</button> : <button disabled={busyId===row.id} onClick={()=>void updateStatus(row,'open')} className="rounded-xl border border-slate-700 px-3 py-2.5 text-xs font-semibold disabled:opacity-50">Reopen</button>}</div>
                  </div>
                  <div className="mt-4"><label htmlFor={`request-note-${row.id}`} className="block text-xs font-semibold text-slate-400">Internal CT note</label><textarea id={`request-note-${row.id}`} value={notes[row.id] ?? ''} onChange={e=>setNotes(current=>({...current,[row.id]:e.target.value}))} rows={2} maxLength={2000} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" placeholder="Supplier availability, price quoted, follow-up or agreed next step…" /><button disabled={busyId===row.id} onClick={()=>void saveNote(row)} className="mt-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">Save note</button></div>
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

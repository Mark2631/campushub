'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Header from '../../../components/Header';
import BottomNav from '../../../components/BottomNav';
import useUser from '../../../hooks/useUser';
import { supabase } from '../../../lib/supabase';

type SubmissionStatus = 'submitted' | 'reviewing' | 'approved' | 'rejected';

type Submission = {
  id: string;
  supplier_id: string;
  contact_name: string;
  contact_phone: string;
  title: string;
  category: string;
  supplier_price: number;
  negotiable: boolean;
  condition: string;
  description: string;
  item_location: string | null;
  media_paths: string[];
  status: SubmissionStatus;
  admin_note: string | null;
  customer_price: number | null;
  created_at: string;
};

type Draft = { status: SubmissionStatus; customerPrice: string; adminNote: string };

const money = (value: number) => 'KSh ' + Number(value || 0).toLocaleString('en-KE');

export default function AdminSuppliersPage() {
  const { loading, isAdmin, adminLoading, user } = useUser();
  const [rows, setRows] = useState<Submission[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string[]>>({});
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [loadingRows, setLoadingRows] = useState(true);

  const loadRows = useCallback(async () => {
    if (!isAdmin) return;
    const { data, error: queryError } = await supabase
      .from('supplier_submissions')
      .select('id,supplier_id,contact_name,contact_phone,title,category,supplier_price,negotiable,condition,description,item_location,media_paths,status,admin_note,customer_price,created_at')
      .order('created_at', { ascending: false })
      .limit(100);

    if (queryError) {
      setError('Could not load supplier submissions. Check the database connection and administrator permissions.');
      setRows([]);
      setLoadingRows(false);
      return;
    }

    const nextRows = (data || []) as Submission[];
    setRows(nextRows);
    setDrafts((current) => {
      const next = { ...current };
      nextRows.forEach((row) => {
        if (!next[row.id]) {
          next[row.id] = {
            status: row.status,
            customerPrice: row.customer_price == null ? '' : String(row.customer_price),
            adminNote: row.admin_note || '',
          };
        }
      });
      return next;
    });

    const urlEntries = await Promise.all(nextRows.map(async (row) => {
      const urls = await Promise.all(row.media_paths.map(async (path) => {
        const { data: signed, error: signedError } = await supabase.storage
          .from('supplier-submissions')
          .createSignedUrl(path, 3600);
        return signedError ? '' : signed?.signedUrl || '';
      }));
      return [row.id, urls.filter(Boolean)] as const;
    }));
    setSignedUrls(Object.fromEntries(urlEntries));
    setError('');
    setLoadingRows(false);
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (active) void loadRows();
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isAdmin, loadRows]);

  async function saveReview(row: Submission) {
    const draft = drafts[row.id];
    if (!draft || !user?.id) return;
    const customerPrice = draft.customerPrice.trim() ? Number(draft.customerPrice) : null;
    if (draft.status === 'approved' && (!customerPrice || !Number.isFinite(customerPrice) || customerPrice <= 0)) {
      setError('Set a valid CampusTrader customer price before approving a supplier submission.');
      return;
    }
    if (draft.customerPrice.trim() && (!customerPrice || !Number.isFinite(customerPrice) || customerPrice <= 0)) {
      setError('Enter a valid customer price or leave it blank.');
      return;
    }

    setBusyId(row.id);
    setError('');
    const now = new Date().toISOString();
    const { error: updateError } = await supabase
      .from('supplier_submissions')
      .update({
        status: draft.status,
        customer_price: customerPrice,
        admin_note: draft.adminNote.trim() || null,
        reviewed_by: user.id,
        reviewed_at: now,
        updated_at: now,
      })
      .eq('id', row.id)
      .select('id')
      .maybeSingle();

    if (updateError) {
      setError('Could not save this review. Check administrator permissions and try again.');
      setBusyId('');
      return;
    }
    await loadRows();
    setBusyId('');
  }

  if (loading || adminLoading) return <div className="min-h-screen bg-slate-950 text-white"><Header /><main className="mx-auto max-w-5xl p-5 pt-24">Checking administrator access…</main><BottomNav /></div>;
  if (!isAdmin) return <div className="min-h-screen bg-slate-950 text-white"><Header /><main className="mx-auto max-w-5xl p-5 pt-24"><h1 className="text-xl font-bold">Access denied</h1><Link className="mt-4 inline-block text-blue-300 underline" href="/admin">Return to admin dashboard</Link></main><BottomNav /></div>;

  return (
    <div className="min-h-screen bg-slate-950 pb-24 text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-10 pt-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-300">Operations</p>
            <h1 className="mt-1 text-2xl font-bold">Supplier submissions</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">Review supplier details and private product photos, agree the customer price, and record the decision. Approval does not automatically publish a catalogue listing.</p>
          </div>
          <div className="flex gap-3">
            <Link href="/admin/enquiries" className="text-sm font-semibold text-blue-300 hover:underline">Order enquiries</Link>
            <Link href="/admin" className="text-sm font-semibold text-blue-300 hover:underline">Admin dashboard</Link>
          </div>
        </div>
        <div className="mb-4 flex items-center justify-between">
          <p className="text-sm text-slate-400">{rows.length} recent submissions</p>
          <button type="button" onClick={() => { setLoadingRows(true); void loadRows(); }} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-900">Refresh</button>
        </div>
        {error ? <p role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p> : null}
        {loadingRows ? <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">Loading supplier submissions…</div> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No supplier submissions have been received.</div> : (
          <div className="space-y-4">
            {rows.map((row) => {
              const draft = drafts[row.id] || { status: row.status, customerPrice: '', adminNote: '' };
              return (
                <article key={row.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-blue-300">CT-SUP-{row.id.slice(0, 8).toUpperCase()}</p>
                      <h2 className="mt-1 text-lg font-bold">{row.title}</h2>
                      <p className="mt-1 text-xs text-slate-400">{row.category} · {row.condition} · {new Date(row.created_at).toLocaleString('en-KE')}</p>
                    </div>
                    <span className="rounded-full border border-slate-700 px-3 py-1 text-xs font-semibold capitalize">{row.status}</span>
                  </div>
                  <div className="mt-4 grid gap-4 md:grid-cols-[1fr_220px]">
                    <div>
                      <p className="whitespace-pre-wrap text-sm leading-6 text-slate-300">{row.description}</p>
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-400">
                        <span>Supplier: <strong className="text-slate-200">{row.contact_name}</strong></span>
                        <a className="text-blue-300 underline" href={`tel:${row.contact_phone}`}>{row.contact_phone}</a>
                        {row.item_location ? <span>Location: {row.item_location}</span> : null}
                      </div>
                      <p className="mt-3 text-sm">Supplier asking price: <strong>{money(Number(row.supplier_price))}</strong> {row.negotiable ? <span className="text-xs text-slate-400">(negotiable)</span> : null}</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                      <label className="block text-xs font-semibold text-slate-400" htmlFor={`price-${row.id}`}>CT customer price (KSh)</label>
                      <input id={`price-${row.id}`} type="number" min="1" step="1" value={draft.customerPrice} onChange={(event) => setDrafts((current) => ({ ...current, [row.id]: { ...draft, customerPrice: event.target.value } }))} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white" placeholder="Set after review" />
                      <p className="mt-2 text-[11px] text-slate-500">The final customer price is set by CT.</p>
                    </div>
                  </div>
                  {signedUrls[row.id]?.length ? <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">{signedUrls[row.id].map((url, index) => <a key={url} href={url} target="_blank" rel="noreferrer" className="relative aspect-square overflow-hidden rounded-lg border border-slate-800 bg-slate-950"><Image src={url} alt={`${row.title} supplier photo ${index + 1}`} fill unoptimized sizes="120px" className="object-cover" /></a>)}</div> : <p className="mt-4 text-xs text-amber-300">No readable photos are currently available for this submission.</p>}
                  <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto] sm:items-end">
                    <label className="block text-xs font-semibold text-slate-400" htmlFor={`status-${row.id}`}>Review status
                      <select id={`status-${row.id}`} value={draft.status} onChange={(event) => setDrafts((current) => ({ ...current, [row.id]: { ...draft, status: event.target.value as SubmissionStatus } }))} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white">
                        <option value="submitted">Submitted</option>
                        <option value="reviewing">Reviewing</option>
                        <option value="approved">Approved for catalogue</option>
                        <option value="rejected">Rejected</option>
                      </select>
                    </label>
                    <label className="block text-xs font-semibold text-slate-400" htmlFor={`note-${row.id}`}>Internal note
                      <textarea id={`note-${row.id}`} value={draft.adminNote} onChange={(event) => setDrafts((current) => ({ ...current, [row.id]: { ...draft, adminNote: event.target.value } }))} rows={2} maxLength={2000} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" placeholder="Supplier follow-up, condition check, margin or publication notes…" />
                    </label>
                    <button type="button" disabled={busyId === row.id} onClick={() => void saveReview(row)} className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{busyId === row.id ? 'Saving…' : 'Save review'}</button>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500">Supplier account: {row.supplier_id}</p>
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

'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ExternalLink, MessageCircle, RefreshCw } from 'lucide-react';
import Header from '../../../components/Header';
import BottomNav from '../../../components/BottomNav';
import useUser from '../../../hooks/useUser';
import { supabase } from '../../../lib/supabase';
import { normalizeKenyanPhone } from '../../../lib/phoneValidation';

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
  rejection_reason: string | null;
  customer_price: number | null;
  published_listing_id: string | null;
  media_ready: boolean;
  whatsapp_opt_in: boolean;
  created_at: string;
};
type Draft = {
  title: string;
  category: string;
  description: string;
  condition: string;
  location: string;
  customerPrice: string;
  negotiable: boolean;
  adminNote: string;
  rejectionReason: string;
  status: 'submitted' | 'reviewing' | 'rejected';
};
const money = (value: number) => 'KSh ' + Number(value || 0).toLocaleString('en-KE');
const categories = ['Electronics','Fashion','Home & Living','Books & Stationery','Food & Drinks','Accommodation & Rentals','Services','Beauty & Personal Care','Sports & Outdoors','Business Offers','Other'];
const conditions = ['new','used','refurbished','service'];

function toWhatsAppNumber(value: string) {
  const normalized = normalizeKenyanPhone(value);
  return normalized ? normalized.replace(/\D/g, '') : '';
}

export default function AdminSuppliersPage() {
  const { loading, isAdmin, adminLoading, user } = useUser();
  const [rows, setRows] = useState<Submission[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string[]>>({});
  const [mediaSelection, setMediaSelection] = useState<Record<string, boolean[]>>({});
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [loadingRows, setLoadingRows] = useState(true);

  const loadRows = useCallback(async () => {
    if (!isAdmin) return;
    const { data, error: queryError } = await supabase
      .from('supplier_submissions')
      .select('id,supplier_id,contact_name,contact_phone,title,category,supplier_price,negotiable,condition,description,item_location,media_paths,status,rejection_reason,customer_price,published_listing_id,media_ready,whatsapp_opt_in,created_at')
      .eq('media_ready', true)
      .order('created_at', { ascending: false })
      .limit(100);
    if (queryError) {
      setError('Could not load supplier submissions. Check the database connection and administrator permissions.');
      setRows([]);
      setLoadingRows(false);
      return;
    }

    const nextRows = (data || []) as Submission[];
    const { data: noteRows, error: noteError } = nextRows.length
      ? await supabase.from('supplier_submission_admin_notes').select('submission_id,admin_note').in('submission_id', nextRows.map((row) => row.id))
      : { data: [], error: null };
    const noteMap = Object.fromEntries(((noteRows || []) as Array<{ submission_id: string; admin_note: string | null }>).map((row) => [row.submission_id, row.admin_note || '']));
    setAdminNotes(noteMap);
    setRows(nextRows);
    setMediaSelection((current) => {
      const next = { ...current };
      nextRows.forEach((row) => { if (!next[row.id]) next[row.id] = row.media_paths.map(() => true); });
      return next;
    });
    setDrafts((current) => {
      const next = { ...current };
      nextRows.forEach((row) => {
        if (!next[row.id]) next[row.id] = {
          title: row.title,
          category: row.category,
          description: row.description || '',
          condition: row.condition.toLowerCase(),
          location: row.item_location || '',
          customerPrice: row.customer_price == null ? '' : String(row.customer_price),
          negotiable: row.negotiable,
          adminNote: noteMap[row.id] || '',
          rejectionReason: row.rejection_reason || '',
          status: row.status === 'rejected' ? 'rejected' : row.status === 'reviewing' ? 'reviewing' : 'submitted',
        };
      });
      return next;
    });

    const urlEntries = await Promise.all(nextRows.map(async (row) => {
      const urls = await Promise.all(row.media_paths.map(async (path) => {
        const { data: signed, error: signedError } = await supabase.storage.from('supplier-submissions').createSignedUrl(path, 3600);
        return signedError ? '' : signed?.signedUrl || '';
      }));
      return [row.id, urls] as const;
    }));
    setSignedUrls(Object.fromEntries(urlEntries));
    setError(noteError ? 'Supplier submissions loaded, but private CT notes could not be retrieved.' : '');
    setLoadingRows(false);
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    void Promise.resolve().then(() => loadRows());
  }, [isAdmin, loadRows]);

  function patchDraft(rowId: string, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [rowId]: { ...current[rowId], ...patch } }));
  }

  async function saveReview(row: Submission) {
    const draft = drafts[row.id];
    if (!draft || !user?.id) return;
    if (draft.status === 'rejected' && draft.rejectionReason.trim().length < 5) {
      setError('Add a clear reason before rejecting this submission. The reason will be shared with the supplier.');
      return;
    }
    setBusyId(row.id);
    setError('');
    const now = new Date().toISOString();
    const { error: updateError } = await supabase.from('supplier_submissions').update({
      status: draft.status,
      rejection_reason: draft.status === 'rejected' ? draft.rejectionReason.trim() : null,
      reviewed_by: user.id,
      reviewed_at: now,
      updated_at: now,
    }).eq('id', row.id).select('id').maybeSingle();
    if (updateError) {
      setError('Could not save the review. Refresh and try again.');
      setBusyId('');
      return;
    }
    const { error: noteError } = await supabase.from('supplier_submission_admin_notes').upsert({
      submission_id: row.id,
      admin_note: draft.adminNote.trim() || null,
      updated_by: user.id,
      updated_at: now,
    }, { onConflict: 'submission_id' });
    await loadRows();
    if (noteError) setError('The review decision was saved, but the private CT note could not be saved.');
    setBusyId('');
  }

  async function publishSubmission(row: Submission) {
    const draft = drafts[row.id];
    if (!draft || !user?.id) return;
    const customerPrice = Number(draft.customerPrice);
    if (!draft.title.trim() || !draft.category || !Number.isFinite(customerPrice) || customerPrice <= 0) {
      setError('Complete the public title, category and CampusTrader customer price before publishing.');
      return;
    }
    if (customerPrice < Number(row.supplier_price)) {
      setError('The public CampusTrader price cannot be lower than the supplier asking price.');
      return;
    }
    const selectedMediaPaths = row.media_paths.filter((_, index) => mediaSelection[row.id]?.[index] !== false);
    if (selectedMediaPaths.length < 1 || selectedMediaPaths.length > 6) {
      setError('Select at least one supplier photo before publishing.');
      return;
    }

    setBusyId(row.id);
    setError('');
    const uploadedPaths: string[] = [];
    try {
      const mediaUrls: string[] = [];
      for (let index = 0; index < selectedMediaPaths.length; index += 1) {
        const sourcePath = selectedMediaPaths[index];
        const { data: blob, error: downloadError } = await supabase.storage.from('supplier-submissions').download(sourcePath);
        if (downloadError || !blob) throw new Error('A private supplier photo could not be read. Refresh the submission and try again.');
        const extension = sourcePath.split('.').pop()?.toLowerCase() || 'jpg';
        const targetPath = `campustrader/${row.id}/${index + 1}-${Date.now()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from('listing-media').upload(targetPath, blob, {
          contentType: blob.type || 'image/jpeg',
          cacheControl: '3600',
          upsert: false,
        });
        if (uploadError) throw new Error('Could not publish the product photos. Check the admin media permissions and try again.');
        uploadedPaths.push(targetPath);
        mediaUrls.push(supabase.storage.from('listing-media').getPublicUrl(targetPath).data.publicUrl);
      }

      const { data: listingId, error: publishError } = await supabase.rpc('admin_publish_supplier_submission', {
        p_submission_id: row.id,
        p_title: draft.title.trim(),
        p_category: draft.category,
        p_description: draft.description.trim(),
        p_customer_price: customerPrice,
        p_condition: conditions.includes(draft.condition) ? draft.condition : 'used',
        p_location: draft.location.trim() || null,
        p_negotiable: draft.negotiable,
        p_media_urls: mediaUrls,
        p_specifications: null,
      });
      if (publishError || !listingId) throw new Error(publishError?.message || 'The product could not be published.');
      const { error: noteError } = await supabase.from('supplier_submission_admin_notes').upsert({
        submission_id: row.id,
        admin_note: draft.adminNote.trim() || null,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'submission_id' });
      await loadRows();
      if (noteError) setError('The product was published, but the private CT note could not be saved.');
    } catch (publishError) {
      if (uploadedPaths.length) await supabase.storage.from('listing-media').remove(uploadedPaths);
      setError(publishError instanceof Error ? publishError.message : 'The product could not be published.');
    } finally {
      setBusyId('');
    }
  }

  if (loading || adminLoading) return <div className="min-h-screen bg-slate-950 text-white"><Header /><main className="mx-auto max-w-5xl p-5 pt-24">Checking administrator access…</main><BottomNav /></div>;
  if (!isAdmin) return <div className="min-h-screen bg-slate-950 text-white"><Header /><main className="mx-auto max-w-5xl p-5 pt-24"><h1 className="text-xl font-bold">Access denied</h1><Link className="mt-4 inline-block text-blue-300 underline" href="/admin">Return to admin dashboard</Link></main><BottomNav /></div>;

  return (
    <div className="min-h-screen bg-slate-950 pb-24 text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-10 pt-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-300">Catalogue operations</p><h1 className="mt-1 text-2xl font-bold">Supplier submissions</h1><p className="mt-2 max-w-2xl text-sm text-slate-400">Review privately, edit the public product, set CT pricing, then publish directly to the marketplace. Rejections require a supplier-facing reason.</p></div>
          <div className="flex flex-wrap gap-3 text-sm font-semibold"><Link href="/admin/requests" className="text-blue-300 hover:underline">Customer requests</Link><Link href="/admin/enquiries" className="text-blue-300 hover:underline">Order enquiries</Link><Link href="/admin" className="text-blue-300 hover:underline">Dashboard</Link></div>
        </div>
        <div className="mb-4 flex items-center justify-between"><p className="text-sm text-slate-400">{rows.length} recent submissions</p><button type="button" onClick={() => { setLoadingRows(true); void loadRows(); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold hover:bg-slate-900"><RefreshCw className="size-3.5" /> Refresh</button></div>
        {error ? <p role="alert" className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{error}</p> : null}
        {loadingRows ? <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-sm text-slate-400">Loading supplier submissions…</div> : rows.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">No supplier submissions have been received.</div> : (
          <div className="space-y-4">
            {rows.map((row) => {
              const draft = drafts[row.id] || { title: row.title, category: row.category, description: row.description || '', condition: row.condition.toLowerCase(), location: row.item_location || '', customerPrice: row.customer_price == null ? '' : String(row.customer_price), negotiable: row.negotiable, adminNote: adminNotes[row.id] || '', rejectionReason: row.rejection_reason || '', status: 'submitted' as const };
              const waNumber = toWhatsAppNumber(row.contact_phone);
              const supplierMessage = row.published_listing_id
                ? `Hello ${row.contact_name}, your CampusTrader item "${draft.title}" is now published. The public listing price is ${money(Number(row.customer_price || draft.customerPrice || 0))}. Listing reference: ${row.published_listing_id}. Thank you for supplying CampusTrader.`
                : row.status === 'rejected'
                  ? `Hello ${row.contact_name}, your CampusTrader submission "${row.title}" was not approved. Reason: ${row.rejection_reason || draft.rejectionReason || 'Please contact our team for clarification.'}. You can contact our team if you need clarification.`
                  : row.status === 'reviewing'
                    ? `Hello ${row.contact_name}, CampusTrader has started reviewing your submission "${row.title}". We will update you when a decision is made.`
                    : `Hello ${row.contact_name}, we have received your CampusTrader submission "${row.title}" (CT-SUP-${row.id.slice(0,8).toUpperCase()}). Our team will review the details and photos before publishing.`;
              const supplierWhatsApp = row.whatsapp_opt_in && waNumber
                ? `https://wa.me/${waNumber}?text=${encodeURIComponent(supplierMessage)}`
                : '';
              return (
                <article key={row.id} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div><p className="text-xs font-bold text-blue-300">CT-SUP-{row.id.slice(0,8).toUpperCase()}</p><h2 className="mt-1 text-lg font-bold">{row.title}</h2><p className="mt-1 text-xs text-slate-400">{row.category} · {row.condition} · {new Date(row.created_at).toLocaleString('en-KE')}</p></div>
                    <span className="rounded-full border border-slate-700 px-3 py-1 text-xs font-semibold capitalize">{row.published_listing_id ? 'Published' : row.status}</span>
                  </div>
                  <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_280px]">
                    <div>
                      <p className="whitespace-pre-wrap text-sm leading-6 text-slate-300">{row.description || 'No additional description supplied.'}</p>
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-400"><span>Supplier: <strong className="text-slate-200">{row.contact_name}</strong></span><a className="text-blue-300 underline" href={`tel:${row.contact_phone}`}>{row.contact_phone}</a>{row.item_location ? <span>Location: {row.item_location}</span> : null}</div>
                      <p className="mt-3 text-sm">Supplier asking price: <strong>{money(Number(row.supplier_price))}</strong> {row.negotiable ? <span className="text-xs text-slate-400">(negotiable)</span> : null}</p>
                      {row.media_paths.length ? <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{row.media_paths.map((mediaPath,index) => {
                        const url = signedUrls[row.id]?.[index] || '';
                        const selected = mediaSelection[row.id]?.[index] !== false;
                        return <label key={mediaPath} className={`rounded-xl border p-2 ${selected ? 'border-blue-500/50 bg-blue-500/5' : 'border-slate-800 bg-slate-950 opacity-60'}`}>
                          {url ? <a href={url} target="_blank" rel="noreferrer" className="relative block aspect-square overflow-hidden rounded-lg bg-slate-950"><Image src={url} alt={`${row.title} supplier photo ${index+1}`} fill unoptimized sizes="160px" className="object-cover" /></a> : <div className="flex aspect-square items-center justify-center rounded-lg bg-slate-950 text-xs text-amber-300">Photo unavailable</div>}
                          <span className="mt-2 flex items-center gap-2 text-xs font-semibold text-slate-300"><input type="checkbox" checked={selected} onChange={event=>{const checked=event.currentTarget.checked;setMediaSelection(current=>({...current,[row.id]:row.media_paths.map((_,i)=>i===index?checked:(current[row.id]?.[i]!==false))}));}} className="size-4 accent-blue-600" /> Include photo {index+1}</span>
                        </label>;
                      })}</div> : <p className="mt-4 text-xs text-amber-300">No private photos were submitted.</p>}
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Supplier details</p><p className="mt-2 text-sm font-semibold">{row.contact_name}</p><p className="mt-1 text-sm text-slate-300">{row.contact_phone}</p><p className="mt-2 break-all text-[10px] text-slate-600">Account: {row.supplier_id}</p>
                      {supplierWhatsApp ? <a href={supplierWhatsApp} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white"><MessageCircle className="size-4" /> Open WhatsApp update</a> : <p className="mt-3 rounded-lg border border-slate-800 p-2 text-[11px] leading-4 text-slate-500">{row.whatsapp_opt_in ? 'WhatsApp number unavailable. Use the in-app supplier notification.' : 'Supplier has not opted in to WhatsApp updates. The in-app notification remains available.'}</p>}
                      {row.published_listing_id ? <Link href={`/listing/${row.published_listing_id}`} className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 text-xs font-semibold text-blue-300">Open published listing <ExternalLink className="size-3.5" /></Link> : null}
                    </div>
                  </div>
                  {!row.published_listing_id && row.status !== 'rejected' ? (
                    <div className="mt-5 border-t border-slate-800 pt-4">
                      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-blue-300">Edit public catalogue details</p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-xs font-semibold text-slate-400 sm:col-span-2">Public product title<input value={draft.title} onChange={e=>patchDraft(row.id,{title:e.target.value})} maxLength={100} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white" /></label>
                        <label className="text-xs font-semibold text-slate-400">Category<select value={draft.category} onChange={e=>patchDraft(row.id,{category:e.target.value})} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white">{categories.map(category=><option key={category}>{category}</option>)}</select></label>
                        <label className="text-xs font-semibold text-slate-400">Condition<select value={draft.condition} onChange={e=>patchDraft(row.id,{condition:e.target.value})} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white">{conditions.map(condition=><option key={condition} value={condition}>{condition.replace('_',' ')}</option>)}</select></label>
                        <label className="text-xs font-semibold text-slate-400">CampusTrader public price (KSh)<input type="number" min="1" step="1" value={draft.customerPrice} onChange={e=>patchDraft(row.id,{customerPrice:e.target.value})} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white" placeholder="Set CT price" /></label>
                        <label className="text-xs font-semibold text-slate-400">Public location<input value={draft.location} onChange={e=>patchDraft(row.id,{location:e.target.value})} maxLength={120} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white" placeholder="Optional" /></label>
                        <label className="flex items-center justify-between rounded-lg border border-slate-700 px-3 py-3 text-xs font-semibold text-slate-300 sm:col-span-2">Supplier price is negotiable<input type="checkbox" checked={draft.negotiable} onChange={e=>patchDraft(row.id,{negotiable:e.target.checked})} className="size-4 accent-blue-600" /></label>
                        <label className="text-xs font-semibold text-slate-400 sm:col-span-2">Public description<textarea value={draft.description} onChange={e=>patchDraft(row.id,{description:e.target.value})} rows={4} maxLength={2000} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white" placeholder="Edit the product details customers will see." /></label>
                        <label className="text-xs font-semibold text-slate-400 sm:col-span-2">Internal CT note<textarea value={draft.adminNote} onChange={e=>patchDraft(row.id,{adminNote:e.target.value})} rows={2} maxLength={2000} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white" placeholder="Supplier follow-up, condition checks or margin notes. Not shared with the supplier." /></label>
                      </div>
                      <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto_auto] sm:items-end">
                        <label className="text-xs font-semibold text-slate-400">Review status<select value={draft.status} onChange={e=>patchDraft(row.id,{status:e.target.value as Draft['status']})} className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"><option value="submitted">Submitted</option><option value="reviewing">Reviewing</option><option value="rejected">Reject</option></select></label>
                        {draft.status === 'rejected' ? <label className="text-xs font-semibold text-rose-300">Reason sent to supplier<textarea value={draft.rejectionReason} onChange={e=>patchDraft(row.id,{rejectionReason:e.target.value})} rows={2} maxLength={1000} className="mt-1.5 w-full rounded-lg border border-rose-500/30 bg-slate-950 px-3 py-2.5 text-sm text-white" placeholder="Explain why the item cannot be listed." /></label> : <p className="text-xs leading-5 text-slate-500">Publishing creates the public listing and sends an in-app status notification to the supplier.</p>}
                        <button type="button" disabled={busyId===row.id} onClick={()=>void saveReview(row)} className="rounded-lg border border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-200 disabled:opacity-50">{busyId===row.id?'Saving…':'Save review'}</button>
                        <button type="button" disabled={busyId===row.id || draft.status==='rejected'} onClick={()=>void publishSubmission(row)} className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{busyId===row.id?'Working…':'Publish product'}</button>
                      </div>
                    </div>
                  ) : null}
                  {row.status === 'rejected' ? <p className="mt-3 rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-xs text-rose-200">Rejection reason: {row.rejection_reason || 'No reason recorded.'}</p> : null}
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

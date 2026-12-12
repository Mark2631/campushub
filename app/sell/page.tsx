'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import useUser from '../../hooks/useUser';
import { supabase } from '../../lib/supabase';
import { normalizeKenyanPhone } from '../../lib/phoneValidation';

const categories = ['Electronics', 'Fashion', 'Home & Living', 'Books & Stationery', 'Food & Drinks', 'Accommodation & Rentals', 'Services', 'Beauty & Personal Care', 'Sports & Outdoors', 'Business Offers', 'Other'];
const conditions = ['New', 'Used', 'Refurbished', 'Service'];
const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export default function SellPage() {
  const { user, loading } = useUser();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [price, setPrice] = useState('');
  const [negotiable, setNegotiable] = useState(false);
  const [condition, setCondition] = useState('Used');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [images, setImages] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => previews.forEach((url) => URL.revokeObjectURL(url));
  }, [previews]);

  const handleImages = (files: FileList | null) => {
    if (!files) return;
    const selected = Array.from(files).filter((file) => allowedImageTypes.has(file.type) && file.size <= 8 * 1024 * 1024);
    if (selected.length !== files.length) setNotice('Use JPG, PNG or WebP images up to 8 MB each.');
    const nextImages = [...images, ...selected].slice(0, 6);
    setImages(nextImages);
    setPreviews(nextImages.map((file) => URL.createObjectURL(file)));
  };

  const sendToCampusTrader = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice('');

    if (!user) {
      setNotice('Sign in to submit an item. Your supplier submission will be saved privately for CampusTrader review.');
      return;
    }
    if (!images.length) { setNotice('Add at least one clear product photo.'); return; }
    if (!title.trim() || !price.trim() || !Number.isFinite(Number(price)) || Number(price) <= 0) {
      setNotice('Complete the item title and supplier asking price.'); return;
    }
    const normalizedPhone = normalizeKenyanPhone(contactPhone);
    if (!normalizedPhone) {
      setNotice('Enter a valid Kenyan mobile number, such as 0712345678 or +254712345678.');
      return;
    }

    setBusy(true);
    const submissionId = globalThis.crypto.randomUUID();
    const supplierName = contactName.trim() || String(user.user_metadata?.full_name || user.user_metadata?.name || user.email || 'CampusTrader supplier');
    const safeNames = images.map((file, index) => {
      const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 80);
      return `${user.id}/${submissionId}/${index + 1}-${safe || `photo-${index + 1}.jpg`}`;
    });

    try {
      const { error: insertError } = await supabase.from('supplier_submissions').insert({
        id: submissionId,
        supplier_id: user.id,
        contact_name: supplierName,
        contact_phone: normalizedPhone,
        title: title.trim(),
        category,
        supplier_price: Number(price),
        negotiable,
        condition,
        description: description.trim(),
        item_location: location.trim() || null,
        media_paths: safeNames,
        media_ready: false,
        whatsapp_opt_in: whatsappOptIn,
      });

      if (insertError) throw new Error('Could not save your supplier submission. Please try again.');

      const uploadedPaths: string[] = [];
      for (let index = 0; index < images.length; index += 1) {
        const file = images[index];
        const path = safeNames[index];
        const { error: uploadError } = await supabase.storage
          .from('supplier-submissions')
          .upload(path, file, { contentType: file.type, upsert: false });

        if (uploadError) {
          if (uploadedPaths.length) await supabase.storage.from('supplier-submissions').remove(uploadedPaths);
          await supabase.from('supplier_submissions').delete().eq('id', submissionId).eq('supplier_id', user.id);
          throw new Error('Your photos could not be uploaded. Check your connection and try again.');
        }
        uploadedPaths.push(path);
      }

      const { error: finalizeError } = await supabase.rpc('finalize_supplier_submission', {
        p_submission_id: submissionId,
      });
      if (finalizeError) {
        if (uploadedPaths.length) await supabase.storage.from('supplier-submissions').remove(uploadedPaths);
        await supabase.from('supplier_submissions').delete().eq('id', submissionId).eq('supplier_id', user.id);
        throw new Error('Your photos were uploaded, but the submission could not be finalized. Please retry. No incomplete submission was sent for review.');
      }

      setNotice(`Submission received. Reference CT-SUP-${submissionId.slice(0, 8).toUpperCase()}. CampusTrader will review the item and contact you before anything is published.`);
      setTitle('');
      setCategory('Electronics');
      setPrice('');
      setNegotiable(false);
      setCondition('Used');
      setDescription('');
      setLocation('');
      setContactName('');
      setContactPhone('');
      setWhatsappOptIn(false);
      setImages([]);
      setPreviews([]);
      if (inputRef.current) inputRef.current.value = '';
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not submit your item. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
    <Header />
    <main className="mx-auto max-w-2xl px-3 pb-10 pt-24 sm:px-5">
      <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-300">Supplier submissions</p><h1 className="mt-2 text-2xl font-bold sm:text-3xl">Send an item to CampusTrader</h1><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">Submit product details and photos securely. CT reviews the supplier price, agrees the customer price and coordinates the sale. Submitting an item does not publish it automatically.</p></div>
      <section className="mb-5 grid gap-3 rounded-[22px] border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2">
        <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-400/20 dark:bg-blue-400/[0.07]"><p className="text-xs font-bold text-blue-700 dark:text-blue-300">SUPPLY CAMPUS TRADER</p><h2 className="mt-1 font-bold">Submit a supplier item</h2><p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300">Share your product, photos and asking price for CT review.</p></div>
        <Link href="/request" className="flex flex-col justify-center rounded-2xl border border-slate-200 p-4 transition hover:border-blue-300 dark:border-slate-700"><p className="text-xs font-bold text-slate-500 dark:text-slate-400">REQUEST DESK</p><h2 className="mt-1 font-bold">Request anything</h2><p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Need a product, service, pickup or delivery? Tell us what you need.</p><span className="mt-2 text-xs font-semibold text-blue-600 dark:text-blue-300">Make a request →</span></Link>
      </section>
      {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Checking your account…</div> : !user ? (
        <section className="rounded-2xl border border-blue-100 bg-blue-50 p-5 text-sm leading-6 text-blue-950 dark:border-blue-400/15 dark:bg-blue-400/[0.07] dark:text-blue-100">
          <h2 className="font-bold">Sign in to submit an item</h2>
          <p className="mt-2 text-xs">Supplier details and photos are stored privately so the CampusTrader team can review and follow up.</p>
          <Link href="/signin?next=%2Fsell" className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-4 text-xs font-bold text-white">Sign in to continue</Link>
        </section>
      ) : (
      <form onSubmit={sendToCampusTrader} className="space-y-5 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm dark:border-white/[0.07] dark:bg-[#0f172a] dark:shadow-none sm:p-6">
        <section><div className="mb-3 flex items-center justify-between"><div><h2 className="font-semibold">Product photos</h2><p className="text-xs text-slate-500 dark:text-slate-400">Add up to 6 clear photos, including condition details.</p></div><span className="text-xs font-medium text-slate-500">{images.length}/6</span></div>
          <button type="button" onClick={() => inputRef.current?.click()} className="flex min-h-28 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm font-semibold text-slate-700 hover:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-slate-200"><span className="text-2xl">＋</span> Add product photos<span className="mt-1 text-xs font-normal text-slate-500">JPG, PNG or WebP · up to 8 MB each</span></button>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(event) => handleImages(event.target.files)} />
          {previews.length ? <div className="mt-3 grid grid-cols-3 gap-2">{previews.map((url, index) => <div key={url} className="relative aspect-square overflow-hidden rounded-lg bg-slate-100 dark:bg-[#0b111b]"><Image src={url} alt={`Product photo ${index + 1}`} width={200} height={200} unoptimized className="h-full w-full object-cover" /><button type="button" onClick={() => { const nextImages = images.filter((_, i) => i !== index); setImages(nextImages); setPreviews(nextImages.map((file) => URL.createObjectURL(file))); }} aria-label={`Remove photo ${index + 1}`} className="absolute right-1 top-1 rounded-full bg-black/75 px-2 py-1 text-xs text-white">Remove</button></div>)}</div> : null}
        </section>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium sm:col-span-2">Item title *<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} placeholder="e.g. HP EliteBook 840 G5" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 outline-none focus:border-blue-400 dark:border-slate-700 dark:bg-slate-950" /></label>
          <label className="block text-sm font-medium">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950">{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="block text-sm font-medium">Condition<select value={condition} onChange={(e) => setCondition(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950">{conditions.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="block text-sm font-medium">Your asking price (KSh) *<input value={price} onChange={(e) => setPrice(e.target.value)} required type="number" min="1" step="1" inputMode="numeric" placeholder="e.g. 12500" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /><span className="mt-1 block text-xs font-normal text-slate-500">This is the supplier price, not the final CT customer price.</span></label>
          <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-3 text-sm dark:border-slate-700">Is your price negotiable?<input type="checkbox" checked={negotiable} onChange={(e) => setNegotiable(e.target.checked)} className="h-5 w-5 accent-blue-600" /></label>
          <label className="block text-sm font-medium sm:col-span-2">Description <span className="font-normal text-slate-500">(optional)</span><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1500} placeholder="Add useful details if available. CT can help refine the public description during review." className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /></label>
          <label className="block text-sm font-medium">Current item location <span className="font-normal text-slate-500">(optional)</span><input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Meru town" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /></label>
          <label className="block text-sm font-medium">Your name<input value={contactName} onChange={(e) => setContactName(e.target.value)} maxLength={120} placeholder="Name for follow-up" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /></label>
          <label className="block text-sm font-medium sm:col-span-2">Your phone number *<input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} required type="tel" inputMode="tel" placeholder="0712 345 678" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /><span className="mt-1 block text-xs font-normal text-slate-500">Used only by CampusTrader to follow up on this submission.</span></label>
          <label className="flex items-start gap-3 rounded-xl border border-slate-200 px-3 py-3 text-xs leading-5 dark:border-slate-700 sm:col-span-2"><input type="checkbox" checked={whatsappOptIn} onChange={(e) => setWhatsappOptIn(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-blue-600" /><span><strong className="block text-sm">Send me CampusTrader updates on WhatsApp (optional)</strong><span className="text-slate-500 dark:text-slate-400">If selected, our team may message you about this submission, including review progress, publication or rejection. You can still submit without WhatsApp updates.</span></span></label>
        </div>
        {notice ? <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm leading-6 text-blue-900 dark:bg-blue-400/[0.07] dark:text-blue-100">{notice}</p> : null}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-blue-600 px-5 py-4 text-sm font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60">{busy ? 'Saving submission and photos…' : 'Submit for review'}</button>
        <p className="text-center text-xs leading-5 text-slate-500 dark:text-slate-400">Your submission and photos are private to you and CampusTrader administrators. Nothing is published until CT approves it.</p>
      </form>
      )}
    </main><BottomNav />
  </div>;
}

'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';

const categories = ['Electronics', 'Fashion', 'Home & Living', 'Books & Stationery', 'Food & Drinks', 'Accommodation & Rentals', 'Services', 'Beauty & Personal Care', 'Sports & Outdoors', 'Business Offers', 'Other'];
const conditions = ['New', 'Used', 'Refurbished', 'Service'];

export default function SellPage() {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [price, setPrice] = useState('');
  const [negotiable, setNegotiable] = useState(false);
  const [condition, setCondition] = useState('Used');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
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
    const selected = Array.from(files).filter((file) => file.type.startsWith('image/') && file.size <= 8 * 1024 * 1024);
    if (selected.length !== files.length) setNotice('Use image files up to 8 MB each.');
    const nextImages = [...images, ...selected].slice(0, 6);
    setImages(nextImages);
    setPreviews(nextImages.map((file) => URL.createObjectURL(file)));
  };

  const sendToCampusTrader = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNotice('');
    if (!images.length) { setNotice('Add at least one clear product photo.'); return; }
    if (!title.trim() || !description.trim() || !price.trim() || !Number.isFinite(Number(price)) || Number(price) <= 0) {
      setNotice('Complete the title, asking price and description.'); return;
    }
    const message = [
      'Hello CampusTrader. I would like to submit this item for consideration in the CT catalogue.',
      '',
      `Title: ${title.trim()}`,
      `Category: ${category}`,
      `Supplier asking price: KSh ${Number(price).toLocaleString('en-KE')}`,
      `Negotiable: ${negotiable ? 'Yes' : 'No'}`,
      `Condition: ${condition}`,
      `Description: ${description.trim()}`,
      location.trim() ? `Item location: ${location.trim()}` : '',
      contactName.trim() ? `Contact name: ${contactName.trim()}` : '',
      contactPhone.trim() ? `Contact phone: ${contactPhone.trim()}` : '',
      '',
      'Please review the item and confirm the approved CT selling price and collection arrangements.',
    ].filter(Boolean).join('\n');
    setBusy(true);
    try {
      if (navigator.share && navigator.canShare?.({ files: images })) {
        await navigator.share({ title: 'CampusTrader supplier listing', text: message, files: images });
        setNotice('Share sheet opened. Select WhatsApp Business to send the photos and listing details to CampusTrader.');
      } else {
        try { await navigator.clipboard.writeText(message); } catch { /* clipboard may be unavailable */ }
        window.location.assign(`https://wa.me/254745706087?text=${encodeURIComponent(message + '\n\nI will send the product photos in the next WhatsApp message.')}`);
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') setNotice('Sharing cancelled. Your form is still here.');
      else setNotice('Could not open sharing. Please try again.');
    } finally { setBusy(false); }
  };

  return <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
    <Header />
    <main className="mx-auto max-w-2xl px-3 pb-10 pt-24 sm:px-5">
      <div className="mb-6"><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-300">Supplier submissions</p><h1 className="mt-2 text-2xl font-bold sm:text-3xl">Send an item to CampusTrader</h1><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">Anyone can submit an item. CT reviews it, agrees on the supplier price, sets the customer price and handles the sale and delivery. Submitting an item does not publish it automatically.</p></div>
      <form onSubmit={sendToCampusTrader} className="space-y-5 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm dark:border-white/[0.07] dark:bg-[#0f172a] dark:shadow-none sm:p-6">
        <section><div className="mb-3 flex items-center justify-between"><div><h2 className="font-semibold">Product photos</h2><p className="text-xs text-slate-500 dark:text-slate-400">Add up to 6 clear photos, including condition details.</p></div><span className="text-xs font-medium text-slate-500">{images.length}/6</span></div>
          <button type="button" onClick={() => inputRef.current?.click()} className="flex min-h-28 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm font-semibold text-slate-700 hover:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-slate-200"><span className="text-2xl">＋</span> Add product photos<span className="mt-1 text-xs font-normal text-slate-500">JPG, PNG or WebP · up to 8 MB each</span></button>
          <input ref={inputRef} type="file" accept="image/*" multiple className="hidden" onChange={(event) => handleImages(event.target.files)} />
          {previews.length ? <div className="mt-3 grid grid-cols-3 gap-2">{previews.map((url, index) => <div key={url} className="relative aspect-square overflow-hidden rounded-lg bg-slate-100 dark:bg-[#0b111b]"><Image src={url} alt={`Product photo ${index + 1}`} width={200} height={200} unoptimized className="h-full w-full object-cover" /><button type="button" onClick={() => { const nextImages = images.filter((_, i) => i !== index); setImages(nextImages); setPreviews(nextImages.map((file) => URL.createObjectURL(file))); }} aria-label={`Remove photo ${index + 1}`} className="absolute right-1 top-1 rounded-full bg-black/75 px-2 py-1 text-xs text-white">Remove</button></div>)}</div> : null}
        </section>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium sm:col-span-2">Item title *<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} placeholder="e.g. HP EliteBook 840 G5" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 outline-none focus:border-blue-400 dark:border-slate-700 dark:bg-slate-950" /></label>
          <label className="block text-sm font-medium">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950">{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="block text-sm font-medium">Condition<select value={condition} onChange={(e) => setCondition(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950">{conditions.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="block text-sm font-medium">Your asking price (KSh) *<input value={price} onChange={(e) => setPrice(e.target.value)} required type="number" min="1" step="1" inputMode="numeric" placeholder="e.g. 12500" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /><span className="mt-1 block text-xs font-normal text-slate-500">This is the supplier price, not the final CT customer price.</span></label>
          <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-3 text-sm dark:border-slate-700">Is your price negotiable?<input type="checkbox" checked={negotiable} onChange={(e) => setNegotiable(e.target.checked)} className="h-5 w-5 accent-blue-600" /></label>
          <label className="block text-sm font-medium sm:col-span-2">Description *<textarea value={description} onChange={(e) => setDescription(e.target.value)} required rows={4} maxLength={1500} placeholder="Describe the item, brand/model, key features, defects, included accessories and anything CT should know." className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /></label>
          <label className="block text-sm font-medium">Current item location <span className="font-normal text-slate-500">(optional)</span><input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Meru town" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /></label>
          <label className="block text-sm font-medium">Your name <span className="font-normal text-slate-500">(optional)</span><input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Name for follow-up" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /></label>
          <label className="block text-sm font-medium sm:col-span-2">Your phone number <span className="font-normal text-slate-500">(optional)</span><input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} type="tel" inputMode="tel" placeholder="07xx xxx xxx" className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-950" /></label>
        </div>
        {notice ? <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm leading-6 text-blue-900 dark:bg-blue-400/[0.07] dark:text-blue-100">{notice}</p> : null}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-blue-600 px-5 py-4 text-sm font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60">{busy ? 'Opening WhatsApp…' : 'Send to CampusTrader'}</button>
        <p className="text-center text-xs leading-5 text-slate-500 dark:text-slate-400">Your submission goes to the CampusTrader team for review. It will not appear in the shop until CT approves and publishes it.</p>
      </form>
    </main><BottomNav />
  </div>;
}

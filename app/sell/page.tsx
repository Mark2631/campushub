'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import { campusTraderWhatsAppLink, CAMPUS_TRADER_PHONE_DISPLAY } from '../../lib/contact';
import { trackAnalyticsEvent } from '../../lib/analytics';

const categories = ['Electronics', 'Fashion', 'Home & Living', 'Books & Stationery', 'Food & Drinks', 'Accommodation & Rentals', 'Services', 'Beauty & Personal Care', 'Sports & Outdoors', 'Business Offers', 'Other'];

export default function SellPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState('Used');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');

  function sendToWhatsApp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2 || phone.trim().length < 9 || title.trim().length < 3 || description.trim().length < 12) {
      setError('Add your name, a working phone number, product name and a useful description.');
      return;
    }
    if (!Number.isFinite(Number(price)) || Number(price) <= 0) {
      setError('Enter the price you are asking for.');
      return;
    }

    const message = [
      'Hello CampusTrader. I want to submit a product for review.',
      '',
      'Supplier name: ' + name.trim(),
      'Supplier phone: ' + phone.trim(),
      'Product: ' + title.trim(),
      'Category: ' + category,
      'Condition: ' + condition,
      'Supplier asking price: KSh ' + Number(price).toLocaleString('en-KE'),
      'Location: ' + (location.trim() || 'Not provided'),
      'Description: ' + description.trim(),
      '',
      'I will attach authentic product photos or a short video in this WhatsApp chat.',
      'Please review the product and confirm the customer price before publishing.',
    ].join('\n');

    trackAnalyticsEvent('generate_lead', { lead_type: 'supplier_product_submission', product_category: category });
    window.location.assign(campusTraderWhatsAppLink(message));
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-2xl px-3 pb-10 pt-6 sm:px-5 sm:pt-8">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400"><ArrowLeft className="size-4" /> Back to shop</Link>
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#0f172a] sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">For suppliers and businesses</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">Send your product to CampusTrader</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Share the details below, then attach clear product photos or a video directly in WhatsApp. We review every item, agree the customer price with you and publish approved products. Nothing goes live automatically.</p>
          <form onSubmit={sendToWhatsApp} className="mt-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Your name *<input value={name} onChange={e=>setName(e.target.value)} required maxLength={100} autoComplete="name" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal text-slate-950 outline-none focus:border-blue-500 dark:border-white/[0.1] dark:bg-[#0b111b] dark:text-white" /></label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Your phone number *<input value={phone} onChange={e=>setPhone(e.target.value)} required type="tel" maxLength={20} placeholder="0712 345 678" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal text-slate-950 outline-none focus:border-blue-500 dark:border-white/[0.1] dark:bg-[#0b111b] dark:text-white" /></label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">Product name *<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={100} placeholder="e.g. HP EliteBook 840 G5" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal text-slate-950 outline-none focus:border-blue-500 dark:border-white/[0.1] dark:bg-[#0b111b] dark:text-white" /></label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Category<select value={category} onChange={e=>setCategory(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-950 dark:border-white/[0.1] dark:bg-[#0b111b] dark:text-white">{categories.map(item=><option key={item}>{item}</option>)}</select></label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Condition<select value={condition} onChange={e=>setCondition(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-950 dark:border-white/[0.1] dark:bg-[#0b111b] dark:text-white"><option>New</option><option>Used</option><option>Refurbished</option><option>Service</option></select></label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Your asking price (KSh) *<input value={price} onChange={e=>setPrice(e.target.value)} required type="number" min="1" step="1" inputMode="numeric" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal text-slate-950 dark:border-white/[0.1] dark:bg-[#0b111b] dark:text-white" /></label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Product location<input value={location} onChange={e=>setLocation(e.target.value)} placeholder="Meru, MUST, Nkubu..." className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal text-slate-950 dark:border-white/[0.1] dark:bg-[#0b111b] dark:text-white" /></label>
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">Description *<textarea value={description} onChange={e=>setDescription(e.target.value)} required minLength={12} maxLength={1800} rows={4} placeholder="Describe the product clearly: brand/model, key features, condition, defects and what is included." className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal text-slate-950 dark:border-white/[0.1] dark:bg-[#0b111b] dark:text-white" /></label>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-950 dark:border-blue-400/20 dark:bg-blue-400/[0.07] dark:text-blue-100">
              <strong>Next:</strong> WhatsApp opens with your product details. Attach real photos or a short video before sending. CampusTrader will review and contact you.
            </div>
            {error ? <p role="alert" className="text-xs text-red-600 dark:text-red-300">{error}</p> : null}
            <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700"><MessageCircle className="size-4" /> Send product on WhatsApp</button>
          </form>
          <p className="mt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">CampusTrader supplier contact: {CAMPUS_TRADER_PHONE_DISPLAY}</p>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

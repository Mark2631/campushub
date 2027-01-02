'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MessageCircle } from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import { normalizeKenyanPhone } from '../../lib/phoneValidation';
import { campusTraderWhatsAppLink, CAMPUS_TRADER_PHONE_DISPLAY } from '../../lib/contact';
import { trackAnalyticsEvent } from '../../lib/analytics';

export default function RequestPage() {
  const [kind, setKind] = useState('Product');
  const [need, setNeed] = useState('');
  const [details, setDetails] = useState('');
  const [location, setLocation] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [budget, setBudget] = useState('');
  const [error, setError] = useState('');

  function sendRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const normalizedPhone = normalizeKenyanPhone(phone);
    if (need.trim().length < 3) { setError('Tell us what you need.'); return; }
    if (location.trim().length < 3) { setError('Add your campus, estate or delivery landmark.'); return; }
    if (name.trim().length < 2) { setError('Enter your name.'); return; }
    if (!normalizedPhone) { setError('Enter a valid Kenyan mobile number.'); return; }
    if (budget && (!Number.isFinite(Number(budget)) || Number(budget) < 0)) { setError('Enter a valid budget or leave it blank.'); return; }
    const message = [
      'Hello CampusTrader. I have a request.',
      '',
      'Request type: ' + kind,
      'What I need: ' + need.trim(),
      details.trim() ? 'Details: ' + details.trim() : '',
      'Location: ' + location.trim(),
      budget ? 'Budget: KSh ' + Number(budget).toLocaleString('en-KE') : 'Budget: Please advise',
      'Name: ' + name.trim(),
      'Phone: ' + normalizedPhone,
      '',
      'Please confirm availability, the total price and delivery arrangements before I commit.',
    ].filter(Boolean).join('\n');
    trackAnalyticsEvent('generate_lead', { lead_type: 'customer_request', request_type: kind });
    window.location.assign(campusTraderWhatsAppLink(message));
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-2xl px-3 pb-10 pt-6 sm:px-5 sm:pt-8">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400"><ArrowLeft className="size-4" /> Back to catalogue</Link>
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#0f172a] sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">Customer requests</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">Tell us what you need.</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">One short request. We check availability, confirm the price and coordinate delivery with you on WhatsApp.</p>
          <form onSubmit={sendRequest} className="mt-5 space-y-4">
            <label className="block text-xs font-semibold">What are you looking for? *<select value={kind} onChange={e=>setKind(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-white/10 dark:bg-[#0b111b]"><option>Product</option><option>Service</option><option>Business or shop</option><option>Pickup or delivery</option><option>Something else</option></select></label>
            <label className="block text-xs font-semibold">Describe what you need *<input value={need} onChange={e=>setNeed(e.target.value)} required maxLength={160} placeholder="e.g. refurbished HP laptop, haircut, room to rent" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
            <label className="block text-xs font-semibold">Useful details<textarea value={details} onChange={e=>setDetails(e.target.value)} rows={3} maxLength={800} placeholder="Brand, model, size, quantity, preferred timing..." className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-semibold">Your location *<input value={location} onChange={e=>setLocation(e.target.value)} required maxLength={180} placeholder="MUST, hostel, estate or landmark" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="block text-xs font-semibold">Budget (KSh)<input value={budget} onChange={e=>setBudget(e.target.value)} type="number" min="0" step="1" placeholder="Optional" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="block text-xs font-semibold">Your name *<input value={name} onChange={e=>setName(e.target.value)} required maxLength={100} autoComplete="name" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="block text-xs font-semibold">Phone number *<input value={phone} onChange={e=>setPhone(e.target.value)} required type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" maxLength={20} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
            </div>
            {error ? <p role="alert" className="text-xs text-red-600 dark:text-red-300">{error}</p> : null}
            <button type="submit" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700"><MessageCircle className="size-4" /> Send request on WhatsApp</button>
          </form>
          <p className="mt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">CampusTrader contact: {CAMPUS_TRADER_PHONE_DISPLAY}</p>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

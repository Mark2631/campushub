'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  MapPin,
  MessageCircle,
  Package,
  Sparkles,
  Truck,
  Wrench,
} from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import { normalizeKenyanPhone } from '../../lib/phoneValidation';

type RequestKind = 'product' | 'service' | 'delivery' | 'other';

const requestKinds: Array<{ value: RequestKind; label: string; Icon: typeof Package }> = [
  { value: 'product', label: 'Product', Icon: Package },
  { value: 'service', label: 'Service', Icon: Wrench },
  { value: 'delivery', label: 'Pickup or delivery', Icon: Truck },
  { value: 'other', label: 'Something else', Icon: Sparkles },
];

export default function RequestPage() {
  const [kind, setKind] = useState<RequestKind>('product');
  const [need, setNeed] = useState('');
  const [details, setDetails] = useState('');
  const [location, setLocation] = useState('');
  const [budget, setBudget] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');

  function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    const cleanNeed = need.trim();
    const cleanName = name.trim();
    const cleanLocation = location.trim();
    const normalizedPhone = normalizeKenyanPhone(phone);

    if (cleanNeed.length < 3) {
      setError('Describe what you need so the team can understand the request.');
      return;
    }
    if (!cleanName) {
      setError('Enter your name.');
      return;
    }
    if (!normalizedPhone) {
      setError('Enter a valid Kenyan mobile number, for example 0712345678.');
      return;
    }
    if (!cleanLocation) {
      setError('Enter your campus, building or delivery location.');
      return;
    }
    if (budget && (!Number.isFinite(Number(budget)) || Number(budget) < 0)) {
      setError('Enter a valid budget or leave it blank.');
      return;
    }

    const kindLabel = requestKinds.find((item) => item.value === kind)?.label || 'Other';
    const message = [
      'Hello CampusTrader. I have a request.',
      '',
      `Request type: ${kindLabel}`,
      `What I need: ${cleanNeed}`,
      details.trim() ? `Details: ${details.trim()}` : '',
      `Location: ${cleanLocation}`,
      budget ? `Budget: KSh ${Number(budget).toLocaleString('en-KE')}` : 'Budget: Please advise',
      neededBy ? `Needed by: ${neededBy}` : '',
      `Name: ${cleanName}`,
      `Phone: ${normalizedPhone}`,
      '',
      'Please confirm availability, the total price and delivery or collection arrangements before I commit.',
    ].filter(Boolean).join('\n');

    window.location.assign(`https://wa.me/254745706087?text=${encodeURIComponent(message)}`);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#090d16] dark:text-white">
      <Header />
      <main className="mx-auto max-w-3xl px-3 pb-10 pt-6 sm:px-5 sm:pt-8">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 transition hover:text-indigo-600 dark:text-slate-400 dark:hover:text-violet-300">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to shop
        </Link>

        <section className="mt-5 overflow-hidden rounded-[26px] border border-white/[0.08] bg-gradient-to-br from-[#151e30] via-[#17162d] to-[#211631] p-5 text-white shadow-[0_18px_48px_rgba(20,23,50,0.22)] sm:p-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.17em] text-violet-200">
            <MessageCircle className="size-3.5" aria-hidden="true" /> CampusTrader request desk
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Need something?</h1>
          <p className="mt-2 max-w-xl text-xs leading-6 text-slate-300 sm:text-sm">
            Tell us what you are looking for. CampusTrader will check suppliers or service availability, then confirm the price and collection or delivery details with you.
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2 text-[10px] font-medium text-slate-200">
            <span className="flex items-center gap-1.5"><CheckCircle2 className="size-3.5 text-violet-300" aria-hidden="true" /> Availability check</span>
            <span className="flex items-center gap-1.5"><MapPin className="size-3.5 text-violet-300" aria-hidden="true" /> Campus delivery</span>
            <span className="flex items-center gap-1.5"><Clock3 className="size-3.5 text-violet-300" aria-hidden="true" /> Human follow-up</span>
          </div>
        </section>

        <form onSubmit={submitRequest} className="mt-5 space-y-5 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm dark:border-white/[0.07] dark:bg-[#121824] dark:shadow-none sm:p-6">
          <section>
            <h2 className="text-sm font-bold">What kind of help do you need?</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {requestKinds.map(({ value, label, Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={kind === value}
                  onClick={() => setKind(value)}
                  className={`flex min-h-[76px] flex-col items-start justify-between rounded-2xl border p-3 text-left transition ${
                    kind === value
                      ? 'border-transparent bg-gradient-to-br from-[#3978ff] to-[#984dff] text-white shadow-[0_6px_20px_rgba(106,83,255,0.2)]'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-slate-300 dark:hover:border-violet-500/40'
                  }`}
                >
                  <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                  <span className="text-[10px] font-semibold leading-4">{label}</span>
                </button>
              ))}
            </div>
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">
              What do you need? *
              <input value={need} onChange={(event) => setNeed(event.target.value)} required maxLength={120} placeholder="e.g. iPhone 13 screen repair, a study desk, lunch delivery" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none transition focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" />
            </label>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">
              More details
              <textarea value={details} onChange={(event) => setDetails(event.target.value)} rows={3} maxLength={1000} placeholder="Size, brand, preferred service, timing or other details..." className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-normal text-slate-950 outline-none transition focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" />
            </label>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Where are you? *
              <input value={location} onChange={(event) => setLocation(event.target.value)} required maxLength={180} placeholder="Campus, building or landmark" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" />
            </label>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Budget (KSh)
              <input value={budget} onChange={(event) => setBudget(event.target.value)} type="number" min="0" step="1" inputMode="numeric" placeholder="Optional" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" />
            </label>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              When do you need it?
              <input value={neededBy} onChange={(event) => setNeededBy(event.target.value)} placeholder="e.g. Today, tomorrow, this week" maxLength={80} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" />
            </label>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Your name *
              <input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} placeholder="Your name" autoComplete="name" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" />
            </label>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">
              Mobile number *
              <input value={phone} onChange={(event) => setPhone(event.target.value)} required type="tel" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="0712345678" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-indigo-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" />
            </label>
          </div>

          {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/[0.07] dark:text-rose-200">{error}</p> : null}
          <button type="submit" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3978ff] to-[#984dff] px-5 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(106,83,255,0.22)] transition hover:brightness-110">
            Continue in WhatsApp <ArrowRight className="size-4" aria-hidden="true" />
          </button>
          <p className="text-center text-[10px] leading-5 text-slate-500 dark:text-slate-500">
            WhatsApp will open with your request prepared. Review it and tap Send to submit. CampusTrader will confirm availability, total cost and fulfillment before you commit. No payment or delivery is booked by submitting this form.
          </p>
        </form>

        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-500">
          Want to supply products instead? <Link href="/sell" className="font-semibold text-indigo-600 hover:underline dark:text-violet-300">Submit an item to CampusTrader</Link>.
        </p>
      </main>
      <BottomNav />
    </div>
  );
}

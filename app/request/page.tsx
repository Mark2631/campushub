'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, MapPin, MessageCircle, Package, Sparkles, Truck, Wrench } from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import { CAMPUS_TRADER_WHATSAPP_URL } from '../../lib/contact';
import { normalizeKenyanPhone } from '../../lib/phoneValidation';
import { supabase } from '../../lib/supabase';
import { getInstitutionIdForCode, getInstitutionIdForUser } from '../../lib/institutions';
import useUser from '../../hooks/useUser';

type RequestKind = 'product' | 'service' | 'delivery' | 'other';
const requestKinds: Array<{ value: RequestKind; label: string; Icon: typeof Package }> = [
  { value: 'product', label: 'Product', Icon: Package },
  { value: 'service', label: 'Service', Icon: Wrench },
  { value: 'delivery', label: 'Pickup or delivery', Icon: Truck },
  { value: 'other', label: 'Something else', Icon: Sparkles },
];
const steps = [{ title: 'Tell us what you need' }, { title: 'Where should we help?' }, { title: 'Review and send' }];

function localDateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatNeededBy(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-KE', { dateStyle: 'medium' });
}

export default function RequestPage() {
  const { institution } = useUser();
  const [step, setStep] = useState(0);
  const [kind, setKind] = useState<RequestKind>('product');
  const [need, setNeed] = useState('');
  const [details, setDetails] = useState('');
  const [location, setLocation] = useState('');
  const [budget, setBudget] = useState('');
  const [neededBy, setNeededBy] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const normalizedPhone = normalizeKenyanPhone(phone);
  const minNeededBy = localDateInputValue(new Date());
  const kindLabel = requestKinds.find((item) => item.value === kind)?.label || 'Other';

  function validateStep() {
    setError('');
    if (step === 0 && need.trim().length < 3) {
      setError('Describe what you need in a little more detail.');
      return false;
    }
    if (step === 1) {
      if (!location.trim()) { setError('Add your campus, building or delivery location.'); return false; }
      if (!name.trim()) { setError('Enter the name we should use when following up.'); return false; }
      if (!normalizedPhone) { setError('Enter a valid Kenyan mobile number, for example 0712345678.'); return false; }
      if (budget && (!Number.isFinite(Number(budget)) || Number(budget) < 0)) { setError('Enter a valid budget or leave it blank.'); return false; }
    }
    return true;
  }

  function continueStep() {
    if (!validateStep()) return;
    setStep((current) => Math.min(current + 1, 2));
  }

  async function submitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step !== 2) { continueStep(); return; }
    setError('');
    setSubmitting(true);
    const { data: authData, error: authError } = await supabase.auth.getSession();
    if (authError) {
      setSubmitting(false);
      setError('We could not verify the current session. Please retry.');
      return;
    }
    const institutionId = authData.session?.user
      ? await getInstitutionIdForUser(authData.session.user.id)
      : await getInstitutionIdForCode(institution || 'MUST');
    if (!institutionId) {
      setSubmitting(false);
      setError('We could not identify the active campus for this request. Please try again or contact CampusTrader directly.');
      return;
    }
    const { data: requestId, error: saveError } = await supabase.rpc('create_concierge_request', {
      p_kind: kind,
      p_need: need.trim(),
      p_details: details.trim(),
      p_location: location.trim(),
      p_min_price: null,
      p_max_price: budget ? Number(budget) : null,
      p_needed_by: neededBy || null,
      p_contact_name: name.trim(),
      p_contact_phone: normalizedPhone,
      p_institution_id: institutionId,
    });
    if (saveError || !requestId) {
      setSubmitting(false);
      setError(saveError?.message?.includes('REQUEST_RATE_LIMITED')
        ? 'This phone number has reached the request limit for today. Please contact CampusTrader directly if this is urgent.'
        : 'We could not save your request. Please check your connection and try again before opening WhatsApp.');
      return;
    }
    const reference = 'CT-REQ-' + String(requestId).slice(0, 8).toUpperCase();
    const message = [
      `Hi CampusTrader, please help me find: ${need.trim()}.`,
      `Type: ${kindLabel}`,
      `Location: ${location.trim()}`,
      details.trim() ? `Details: ${details.trim()}` : '',
      budget ? `Budget: up to KSh ${Number(budget).toLocaleString('en-KE')}` : '',
      neededBy ? `Needed by: ${formatNeededBy(neededBy)}` : '',
      `Name: ${name.trim()} · Phone: ${normalizedPhone}`,
      `Request reference: ${reference}`,
    ].filter(Boolean).join('\n');
    setSubmitting(false);
    window.location.assign(CAMPUS_TRADER_WHATSAPP_URL + '?text=' + encodeURIComponent(message));
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-3xl px-3 pb-10 pt-20 sm:px-5 sm:pt-24">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 transition hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300"><ArrowLeft className="size-4" aria-hidden="true" /> Back to shop</Link>
        <section className="mt-5 overflow-hidden rounded-[26px] border border-white/[0.08] bg-[#020617] p-5 text-white shadow-[0_18px_48px_rgba(20,23,50,0.22)] sm:p-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.17em] text-blue-200"><MessageCircle className="size-3.5" aria-hidden="true" /> CampusTrader request desk</span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Need something?</h1>
          <p className="mt-2 max-w-xl text-xs leading-6 text-slate-300 sm:text-sm">Tell us what you are looking for. We will check suppliers or service availability, confirm the price, then coordinate collection or delivery with you.</p>
          <div className="mt-5 grid grid-cols-3 gap-2 text-[10px] font-semibold text-slate-200">
            {steps.map((item, index) => <div key={item.title} className="flex items-center gap-2"><span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] ${index <= step ? 'bg-blue-500 text-white' : 'bg-white/10 text-slate-400'}`}>{index + 1}</span><span className="leading-4">{item.title}</span></div>)}
          </div>
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>
        </section>

        <form onSubmit={submitRequest} className="mt-5 space-y-5 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm dark:border-white/[0.07] dark:bg-[#0f172a] dark:shadow-none sm:p-6">
          {step === 0 ? (
            <section>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">Step 1 of 3</p>
              <h2 className="mt-1 text-lg font-bold">Tell us what you need</h2>
              <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">Start with the item, service or help you are looking for. Add details that will help us identify the right supplier.</p>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {requestKinds.map(({ value, label, Icon }) => <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)} className={`flex min-h-[76px] flex-col items-start justify-between rounded-2xl border p-3 text-left transition ${kind === value ? 'border-transparent bg-blue-600 text-white shadow-sm' : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-blue-300 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-slate-300 dark:hover:border-blue-500/40'}`}><Icon className="size-5" strokeWidth={1.8} aria-hidden="true" /><span className="text-[10px] font-semibold leading-4">{label}</span></button>)}
              </div>
              <label className="mt-4 block text-xs font-semibold text-slate-600 dark:text-slate-300">What do you need? *<input value={need} onChange={(event) => setNeed(event.target.value)} required maxLength={120} placeholder="e.g. iPhone 13 screen repair, a study desk, lunch delivery" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none transition focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
              <label className="mt-4 block text-xs font-semibold text-slate-600 dark:text-slate-300">Helpful details<textarea value={details} onChange={(event) => setDetails(event.target.value)} rows={3} maxLength={1000} placeholder="Brand, size, preferred service, timing or anything else we should know..." className="mt-2 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-normal text-slate-950 outline-none transition focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Budget (KSh)<input value={budget} onChange={(event) => setBudget(event.target.value)} type="number" min="0" step="1" inputMode="numeric" placeholder="Optional — we can advise" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">When do you need it? (optional)<input type="date" value={neededBy} min={minNeededBy} onChange={(event) => setNeededBy(event.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
              </div>
              <div className="mt-4 rounded-2xl bg-blue-50 p-3 text-xs leading-5 text-blue-900 dark:bg-blue-400/[0.08] dark:text-blue-100">Be specific where possible: a model, size, quantity or preferred time helps us find a match. Leave the budget blank if you are not sure.</div>
            </section>
          ) : null}

          {step === 1 ? (
            <section>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">Step 2 of 3</p>
              <h2 className="mt-1 text-lg font-bold">Where should we help?</h2>
              <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">We use this to check whether a supplier or rider can serve your location and to know how to follow up. Your contact details are not displayed publicly.</p>
              <div className="mt-4 space-y-4">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Campus, building or landmark *<input value={location} onChange={(event) => setLocation(event.target.value)} required maxLength={120} placeholder="e.g. MUST Main Campus, hostels, library" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Your name *<input value={name} onChange={(event) => setName(event.target.value)} required maxLength={100} placeholder="Name for the follow-up" autoComplete="name" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Mobile number *<input value={phone} onChange={(event) => setPhone(event.target.value)} required type="tel" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="0712345678" className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3.5 text-sm font-normal text-slate-950 outline-none focus:border-blue-400 dark:border-white/[0.08] dark:bg-[#0b111b] dark:text-white" /></label>
              </div>
              <div className="mt-4 flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-xs leading-5 text-slate-600 dark:bg-white/[0.04] dark:text-slate-300"><MapPin className="mt-0.5 size-4 shrink-0 text-blue-600" />A clear landmark helps us estimate delivery options. If delivery is unavailable, we will discuss collection with you.</div>
            </section>
          ) : null}

          {step === 2 ? (
            <section>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">Step 3 of 3</p>
              <h2 className="mt-1 text-lg font-bold">Review before you send</h2>
              <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">Check the details below. WhatsApp will open with a prepared message; review it and tap Send to submit.</p>
              <dl className="mt-4 divide-y divide-slate-100 rounded-2xl border border-slate-200 px-4 dark:divide-slate-800 dark:border-slate-700">
                {[
                  ['Request', kindLabel], ['What you need', need.trim()], ['Details', details.trim() || 'Not provided'],
                  ['Budget', budget ? `KSh ${Number(budget).toLocaleString('en-KE')}` : 'Please advise'], ['Needed by', neededBy ? formatNeededBy(neededBy) : 'Flexible'],
                  ['Location', location.trim()], ['Name', name.trim()], ['Mobile', normalizedPhone || phone],
                ].map(([label, value]) => <div key={label} className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between sm:gap-4"><dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt><dd className="break-words text-sm font-semibold sm:max-w-[65%] sm:text-right">{value}</dd></div>)}
              </dl>
              <div className="mt-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-400/20 dark:bg-blue-400/[0.07]">
                <h3 className="text-sm font-bold text-blue-950 dark:text-blue-100">What happens next?</h3>
                <ol className="mt-2 space-y-2 text-xs leading-5 text-blue-900 dark:text-blue-100"><li><strong>1. Availability:</strong> We check our suppliers or service contacts.</li><li><strong>2. Price:</strong> We confirm the total price and any delivery fee with you.</li><li><strong>3. Fulfilment:</strong> We coordinate collection or an available rider after you agree.</li></ol>
                <p className="mt-3 text-[11px] leading-5 text-blue-900/80 dark:text-blue-100/80">Sending a request does not reserve stock, book a rider or take payment. You decide after we confirm the details.</p>
              </div>
            </section>
          ) : null}

          {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-400/20 dark:bg-rose-400/[0.07] dark:text-rose-200">{error}</p> : null}
          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" disabled={step === 0} onClick={() => { setError(''); setStep((current) => Math.max(current - 1, 0)); }} className="min-h-11 rounded-xl border border-slate-200 px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:invisible dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Back</button>
            {step < 2 ? <button type="button" onClick={continueStep} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110">Continue <ArrowRight className="size-4" aria-hidden="true" /></button> : <button type="submit" disabled={submitting} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60">{submitting ? "Saving request…" : "Save request & continue in WhatsApp"} <ArrowRight className="size-4" aria-hidden="true" /></button>}
          </div>
          <p className="text-center text-[10px] leading-5 text-slate-500 dark:text-slate-500">CampusTrader confirms availability, total cost and fulfilment before you commit. No payment or delivery is booked by submitting this form.</p>
        </form>
        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-500">Want to supply products instead? <Link href="/sell" className="font-semibold text-blue-600 hover:underline dark:text-blue-300">Submit an item to CampusTrader</Link>.</p>
      </main>
      <BottomNav />
    </div>
  );
}

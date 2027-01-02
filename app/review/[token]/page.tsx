'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Star } from 'lucide-react';
import Header from '../../../components/Header';
import ShareCampusTrader from '../../../components/ShareCampusTrader';
import { supabase } from '../../../lib/supabase';

type ReviewRequest = { title: string; reviewed: boolean };

export default function VerifiedReviewPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params.token === 'string' ? params.token : '';
  const [request, setRequest] = useState<ReviewRequest | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data, error: loadError } = await supabase.rpc('get_verified_review_request', { p_review_token: token });
      if (!active) return;
      if (loadError || !data || typeof data.title !== 'string') setError('This review link is invalid, expired or the order has not been completed.');
      else setRequest(data as ReviewRequest);
      setLoading(false);
    }
    if (token) void load();
    else void Promise.resolve().then(() => { if (active) { setError('Review link is invalid.'); setLoading(false); } });
    return () => { active = false; };
  }, [token]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (comment.trim().length < 8) { setError('Write at least a short sentence about your experience.'); return; }
    setBusy(true);
    const { error: submitError } = await supabase.rpc('submit_verified_product_review', {
      p_review_token: token,
      p_rating: rating,
      p_comment: comment.trim(),
    });
    if (submitError) setError(submitError.message.includes('REVIEW_ALREADY_SUBMITTED') ? 'A review has already been submitted for this item.' : 'Your review could not be submitted. Check your connection and retry.');
    else setSubmitted(true);
    setBusy(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-xl px-3 py-8 sm:px-5">
        <Link href="/" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500"><ArrowLeft className="size-4" /> CampusTrader</Link>
        <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.08] dark:bg-[#0f172a] sm:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">Verified purchase review</p>
          <h1 className="mt-2 text-2xl font-bold">How was your order?</h1>
          {loading ? <p className="mt-4 text-sm text-slate-500">Checking your review link…</p> : null}
          {!loading && error && !request ? <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-400/[0.08] dark:text-red-200">{error}</p> : null}
          {request ? (
            <>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{request.title}</p>
              {request.reviewed || submitted ? (
                <>
                  <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:border-blue-400/20 dark:bg-blue-400/[0.08] dark:text-blue-100"><CheckCircle2 className="mb-2 size-5" />Thank you. Your verified review has been recorded.</div>
                  <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">Know someone looking for campus products or services? Share CampusTrader with them.</p>
                  <ShareCampusTrader className="mt-2 w-full" />
                </>
              ) : (
                <form onSubmit={submit} className="mt-5 space-y-4">
                  <fieldset><legend className="text-xs font-semibold">Your rating</legend><div className="mt-2 flex gap-2">{[1,2,3,4,5].map(value=><button key={value} type="button" onClick={()=>setRating(value)} aria-label={`${value} star rating`} aria-pressed={rating===value} className={`flex size-11 items-center justify-center rounded-xl border ${rating>=value?'border-amber-300 bg-amber-50 text-amber-500 dark:border-amber-300/20 dark:bg-amber-300/10':'border-slate-200 text-slate-300 dark:border-white/10'}`}><Star className="size-5" fill={rating>=value?'currentColor':'none'} /></button>)}</div></fieldset>
                  <label className="block text-xs font-semibold">Your experience<textarea value={comment} onChange={e=>setComment(e.target.value)} required minLength={8} maxLength={800} rows={5} placeholder="Was the product as described? Was delivery handled well?" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
                  {error ? <p role="alert" className="text-xs text-red-600 dark:text-red-300">{error}</p> : null}
                  <button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl bg-blue-600 px-4 text-sm font-bold text-white disabled:opacity-50">{busy?'Submitting…':'Submit verified review'}</button>
                  <p className="text-[10px] leading-4 text-slate-500">This link is tied to a completed CampusTrader order. Each purchased item can be reviewed once.</p>
                </form>
              )}
            </>
          ) : null}
        </section>
      </main>
    </div>
  );
}

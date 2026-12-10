'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, BadgeCheck, Clock3, Package, Settings2, ShoppingBag, UserRound } from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import useUser from '../../hooks/useUser';
import { getListingsByUser } from '../../lib/listings';
import { getProfileById } from '../../lib/profiles';
import { supabase } from '../../lib/supabase';

type Activity = {
  id: string;
  status: 'new' | 'contacted' | 'converted' | 'closed';
  created_at: string;
  item_count: number;
  displayed_subtotal: number;
};

const money = (value: number) => 'KSh ' + Number(value || 0).toLocaleString('en-KE');

function activityStatus(status: Activity['status']) {
  if (status === 'new') return 'Awaiting review';
  if (status === 'contacted') return 'CampusTrader followed up';
  if (status === 'converted') return 'Manually confirmed';
  return 'Closed';
}

export default function ProfilePage() {
  const { user, loading } = useUser();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [verification, setVerification] = useState('unverified');
  const [activeListings, setActiveListings] = useState(0);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [enquiryCount, setEnquiryCount] = useState(0);
  const [busy, setBusy] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!user) { setBusy(false); return; }
    setBusy(true);
    const [{ profile }, { listings }, { data, error }] = await Promise.all([
      getProfileById(user.id),
      getListingsByUser(user.id),
      supabase.from('whatsapp_order_enquiries')
        .select('id,status,created_at,item_count,displayed_subtotal')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(5),
    ]);
    setName(profile?.full_name || String(user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'CampusTrader member'));
    setAvatar(profile?.avatar_url || null);
    setVerification(profile?.verification_status || 'unverified');
    setActiveListings(listings.filter((item) => item.status === 'active').length);
    if (!error) {
      setActivities((data || []) as Activity[]);
      setEnquiryCount((data || []).length);
    }
    setBusy(false);
  }, [user]);

  useEffect(() => { void Promise.resolve().then(() => loadDashboard()); }, [loadDashboard]);

  if (loading || busy) {
    return <div className="min-h-screen bg-slate-50 dark:bg-[#020617]"><Header /><main className="mx-auto max-w-4xl space-y-4 px-4 py-10"><div className="h-36 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-900" /><div className="h-52 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-900" /></main><BottomNav /></div>;
  }

  if (!user) {
    return <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white"><Header /><main className="mx-auto max-w-xl px-4 py-16"><section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"><UserRound className="size-8 text-blue-600" /><h1 className="mt-4 text-2xl font-bold">Your account</h1><p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">Sign in to see your enquiries, account status and saved activity.</p><Link href="/signin?next=%2Fprofile" className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white">Sign in</Link></section></main><BottomNav /></div>;
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-4xl space-y-5 px-3 py-6 sm:px-5 sm:py-8">
        <header className="flex items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-300">Account overview</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">Profile</h1></div>
          <Link href="/settings" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"><Settings2 className="size-4" /> Settings</Link>
        </header>

        <section className="rounded-[26px] border border-slate-200 bg-white p-5 shadow-sm dark:border-white/[0.07] dark:bg-[#0f172a] sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-xl font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-200">{avatar ? <Image src={avatar} alt="" width={64} height={64} className="h-full w-full object-cover" /> : name.slice(0,1).toUpperCase()}</div>
            <div className="min-w-0 flex-1"><h2 className="truncate text-lg font-bold">{name}</h2><p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{user.email}</p><span className="mt-2 inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-semibold capitalize text-slate-600 dark:border-slate-700 dark:text-slate-300">{verification === 'verified' ? <BadgeCheck className="size-3 text-blue-500" /> : <Clock3 className="size-3" />}{verification.replace(/_/g, ' ')}</span></div>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <article className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><Package className="size-5 text-blue-600" /><p className="mt-3 text-2xl font-bold tabular-nums">{activeListings}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Active listings</p></article>
          <article className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><ShoppingBag className="size-5 text-blue-600" /><p className="mt-3 text-2xl font-bold tabular-nums">{enquiryCount}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Recent enquiries</p></article>
          <article className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:col-span-1"><BadgeCheck className="size-5 text-blue-600" /><p className="mt-3 text-sm font-bold capitalize">{verification.replace(/_/g, ' ')}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Account status</p></article>
        </section>

        <section className="rounded-[24px] border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold">My activity</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Recent cart enquiries and their current status.</p></div><Link href="/orders" className="shrink-0 text-xs font-semibold text-blue-600 dark:text-blue-300">All enquiries</Link></div>
          {activities.length ? <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">{activities.map((item) => <article key={item.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="text-sm font-semibold">CT-{item.id.slice(0,8).toUpperCase()} · {item.item_count} item(s)</p><p className="mt-1 text-xs text-slate-500">{new Date(item.created_at).toLocaleDateString('en-KE')}</p></div><div className="shrink-0 text-right"><p className="text-xs font-semibold">{activityStatus(item.status)}</p><p className="mt-1 text-xs text-slate-500">{money(item.displayed_subtotal)}</p></div></article>)}</div> : <div className="mt-4 rounded-2xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700"><p className="text-sm font-semibold">Nothing to update yet</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">When you send a cart enquiry, its progress will appear here.</p><Link href="/" className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-blue-600 dark:text-blue-300">Browse products <ArrowRight className="size-3.5" /></Link></div>}
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <Link href="/sell" className="flex items-center justify-between rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm font-semibold text-blue-900 dark:border-blue-400/20 dark:bg-blue-400/[0.07] dark:text-blue-100"><span>Submit an item</span><ArrowRight className="size-4" /></Link>
          <Link href="/request" className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold dark:border-slate-800 dark:bg-slate-900"><span>Request a product or service</span><ArrowRight className="size-4" /></Link>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

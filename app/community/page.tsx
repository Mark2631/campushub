'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Megaphone, ShieldCheck } from 'lucide-react';
import BottomNav from '../../components/BottomNav';
import Header from '../../components/Header';
import Logo from '../../components/Logo';
import useUser from '../../hooks/useUser';
import { Community, getCommunities } from '../../lib/community';
import { institutionLabel } from '../../lib/validation';

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase();
}

export default function CommunityPage() {
  const { isAdmin, institution } = useUser();
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      const result = await getCommunities(null, institution);
      if (!mounted) return;
      setCommunities(result.communities);
      setLoading(false);
    };
    void load();
    return () => { mounted = false; };
  }, [institution]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <Header />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-28 sm:py-8">
        <header className="mb-6">
          <Logo />
          <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-300">{institutionLabel(institution)} communities</p>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Campus communities</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Read official campus announcements, product updates, student deals, lost-and-found notices and useful resources. Community publishing is managed by CampusTrader.</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Public reading · Management-controlled publishing</span>
            {isAdmin ? <Link href="/admin" className="rounded-2xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white">Manage communities</Link> : null}
          </div>
        </header>

        <section>
          <div className="mb-3 flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-blue-600 dark:text-blue-300" aria-hidden="true" />
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">Official channels</h2>
          </div>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />)}
            </div>
          ) : communities.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-bold">No active communities yet</h3>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Official channels will appear here when CampusTrader management publishes them.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {communities.map((community) => (
                <article key={community.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex gap-3">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-slate-600 to-slate-800 text-sm font-semibold text-white">
                      {community.cover_url ? <Image src={community.cover_url} alt="" fill sizes="48px" className="object-cover" /> : initials(community.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-bold text-slate-950 dark:text-white">{community.name}</h3>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">{community.category}</span>
                        {community.is_official ? <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700 dark:bg-blue-950 dark:text-blue-200"><ShieldCheck className="h-3 w-3" aria-hidden="true" /> Official</span> : null}
                      </div>
                      <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{community.description}</p>
                      {community.latestPostPreview ? <p className="mt-2 line-clamp-2 text-sm text-slate-500 dark:text-slate-400">{community.latestPostPreview}</p> : null}
                      <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{community.postCount || 0} published updates</p>
                    </div>
                  </div>
                  <div className="mt-4 flex justify-end">
                    <Link href={`/community/${community.id}`} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700">Read channel</Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

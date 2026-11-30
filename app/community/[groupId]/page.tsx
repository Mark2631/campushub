'use client';

import { use, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Header from '../../../components/Header';
import BottomNav from '../../../components/BottomNav';
import useUser from '../../../hooks/useUser';
import {
  Community,
  CommunityPost,
  createCommunityPost,
  getCommunityById,
  getCommunityPosts,
  updateCommunityPostStatus,
} from '../../../lib/community';
import { isValidUuid } from '../../../lib/validation';

type Props = { params: Promise<{ groupId: string }> };

export default function CommunityGroupPage({ params }: Props) {
  const { groupId } = use(params);
  const { user, isAdmin, institution } = useUser();
  const [community, setCommunity] = useState<Community | null>(null);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [workingPost, setWorkingPost] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!isValidUuid(groupId)) {
      setLoading(false);
      return;
    }
    let mounted = true;
    const load = async () => {
      setLoading(true);
      const [{ community: found }, { posts: foundPosts }] = await Promise.all([
        getCommunityById(groupId, user?.id, institution),
        getCommunityPosts(groupId, user?.id),
      ]);
      if (!mounted) return;
      setCommunity(found);
      setPosts(foundPosts);
      setLoading(false);
    };
    void load();
    return () => { mounted = false; };
  }, [groupId, user?.id, institution]);

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!community || !user || !isAdmin || publishing || !content.trim()) return;
    setPublishing(true);
    setMessage('');
    const result = await createCommunityPost({
      communityId: community.id,
      authorId: user.id,
      authorEmail: user.email,
      content: content.trim(),
      mediaUrls: [],
      isPinned: false,
    });
    setPublishing(false);
    if (result.error || !result.post) {
      setMessage(result.error || 'The update could not be published.');
      return;
    }
    setContent('');
    const refreshed = await getCommunityPosts(groupId, user.id);
    setPosts(refreshed.posts);
    setMessage('Update published.');
  }

  async function hidePost(postId: string) {
    if (!user || !isAdmin || workingPost) return;
    setWorkingPost(postId);
    const result = await updateCommunityPostStatus(postId, user.id, user.email, 'hidden');
    if (result.error) setMessage(result.error);
    else setPosts((current) => current.filter((post) => post.id !== postId));
    setWorkingPost(null);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900 dark:bg-slate-950 dark:text-white">
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-7 sm:py-10">
        <Link href="/community" className="text-sm font-semibold text-blue-700 hover:underline dark:text-blue-300">← All communities</Link>

        {loading ? (
          <div className="mt-6 space-y-3"><div className="h-8 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" /><div className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" /></div>
        ) : !community ? (
          <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
            <h1 className="text-xl font-bold">Community not found</h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">This channel may be unavailable or outside the current campus catalogue.</p>
          </section>
        ) : (
          <>
            <header className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-7">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">{community.category} · Official channel</p>
              <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{community.name}</h1>
              <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-400">{community.description}</p>
              <p className="mt-4 text-xs font-semibold text-slate-500 dark:text-slate-400">Public reading · Posts published by CampusTrader management</p>
            </header>

            {isAdmin ? (
              <form onSubmit={(event) => void publish(event)} className="mt-5 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900/50 dark:bg-blue-950/20">
                <label className="grid gap-2 text-sm font-bold text-blue-950 dark:text-blue-100">Publish an official update
                  <textarea value={content} onChange={(event) => setContent(event.target.value)} rows={4} maxLength={2200} placeholder="Write a campus announcement, safety update or official notice…" className="rounded-xl border border-blue-200 bg-white px-3 py-3 text-sm font-normal text-slate-900 outline-none focus:border-blue-500 dark:border-blue-900 dark:bg-slate-950 dark:text-white" />
                </label>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <span className="text-xs text-blue-900/70 dark:text-blue-200/70">{content.length}/2200</span>
                  <button type="submit" disabled={publishing || !content.trim()} className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">{publishing ? 'Publishing…' : 'Publish update'}</button>
                </div>
              </form>
            ) : null}

            {message ? <p role="status" className="mt-4 rounded-xl bg-slate-100 p-3 text-sm text-slate-700 dark:bg-slate-900 dark:text-slate-300">{message}</p> : null}

            <section className="mt-6 space-y-4">
              <h2 className="text-base font-bold">Published updates</h2>
              {posts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="font-bold">No updates published yet</h3>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Official posts from CampusTrader management will appear here.</p>
                </div>
              ) : posts.map((post) => (
                <article key={post.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-3">
                    <div><p className="text-sm font-bold">CampusTrader Management</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{new Date(post.created_at).toLocaleString('en-KE')}</p></div>
                    {post.is_pinned ? <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-700 dark:bg-blue-950 dark:text-blue-200">Pinned</span> : null}
                  </div>
                  {post.content ? <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-700 dark:text-slate-300">{post.content}</p> : null}
                  {post.media_urls?.length ? <div className="mt-4 grid gap-3 sm:grid-cols-2">{post.media_urls.map((url) => post.media_type === 'video' ? <video key={url} src={url} controls className="w-full rounded-xl bg-black" /> : <Image key={url} src={url} alt="" width={1200} height={800} className="w-full rounded-xl object-cover" />)}</div> : null}
                  {isAdmin ? <div className="mt-4 flex justify-end"><button type="button" onClick={() => void hidePost(post.id)} disabled={workingPost === post.id} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50 dark:border-red-900 dark:text-red-300">{workingPost === post.id ? 'Hiding…' : 'Hide post'}</button></div> : null}
                </article>
              ))}
            </section>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}

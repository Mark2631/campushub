'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import Header from '../../components/Header';
import useUser from '../../hooks/useUser';
import { checkIsAdmin } from '../../lib/admins';
import { sendPasswordResetEmail, signInWithPassword, signOut } from '../../lib/auth';

const rememberedEmailKey = 'campustrader-admin-email';

function readRememberedEmail() {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(rememberedEmailKey) || '';
}

export default function ManagementSignInPage() {
  const router = useRouter();
  const { user, loading, isAdmin, adminLoading } = useUser();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [notice, setNotice] = useState('');

  // Browser storage is only available after hydration.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEmail(readRememberedEmail());
  }, []);

  useEffect(() => {
    if (!loading && !adminLoading && user && isAdmin) router.replace('/admin');
    if (!loading && !adminLoading && user && !isAdmin) void signOut();
  }, [adminLoading, isAdmin, loading, router, user]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice('');
    const normalizedEmail = email.trim().toLowerCase();

    const result = await signInWithPassword(normalizedEmail, password);
    if (result.error || !result.data.user) {
      setNotice('Unable to sign in. Check the management email and password.');
      setBusy(false);
      return;
    }

    const access = await checkIsAdmin(normalizedEmail);
    if (!access.isAdmin || access.error) {
      await signOut();
      setNotice('This area is restricted to CampusTrader management. Buyers do not need an account.');
      setBusy(false);
      return;
    }

    window.localStorage.setItem(rememberedEmailKey, normalizedEmail);
    setBusy(false);
    router.replace('/admin');
    router.refresh();
  }

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (resetBusy) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setNotice('Enter the management email address first.');
      return;
    }
    setResetBusy(true);
    setNotice('');
    const { error } = await sendPasswordResetEmail(normalizedEmail);
    setResetBusy(false);
    setNotice(error ? 'Password reset could not be sent. Check the email and try again.' : 'If the address is registered for management, a password reset email has been sent.');
  }

  if (user && isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        <Header />
        <main className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">Opening management…</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <Header />
      <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-10">
        <section className="w-full rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-300">CampusTrader</p>
          <h1 className="mt-2 text-2xl font-bold">Management sign in</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">This sign-in is for authorised CampusTrader administrators only. Students can browse, save products and place guest orders without registering.</p>

          {notice ? <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">{notice}</p> : null}

          <form onSubmit={(event) => void submit(event)} className="mt-6 grid gap-4">
            <label className="grid gap-1 text-sm font-semibold">Management email
              <input required type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950" />
            </label>
            <label className="grid gap-1 text-sm font-semibold">Password
              <span className="flex rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">
                <input required type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="min-w-0 flex-1 rounded-l-xl bg-transparent px-3 py-3 font-normal outline-none" />
                <button type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="px-3 text-slate-500">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </span>
            </label>
            <button type="submit" disabled={busy || loading || adminLoading} className="rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Signing in…' : 'Sign in to management'}</button>
          </form>

          <div className="mt-4 flex items-center justify-between gap-3 text-xs">
            <button type="button" onClick={() => setResetOpen((current) => !current)} className="font-semibold text-blue-700 hover:underline dark:text-blue-300">Forgot password?</button>
            <Link href="/" className="font-semibold text-slate-500 hover:underline dark:text-slate-400">Back to browsing</Link>
          </div>

          {resetOpen ? (
            <form onSubmit={(event) => void resetPassword(event)} className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-sm font-semibold">Reset management password</p>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">Enter the administrator email address above. Password recovery does not create a new account.</p>
              <button type="submit" disabled={resetBusy} className="mt-3 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200">{resetBusy ? 'Sending…' : 'Send reset email'}</button>
            </form>
          ) : null}
        </section>
      </main>
    </div>
  );
}

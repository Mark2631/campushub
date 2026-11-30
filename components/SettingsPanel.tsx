'use client';

import Link from 'next/link';
import { signOut } from '../lib/auth';
import Logo from './Logo';
import useTheme from '../hooks/useTheme';
import useUser from '../hooks/useUser';

type Props = { open: boolean; onClose: () => void };

export default function SettingsPanel({ open, onClose }: Props) {
  const { isAdmin } = useUser();
  const { theme, toggleTheme } = useTheme();
  if (!open) return null;

  const linkClass = 'block rounded-2xl border border-slate-200 bg-white px-4 py-4 text-sm font-semibold text-slate-900 transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:text-white';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 px-3 py-4 backdrop-blur-sm sm:px-4 sm:py-8" onClick={onClose}>
      <div className="mx-auto flex max-h-[calc(100vh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-950 sm:max-h-[calc(100vh-4rem)]" onClick={(event) => event.stopPropagation()}>
        <div className="overflow-y-auto p-4 sm:p-6">
          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <Logo compact />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">More</h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Orders, saved items and support</p>
              </div>
            </div>
            <button type="button" onClick={onClose} className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">Close</button>
          </div>

          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900/50 dark:bg-blue-950/30">
            <p className="text-sm font-bold text-blue-950 dark:text-blue-100">Browse without an account</p>
            <p className="mt-1 text-xs leading-5 text-blue-900/80 dark:text-blue-100/80">Save products on this device and place orders as a guest. CampusTrader management handles supplier checks and catalogue updates.</p>
          </div>

          <div className="mt-5 space-y-3">
            <button type="button" onClick={toggleTheme} className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-4 text-left text-sm font-semibold text-slate-900 transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:text-white">
              <span>Theme</span>
              <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{theme === 'dark' ? 'Dark' : 'Light'}</span>
            </button>
            <Link href="/orders" onClick={onClose} className={linkClass}>Track an order</Link>
            <Link href="/wishlist" onClick={onClose} className={linkClass}>Your wishlist</Link>
            <Link href="/help" onClick={onClose} className={linkClass}>Help &amp; support</Link>
            <Link href="/sell" onClick={onClose} className={linkClass}>Supply products or advertise a service</Link>

            {isAdmin ? (
              <>
                <Link href="/admin" onClick={onClose} className="block rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm font-semibold text-emerald-700 transition hover:border-emerald-300 dark:border-emerald-900/60 dark:bg-emerald-900/20 dark:text-emerald-200">Admin management</Link>
                <button type="button" onClick={async () => { await signOut(); onClose(); }} className="w-full rounded-2xl border border-red-200 bg-red-50 px-4 py-4 text-left text-sm font-semibold text-red-700 transition hover:border-red-300 dark:border-red-900/60 dark:bg-red-900/20 dark:text-red-200">Sign out of management</button>
              </>
            ) : (
              <Link href="/signin?mode=signin&next=%2Fadmin" onClick={onClose} className={linkClass}>Management sign in</Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

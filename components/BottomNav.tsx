'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, LayoutGrid, PackageCheck, Heart, UserRound } from 'lucide-react';
import { useState } from 'react';
import useUser from '../hooks/useUser';
import AuthPromptModal from './AuthPromptModal';

const navItems = [
  { href: '/', label: 'Home', Icon: Home },
  { href: '/explore', label: 'Categories', Icon: LayoutGrid },
  { href: '/orders', label: 'Orders', Icon: PackageCheck },
  { href: '/saved', label: 'Wishlist', Icon: Heart },
  { href: '/profile', label: 'Profile', Icon: UserRound },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { user, loading } = useUser();
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);

  return (
    <>
      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 shadow-[0_-10px_35px_rgba(15,23,42,0.08)] backdrop-blur-xl dark:border-white/[0.07] dark:bg-[#0b0f17]/95 dark:shadow-[0_-12px_36px_rgba(0,0,0,0.35)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-around px-2 pb-1 pt-2 sm:px-6">
          {navItems.map((item) => {
            const isActive = item.href === '/'
              ? pathname === '/'
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.Icon;
            const isProtected = ['/orders', '/saved', '/profile'].includes(item.href);
            const content = (
              <>
                <span className={`relative mx-auto flex size-9 items-center justify-center rounded-[14px] transition-all duration-200 sm:size-10 ${
                  isActive
                    ? 'bg-gradient-to-br from-[#3f75ff] to-[#a044ff] text-white shadow-[0_5px_18px_rgba(118,78,255,0.36)]'
                    : 'bg-transparent text-slate-500 group-hover:bg-slate-100 group-hover:text-slate-900 dark:text-slate-500 dark:group-hover:bg-white/[0.06] dark:group-hover:text-slate-200'
                }`}>
                  <Icon className="size-[19px] sm:size-5" strokeWidth={isActive ? 2.35 : 1.8} aria-hidden="true" />
                </span>
                <span className={`mt-1 text-[10px] font-medium tracking-wide sm:text-[11px] ${
                  isActive ? 'text-indigo-700 dark:text-violet-300' : 'text-slate-500 dark:text-slate-500'
                }`}>
                  {item.label}
                </span>
              </>
            );

            if (isProtected && !loading && !user) {
              return (
                <button
                  key={item.href}
                  type="button"
                  onClick={() => setAuthPrompt(item.href)}
                  className="group flex min-w-0 flex-1 flex-col items-center justify-center py-0.5"
                >
                  {content}
                </button>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className="group flex min-w-0 flex-1 flex-col items-center justify-center py-0.5"
              >
                {content}
              </Link>
            );
          })}
        </div>
      </nav>
      <AuthPromptModal open={Boolean(authPrompt)} next={authPrompt || '/'} onClose={() => setAuthPrompt(null)} />
    </>
  );
}

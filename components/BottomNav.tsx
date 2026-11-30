'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, PackageSearch, Users, Shield } from 'lucide-react';
import useUser from '../hooks/useUser';

export default function BottomNav() {
  const pathname = usePathname();
  const { isAdmin } = useUser();
  const items = [
    { href: '/', label: 'Browse', Icon: Home },
    { href: '/orders', label: 'Orders', Icon: PackageSearch },
    { href: '/community', label: 'Community', Icon: Users },
    ...(isAdmin ? [{ href: '/admin', label: 'Manage', Icon: Shield }] : []),
  ];

  return (
    <nav aria-label="Main navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 shadow-lg backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
      <div className="mx-auto flex max-w-3xl items-center justify-around px-2 pb-[env(safe-area-inset-bottom)]">
        {items.map(({ href, label, Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={`flex min-w-0 flex-1 flex-col items-center gap-1 px-2 py-3 text-xs font-semibold transition-colors ${active ? 'text-blue-600 dark:text-blue-300' : 'text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-300'}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

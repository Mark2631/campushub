'use client';

import { Share2 } from 'lucide-react';

const shareUrl = 'https://campustrader.co.ke/';
const shareText = 'Explore CampusTrader — browse products, campus essentials and local services in Meru: ' + shareUrl;

export default function ShareCampusTrader({ className = '' }: { className?: string }) {
  return (
    <a
      href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700 dark:border-white/10 dark:text-slate-200 dark:hover:border-blue-400/40 dark:hover:text-blue-200 ${className}`}
    >
      <Share2 className="size-4" aria-hidden="true" />
      Share CampusTrader
    </a>
  );
}

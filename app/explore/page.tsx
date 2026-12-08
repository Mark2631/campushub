import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Coffee,
  Headphones,
  Home,
  Package,
  Sparkles,
  Wrench,
} from 'lucide-react';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import { STANDARD_CATEGORIES } from '../../lib/categories';

const descriptions: Record<string, string> = {
  Electronics: 'Phones, accessories, gadgets and useful tech.',
  Fashion: 'Clothing, shoes, bags and personal style.',
  Furniture: 'Room essentials, desks, chairs and storage.',
  Books: 'Textbooks, study materials and academic resources.',
  Food: 'Meals, snacks and everyday food essentials.',
  Services: 'Repairs, laundry, printing, tutoring and more.',
  Refurbished: 'Pre-owned and refurbished products.',
  Business: 'Local campus businesses and supplier offers.',
  Other: 'Useful finds that do not fit another category.',
};

const categoryIcons: Record<string, typeof Package> = {
  Electronics: Headphones,
  Fashion: Sparkles,
  Furniture: Home,
  Books: BookOpen,
  Food: Coffee,
  Services: Wrench,
  Refurbished: Package,
  Business: BriefcaseBusiness,
  Other: Package,
};

export default function ExplorePage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-950 dark:bg-[#090d16] dark:text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-28 pt-6 sm:px-6 sm:pt-9">
        <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-indigo-600 dark:text-violet-300">Explore the catalogue</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Shop by category</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">
          Browse curated products and campus services. Every supplier submission is reviewed before it appears in the catalogue.
        </p>

        <section aria-label="All categories" className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {STANDARD_CATEGORIES.map((category) => {
            const Icon = categoryIcons[category] || Package;
            return (
              <Link
                key={category}
                href={`/?category=${encodeURIComponent(category)}`}
                className="group rounded-[22px] border border-slate-200 bg-white p-4 shadow-[0_8px_26px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:border-indigo-300 dark:border-white/[0.07] dark:bg-[#121824] dark:shadow-none dark:hover:border-violet-500/40 sm:p-5"
              >
                <span className="flex size-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-100 dark:bg-violet-500/10 dark:text-violet-300 dark:group-hover:bg-violet-500/15">
                  <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-sm font-bold text-slate-950 dark:text-white">{category}</h2>
                <p className="mt-1 min-h-10 text-[11px] leading-5 text-slate-500 dark:text-slate-400">{descriptions[category]}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-violet-300">
                  Browse <ArrowRight className="size-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

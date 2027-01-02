import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';

export const metadata: Metadata = {
  title: 'Meru University Marketplace | Second-hand & Refurbished Products',
  description: 'Find second-hand and refurbished laptops, phones, campus essentials, local services and business offers for Meru University students. Order as a guest with cash on delivery.',
  alternates: { canonical: 'https://campustrader.co.ke/meru-university' },
};

const categories = ['Electronics', 'Fashion', 'Books & Stationery', 'Home & Living', 'Services', 'Accommodation & Rentals'];

export default function MeruUniversityMarketplacePage() {
  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="Breadcrumb" className="text-xs text-slate-500"><Link href="/">Home</Link> / Meru University marketplace</nav>
        <section className="mt-5 max-w-3xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-300">Meru University · MUST</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">The Meru University marketplace.</h1>
          <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">Find second-hand and refurbished laptops, phones, books, room rentals, campus services and business offers around Meru University of Science and Technology. CampusTrader coordinates the order and delivery so you can buy without registering first.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/" className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-5 text-xs font-bold text-white">Explore campus products</Link>
            <Link href="/request" className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-5 text-xs font-bold dark:border-white/15">Request something</Link>
            <Link href="/sell" className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-5 text-xs font-bold dark:border-white/15">Submit a product</Link>
          </div>
        </section>
        <section className="mt-10">
          <h2 className="text-lg font-bold">Browse popular categories</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {categories.map((category) => <Link key={category} href={`/?category=${encodeURIComponent(category)}`} className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold dark:border-white/10 dark:bg-[#0f172a]">{category}</Link>)}
          </div>
        </section>
        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#0f172a]">
          <h2 className="text-lg font-bold">Buy with clarity</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Every listing should show authentic photographs, an accurate condition, useful product details and a transparent price. Add your phone number and delivery landmark at checkout. CampusTrader confirms stock, delivery charges and timing with you on WhatsApp. Cash on delivery is the current payment method.</p>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

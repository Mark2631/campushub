import type { Metadata } from 'next';
import Link from 'next/link';
import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';

export const metadata: Metadata = {
  title: 'Second-hand & Refurbished Products in Meru | CampusTrader',
  description: 'Shop second-hand and refurbished electronics, fashion, books, home items and local services in Meru County. Browse CampusTrader and order with cash on delivery.',
  alternates: { canonical: 'https://campustrader.co.ke/meru' },
};

const categories = [
  ['Electronics', 'Second-hand phones, laptops, accessories and electronics.'],
  ['Fashion', 'Pre-owned and new clothing, shoes and accessories.'],
  ['Books & Stationery', 'Study materials, books and stationery.'],
  ['Home & Living', 'Furniture, household items and essentials.'],
  ['Services', 'Local services and business offers in Meru.'],
  ['Accommodation & Rentals', 'Rooms, rentals and accommodation leads.'],
];

export default function MeruMarketplacePage() {
  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="Breadcrumb" className="text-xs text-slate-500"><Link href="/">Home</Link> / Meru marketplace</nav>
        <section className="mt-5 max-w-3xl">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-300">Meru County · Kenya</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Second-hand and refurbished products in Meru.</h1>
          <p className="mt-4 text-sm leading-7 text-slate-600 dark:text-slate-300">CampusTrader is a managed local marketplace for pre-owned and refurbished products, campus essentials, local businesses and services. Browse product details, compare prices and place a cash-on-delivery order without creating an account.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/" className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-5 text-xs font-bold text-white">Browse the catalogue</Link>
            <Link href="/request" className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-5 text-xs font-bold dark:border-white/15">Request a product or service</Link>
          </div>
        </section>
        <section className="mt-10">
          <h2 className="text-lg font-bold">Shop by category in Meru</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map(([name, description]) => <Link key={name} href={`/?category=${encodeURIComponent(name)}`} className="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-blue-300 dark:border-white/[0.08] dark:bg-[#0f172a]"><h3 className="text-sm font-bold">{name}</h3><p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p><span className="mt-3 inline-block text-xs font-semibold text-blue-600 dark:text-blue-300">Browse category →</span></Link>)}
          </div>
        </section>
        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/[0.08] dark:bg-[#0f172a]">
          <h2 className="text-lg font-bold">How CampusTrader works</h2>
          <ol className="mt-3 grid gap-3 text-xs leading-5 text-slate-600 dark:text-slate-300 sm:grid-cols-3">
            <li><strong className="block text-slate-950 dark:text-white">1. Find an item</strong>Browse clear product photos, descriptions and prices.</li>
            <li><strong className="block text-slate-950 dark:text-white">2. Place your order</strong>Checkout as a guest with your name, phone and delivery location.</li>
            <li><strong className="block text-slate-950 dark:text-white">3. Receive and pay</strong>CampusTrader confirms stock and delivery on WhatsApp. Pay cash on delivery.</li>
          </ol>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

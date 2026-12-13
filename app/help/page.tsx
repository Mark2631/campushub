import type { Metadata } from 'next';
import Link from 'next/link';
import BottomNav from '../../components/BottomNav';
import Header from '../../components/Header';
import HelpContactAction from '../../components/HelpContactAction';

export const metadata: Metadata = {
  title: 'Shopping Guide & Help | CampusTrader',
  description: 'Learn how to browse CampusTrader, save products, use your cart and submit items to the CT team.',
};

const steps = [
  { title: 'Browse the catalogue', text: 'Explore products without creating an account. Open any product to see its photos, condition, description and displayed CampusTrader price.', href: '/', action: 'Explore products' },
  { title: 'Create an account when you are ready to shop', text: 'An account is required to save products and add them to your cart. Your account keeps your shopping activity together.', href: '/signin', action: 'Create account' },
  { title: 'Build your cart', text: 'Open a product and choose Add to cart. Review quantities and the item subtotal in your cart. Checkout and payment will be enabled once CT’s centralized order system is ready.', href: '/cart', action: 'View cart' },
  { title: 'CampusTrader manages the order', text: 'CampusTrader reviews the catalogue, confirms product availability, coordinates collection and arranges delivery. The final payable amount and delivery terms must be clear before an order is confirmed.', href: '/', action: 'Browse products' },
  { title: 'Submit an item to CampusTrader', text: 'Anyone can send CT a product for consideration. Add clear photos, the item details and your asking price. CT reviews the submission and decides whether to publish it; submissions do not go live automatically.', href: '/sell', action: 'Submit an item' },
  { title: 'Request a product, service or delivery', text: 'Tell the CampusTrader team what you need, your location, budget and timing. The team checks availability and follows up with a quote. Submitting a request does not book a rider or take payment.', href: '/request', action: 'Make a request' },
];

export default function HelpPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white">
      <Header />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-20 pb-28 sm:pt-24">
        <p className="text-xs font-bold uppercase tracking-wide text-blue-600 dark:text-blue-300">CampusTrader guide</p>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">How CampusTrader works</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">A curated campus shop. Browse freely, shop with an account, and let CT coordinate the supplier and delivery side.</p>
        <div className="mt-6 space-y-3">
          {steps.map((step, index) => <section key={step.title} className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{index + 1}</span>
            <div className="min-w-0 flex-1"><h2 className="font-semibold">{step.title}</h2><p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{step.text}</p><Link href={step.href} className="mt-2 inline-flex text-sm font-semibold text-blue-700 underline dark:text-blue-300">{step.action}</Link></div>
          </section>)}
        </div>
        <section className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-900 dark:bg-blue-950/20">
          <h2 className="font-bold">Need help with a product or delivery?</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Contact CampusTrader for product information, order updates, supplier coordination or delivery questions. CT is your point of contact throughout the transaction.</p>
          <HelpContactAction />
        </section>
        <p className="mt-5 text-xs leading-5 text-slate-500 dark:text-slate-400">Never share your account password, M-Pesa PIN or one-time verification codes. Confirm the final price and delivery terms through official CampusTrader channels before paying.</p>
      </main>
      <BottomNav />
    </div>
  );
}

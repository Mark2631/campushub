import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import WhatsAppButton from '../../components/WhatsAppButton';

export default function SupplierEnquiryPage() {
  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900 dark:bg-slate-950 dark:text-white">
      <Header />
      <main className="mx-auto max-w-xl px-4 py-12">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-600 dark:text-blue-300">Work with CampusTrader</p>
        <h1 className="mt-3 text-3xl font-bold">Supply products or advertise a service</h1>
        <p className="mt-3 text-sm leading-7 text-slate-600 dark:text-slate-400">
          CampusTrader manages the public catalogue. Suppliers and service providers do not publish listings directly. Contact management with your products, prices, location, stock availability and service details. We review every submission before it appears in the marketplace.
        </p>
        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-bold">What to send us</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
            <li>Your business or provider name and contact details</li>
            <li>Product or service description, real photos and current price</li>
            <li>Product condition, available quantity and campus coverage</li>
            <li>Collection or delivery options and return terms</li>
          </ul>
          <div className="mt-5">
            <WhatsAppButton listingId="supplier-enquiry" listingTitle="Supplier and service provider enquiry" label="Chat with me" />
          </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}

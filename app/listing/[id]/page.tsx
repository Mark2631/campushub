import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import Header from '../../../components/Header';
import BottomNav from '../../../components/BottomNav';
import BuyOrderButton from '../../../components/BuyOrderButton';
import ReportButton from '../../../components/ReportButton';
import SafetyBanner from '../../../components/SafetyBanner';
import SaveListingButton from '../../../components/SaveListingButton';
import WhatsAppButton from '../../../components/WhatsAppButton';
import { getListingById } from '../../../lib/listings';
import HelpContactAction from '../../../components/HelpContactAction';
import { isValidUuid } from '../../../lib/validation';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{
    id: string;
  }>;
};

const siteUrl = 'https://campus-trader.vercel.app';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { listing } = isValidUuid(id)
    ? await getListingById(id)
    : { listing: null };

  if (!listing) {
    return {
      title: 'Listing unavailable | CampusTrader',
      robots: { index: false, follow: false },
    };
  }

  const title = `${listing.title} | CampusTrader`;
  const rawDescription = typeof listing.description === 'string'
    ? listing.description.split(String.fromCharCode(10)).join(' ').split(String.fromCharCode(13)).join(' ').split(String.fromCharCode(9)).join(' ').trim()
    : '';
  const listingDetails = [
    typeof listing.condition === 'string' ? listing.condition.toLowerCase() : '',
    typeof listing.category === 'string' ? listing.category.toLowerCase() : '',
    typeof listing.location === 'string' && listing.location.trim() ? `in ${listing.location.trim()}` : 'on campus in Kenya',
    listing.price != null && Number.isFinite(Number(listing.price)) && Number(listing.price) > 0
      ? `KSh ${Number(listing.price).toLocaleString('en-KE')}`
      : '',
  ].filter(Boolean).join(' · ');
  const fallbackDescription = `${listing.title}: ${listingDetails}. Listed on CampusTrader.`;
  const description = (rawDescription || fallbackDescription).slice(0, 160);
  const url = `${siteUrl}/listing/${listing.id}`;
  const images = Array.isArray(listing.media_urls)
    ? listing.media_urls.filter((item): item is string => typeof item === 'string' && (item.startsWith('https://') || item.startsWith('http://'))).slice(0, 4)
    : [];
  const socialImages = images.length
    ? images.map((url) => ({ url, alt: listing.title }))
    : [{ url: `${siteUrl}/opengraph-image`, alt: 'CampusTrader student marketplace in Kenya' }];
  const indexable = listing.status === 'active' && listing.title.trim().length >= 4;

  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: indexable, follow: true },
    openGraph: {
      type: 'website',
      url,
      title,
      description,
      siteName: 'CampusTrader',
      images: socialImages,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: socialImages.map((image) => image.url),
    },
  };
}

export default async function ListingPage({ params }: Props) {
  const { id } = await params;
  const { listing, error } = isValidUuid(id)
    ? await getListingById(id)
    : { listing: null, error: null };

  if (error || !listing) {
    return (
      <div className="flex min-h-screen flex-col bg-gradient-to-br from-gray-50 to-gray-100 pb-24 text-gray-900 dark:bg-gradient-to-br dark:from-black dark:to-zinc-950 dark:text-white">
        <Header />
        <main className="flex-1 px-4 py-20 text-center">
          <div className="mx-auto max-w-md rounded-2xl border-2 border-gray-300 bg-white p-10 dark:border-zinc-800 dark:bg-zinc-900">
            <h1 className="mb-4 text-3xl font-bold text-gray-900 dark:text-white">Listing not found</h1>
            <p className="text-gray-600 dark:text-zinc-400">This listing is unavailable.</p>
            <Link href="/" className="mt-5 inline-block rounded-2xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700">
              Back to catalogue
            </Link>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  const formattedDate = new Date(listing.created_at).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  const mediaUrls = Array.isArray(listing.media_urls) ? listing.media_urls : [];
  const lastStockConfirmedAt = listing.last_stock_confirmed_at ? new Date(listing.last_stock_confirmed_at) : null;
  const stockNeedsConfirmation = !lastStockConfirmedAt || !Number.isFinite(lastStockConfirmedAt.getTime()) || Date.now() - lastStockConfirmedAt.getTime() > 48 * 60 * 60 * 1000;
  const productImages = mediaUrls.filter((item): item is string => typeof item === 'string' && (item.startsWith('https://') || item.startsWith('http://')));
  const conditionUrl = listing.condition === 'new'
    ? 'https://schema.org/NewCondition'
    : listing.condition === 'refurbished'
      ? 'https://schema.org/RefurbishedCondition'
      : 'https://schema.org/UsedCondition';
  const productStructuredData = listing.status === 'active'
    && listing.listing_type === 'PHYSICAL_PRODUCT'
    && typeof listing.price === 'number'
    && Number.isFinite(listing.price)
    && listing.price >= 0
    ? {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: listing.title,
        description: listing.description || `${listing.title} listed on CampusTrader.`,
        category: listing.category,
        ...(productImages.length ? { image: productImages } : {}),
        offers: {
          '@type': 'Offer',
          url: `${siteUrl}/listing/${listing.id}`,
          price: listing.price,
          priceCurrency: 'KES',
          availability: 'https://schema.org/InStock',
          itemCondition: conditionUrl,
        },
      }
    : null;

  const fallbackPanel = (
    <div className="flex min-h-80 items-center justify-center rounded-2xl border border-gray-200 bg-gradient-to-br from-slate-700 to-slate-900 p-8 text-center text-white dark:border-zinc-800">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em]">{listing.category}</p>
        <p className="mt-3 text-2xl font-bold">{listing.title}</p>
        <p className="mt-2 text-sm text-blue-50/90">Listing preview for items without uploaded media.</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-gray-50 to-gray-100 pb-24 text-gray-900 dark:bg-gradient-to-br dark:from-black dark:to-zinc-950 dark:text-white">
      {productStructuredData ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productStructuredData).replace(/</g, '\\u003c') }}
        />
      ) : null}
      <Header />
      <main className="flex-1 px-4 py-6 sm:py-8">
        <div className="mx-auto max-w-5xl space-y-8">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-blue-500/5 sm:p-6 md:p-8">
            <div className="mb-6 sm:mb-8">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-gray-500 dark:text-zinc-500">{listing.category}</p>
              <h1 className="mt-3 text-2xl font-bold text-gray-900 sm:text-3xl md:text-4xl dark:text-white">{listing.title}</h1>
            </div>

            <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
              <div className="space-y-5">
                {mediaUrls.length > 0 ? (
                  <div className="grid gap-3">
                    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 dark:border-zinc-800 dark:bg-zinc-950">
                      <Image src={mediaUrls[0]} alt={listing.title} width={1200} height={900} className="max-h-[24rem] w-full object-contain sm:max-h-[32rem]" unoptimized />
                    </div>
                    {mediaUrls.length > 1 ? (
                      <div className="grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-5">
                        {mediaUrls.slice(1).map((url) => (
                          <Image key={url} src={url} alt={listing.title} width={240} height={240} className="h-24 rounded-xl border border-gray-200 object-cover dark:border-zinc-800" unoptimized />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  fallbackPanel
                )}

                {listing.video_url ? (
                  <video src={listing.video_url} controls className="w-full rounded-2xl bg-black" />
                ) : null}

                <SafetyBanner compact />
              </div>

              <div className="space-y-6">
                {listing.status === 'sold' ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-200">
                    <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">This item has been marked as sold.</p>
                    <p className="mt-1 text-xs leading-5 text-amber-800 dark:text-amber-200">You can browse other products or ask management to help find a similar item.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Link href="/" className="rounded-lg bg-amber-800 px-3 py-2 text-xs font-semibold text-white dark:bg-amber-200 dark:text-amber-950">Browse products</Link>
                      <WhatsAppButton listingId={listing.id} listingTitle={listing.title} label="Ask management for an alternative" />
                    </div>
                  </div>
                ) : null}

                <div className="rounded-2xl border border-gray-200 bg-gradient-to-br from-blue-50 to-blue-100 p-6 dark:border-zinc-800 dark:from-blue-900/30 dark:to-blue-800/20">
                  <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">Price</p>
                  <p className="mt-3 text-3xl font-bold text-blue-600 sm:text-4xl dark:text-blue-400">
                    {listing.price != null && listing.price > 0 ? `KSh ${listing.price.toLocaleString()}` : 'Price on enquiry'}
                  </p>
                  {listing.price != null && listing.price > 0 ? <p className="mt-2 text-sm font-semibold text-blue-700 dark:text-blue-200">{listing.negotiable ? 'Negotiable' : 'Fixed price'}</p> : null}
                </div>

                {listing.reviewed_at ? (
                  <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
                    Product details reviewed by CampusTrader management
                  </p>
                ) : null}

                <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                  <div>
                    <p className="text-sm font-semibold text-gray-600 dark:text-zinc-400">Category</p>
                    <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">{listing.category}</p>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-600 dark:text-zinc-400">Condition</p>
                    <p className="mt-2 text-lg font-bold capitalize text-gray-900 dark:text-white">{listing.condition}</p>
                  </div>
                  <div className="border-t border-gray-200 pt-4 dark:border-zinc-800">
                    <p className="text-sm font-semibold text-gray-600 dark:text-zinc-400">Location</p>
                    <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">{listing.location || 'Campus location'}</p>
                  </div>
                  <div className="border-t border-gray-200 pt-4 dark:border-zinc-800">
                    <p className="text-sm font-semibold text-gray-600 dark:text-zinc-400">Posted</p>
                    <p className="mt-2 text-lg font-bold text-gray-900 dark:text-white">{formattedDate}</p>
                  </div>
                </div>

                <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
                  <p className="text-sm font-semibold text-gray-600 dark:text-zinc-400">Description</p>
                  <p className="mt-3 text-sm leading-7 text-gray-700 dark:text-zinc-300">{listing.description || 'No description provided.'}</p>
                </div>

                <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-900/60 dark:bg-blue-950/20">
                  <p className="text-sm font-bold text-blue-950 dark:text-blue-100">CampusTrader managed listing</p>
                  <p className="mt-2 text-sm leading-6 text-blue-900/80 dark:text-blue-100/80">
                    This item is published through the CampusTrader catalogue. We confirm supplier availability, final price and condition before accepting your order.
                  </p>
                </div>

                <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                  <h2 className="text-base font-bold text-gray-900 dark:text-white">Delivery, inspection & returns</h2>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Fulfilment</p>
                    <p className="mt-1 text-sm leading-6 text-gray-700 dark:text-zinc-300">
                      Campus collection is the standard option. {listing.businessDeliveryAvailable
                        ? 'Delivery is available for this supplier; management will confirm the fee, location and timing before confirming your order.'
                        : 'Delivery has not been confirmed for this product. Ask management before relying on delivery.'}
                    </p>
                  </div>
                  <div className="border-t border-gray-100 pt-3 dark:border-zinc-800">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Stock status</p>
                    <p className="mt-1 text-sm leading-6 text-gray-700 dark:text-zinc-300">
                      {lastStockConfirmedAt && Number.isFinite(lastStockConfirmedAt.getTime())
                        ? stockNeedsConfirmation
                          ? `Last supplier stock confirmation: ${lastStockConfirmedAt.toLocaleString('en-KE')}. Management will reconfirm availability before accepting your order.`
                          : `Supplier stock last confirmed: ${lastStockConfirmedAt.toLocaleString('en-KE')}.`
                        : 'Live stock has not yet been reconfirmed. Management checks availability before confirming your order.'}
                    </p>
                  </div>
                  {listing.specifications ? (
                    <div className="border-t border-gray-100 pt-3 dark:border-zinc-800">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Product specifications</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-gray-700 dark:text-zinc-300">{listing.specifications}</p>
                    </div>
                  ) : null}
                  <div className="border-t border-gray-100 pt-3 dark:border-zinc-800">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-zinc-400">Returns & inspection</p>
                    <p className="mt-1 text-sm leading-6 text-gray-700 dark:text-zinc-300">
                      {listing.return_policy || 'Inspect the item at collection or handover. Ask management to confirm the applicable return terms before the order is confirmed.'}
                    </p>
                  </div>
                  {listing.delivery_fee != null && listing.delivery_fee > 0 ? (
                    <p className="text-xs text-gray-500 dark:text-zinc-400">Indicative delivery fee: KSh {listing.delivery_fee.toLocaleString('en-KE')}. The final fee is confirmed by management.</p>
                  ) : null}
                  {listing.estimated_delivery ? (
                    <p className="text-xs text-gray-500 dark:text-zinc-400">Estimated delivery: {listing.estimated_delivery}. Timing is confirmed with management.</p>
                  ) : null}
                </section>

                <div className="flex flex-col gap-3">
                  {listing.status === 'sold' ? (
                    <button className="w-full rounded-2xl bg-gray-300 px-5 py-4 text-sm font-semibold text-gray-700 dark:bg-zinc-800 dark:text-zinc-300" disabled>
                      Sold
                    </button>
                  ) : (
                    <>
                      {listing.condition !== 'service' && listing.listing_type !== 'SERVICE_ENQUIRY' && listing.price != null && Number(listing.price) > 0 ? (
                        <BuyOrderButton listingId={listing.id} listingTitle={listing.title} listingPrice={Number(listing.price)} listingCampus={listing.campus || 'MUST'} deliveryAvailable={listing.businessDeliveryAvailable === true} />
                      ) : (
                        <WhatsAppButton listingId={listing.id} listingTitle={listing.title} label={listing.condition === 'service' || listing.listing_type === 'SERVICE_ENQUIRY' ? 'Enquire about this service' : 'Ask management for the current price'} />
                      )}
                      <WhatsAppButton listingId={listing.id} listingTitle={listing.title} label="Chat with me" />
                      <p className="text-xs leading-5 text-gray-500 dark:text-zinc-500">Do not pay in advance. Payment is made in cash only after the item and handover are confirmed.</p>
                    </>
                  )}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950"><p className="text-sm font-semibold">Need help checking this item or arranging delivery?</p><HelpContactAction /></div>
                  <SaveListingButton listingId={listing.id} />
                  <ReportButton targetType="listing" targetId={listing.id} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}

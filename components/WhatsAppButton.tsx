'use client';

import { normalizeKenyanPhone } from '../lib/phoneValidation';

const CAMPUS_TRADER_WHATSAPP = '254745706087';

export default function WhatsAppButton({
  listingId,
  label = 'Check availability on WhatsApp',
  listingTitle,
  phoneNumber,
  price,
  category,
  condition,
  location,
}: {
  listingId?: string;
  userId?: string;
  label?: string;
  phoneNumber?: string | null;
  listingTitle?: string;
  price?: number | null;
  category?: string;
  condition?: string;
  location?: string | null;
}) {
  const openWhatsApp = () => {
    if (phoneNumber && !listingTitle) {
      const directNumber = normalizeKenyanPhone(phoneNumber);
      if (directNumber) window.location.assign(`https://wa.me/${directNumber}`);
      return;
    }
    const details = [
      \`Hi CampusTrader, is "\${listingTitle || 'this item'}" available?\`,
      price != null && price > 0 ? \`Listed price: KSh \${price.toLocaleString('en-KE')}\` : '',
      category ? \`Category: \${category}\` : '',
      condition ? \`Condition: \${condition}\` : '',
      location ? \`Location: \${location}\` : '',
      listingId ? \`Reference: \${listingId}\` : '',
      'Please confirm the final price and delivery or collection options.',
    ].filter(Boolean).join('\\n');

    window.location.assign(`https://wa.me/${CAMPUS_TRADER_WHATSAPP}?text=${encodeURIComponent(details)}`);
  };

  return (
    <button
      type="button"
      onClick={openWhatsApp}
      className="w-full rounded-2xl border border-emerald-300 bg-emerald-50 px-5 py-4 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
    >
      {label}
    </button>
  );
}

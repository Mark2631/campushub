'use client';

import { useMemo, useState } from 'react';
import AddToCartButton from './AddToCartButton';

type VariantGroup = { name: string; options: string[] };
type Props = {
  listing: {
    id: string;
    title: string;
    price: number | null;
    compareAtPrice?: number | null;
    image: string | null;
    condition: string;
    category: string;
  };
  variants: VariantGroup[];
};

export default function ListingVariantPurchase({ listing, variants }: Props) {
  const [selected, setSelected] = useState<Record<string, string>>({});
  const variantLabel = useMemo(
    () => variants.map((variant) => selected[variant.name] ? `${variant.name}: ${selected[variant.name]}` : '').filter(Boolean).join(' · '),
    [selected, variants],
  );

  return (
    <div className="space-y-3">
      {variants.map((variant) => (
        <label key={variant.name} className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
          {variant.name}
          <select
            value={selected[variant.name] || ''}
            onChange={(event) => setSelected((current) => ({ ...current, [variant.name]: event.target.value }))}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm font-normal text-slate-950 dark:border-white/10 dark:bg-[#0b111b] dark:text-white"
          >
            <option value="">Choose {variant.name.toLowerCase()}</option>
            {variant.options.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </label>
      ))}
      <AddToCartButton listing={{ ...listing, variantLabel: variantLabel || null }} />
    </div>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, PackagePlus, Save, Search } from 'lucide-react';
import Header from '../../../components/Header';
import BottomNav from '../../../components/BottomNav';
import useUser from '../../../hooks/useUser';
import { supabase } from '../../../lib/supabase';
import { compressImageFile, safeFileName, storageBuckets, uploadPublicFile, validateUploadFile } from '../../../lib/storage';

type ManagedListing = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  price: number | null;
  compare_at_price: number | null;
  condition: string;
  location: string | null;
  media_urls: string[];
  video_url: string | null;
  product_variants: Array<{ name: string; options: string[] }>;
  similar_listing_ids: string[];
  delivery_fee: number | null;
  estimated_delivery: string | null;
  return_policy: string | null;
  specifications: string | null;
  stock_total: number | null;
  stock_reserved: number;
  stock_sold: number;
  status: string;
};

type ProductForm = {
  title: string;
  description: string;
  category: string;
  price: string;
  compareAtPrice: string;
  condition: string;
  location: string;
  mediaUrls: string;
  videoUrl: string;
  variants: string;
  similarIds: string;
  stock: string;
  deliveryFee: string;
  estimatedDelivery: string;
  returnPolicy: string;
  specifications: string;
};

const emptyForm: ProductForm = {
  title: '', description: '', category: 'Electronics', price: '', compareAtPrice: '',
  condition: 'used', location: 'Meru University / Meru', mediaUrls: '', videoUrl: '',
  variants: '', similarIds: '', stock: '', deliveryFee: '', estimatedDelivery: '', returnPolicy: '', specifications: '',
};

function variantsToText(variants: ManagedListing['product_variants']) {
  return (variants || []).map((variant) => `${variant.name}: ${variant.options.join(', ')}`).join('\n');
}

export default function AdminCataloguePage() {
  const { loading, adminLoading, isAdmin, user } = useUser();
  const [listings, setListings] = useState<ManagedListing[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase.rpc('admin_list_managed_listings');
    if (loadError) {
      setError('Could not load the managed catalogue. Check admin access and database migration status.');
      return;
    }
    setListings(Array.isArray(data) ? data as ManagedListing[] : []);
  }, []);

  useEffect(() => {
    if (isAdmin) void Promise.resolve().then(() => load());
  }, [isAdmin, load]);

  const filtered = useMemo(() => listings.filter((item) =>
    `${item.title} ${item.category} ${item.location || ''}`.toLowerCase().includes(query.toLowerCase().trim())
  ), [listings, query]);

  function selectListing(item: ManagedListing) {
    setSelectedId(item.id);
    setForm({
      title: item.title || '',
      description: item.description || '',
      category: item.category || 'Other',
      price: item.price == null ? '' : String(item.price),
      compareAtPrice: item.compare_at_price == null ? '' : String(item.compare_at_price),
      condition: item.condition || 'used',
      location: item.location || '',
      mediaUrls: (item.media_urls || []).join('\n'),
      videoUrl: item.video_url || '',
      variants: variantsToText(item.product_variants || []),
      similarIds: (item.similar_listing_ids || []).join(', '),
      stock: item.stock_total == null ? '' : String(item.stock_total),
      deliveryFee: item.delivery_fee == null ? '' : String(item.delivery_fee),
      estimatedDelivery: item.estimated_delivery || '',
      returnPolicy: item.return_policy || '',
      specifications: item.specifications || '',
    });
    setError('');
    setMessage('');
  }

  function newProduct() {
    setSelectedId('');
    setForm(emptyForm);
    setError('');
    setMessage('Create a new CampusTrader catalogue product.');
  }

  async function uploadProductImages(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length || !user?.id) return;
    const existing = form.mediaUrls.split('\n').map((url) => url.trim()).filter(Boolean);
    if (existing.length + files.length > 8) { setError('A product can have up to 8 images. Remove an image URL before adding more.'); return; }
    setMediaUploading(true); setError('');
    const uploaded: string[] = [];
    try {
      for (const file of files) {
        const validation = validateUploadFile(file, 'image');
        if (validation) throw new Error(validation);
        const compressed = await compressImageFile(file);
        const path = `campustrader/${user.id}/${crypto.randomUUID()}-${safeFileName(compressed.name)}`;
        const result = await uploadPublicFile(storageBuckets.listingMedia, user.id, compressed, { path });
        if (result.error || !result.publicUrl) throw new Error(result.error || 'Image upload failed.');
        uploaded.push(result.publicUrl);
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed. Try again.');
    } finally {
      if (uploaded.length) setForm((current) => ({ ...current, mediaUrls: [...current.mediaUrls.split('\n').map((url) => url.trim()).filter(Boolean), ...uploaded].join('\n') }));
      setMediaUploading(false);
    }
  }

  async function uploadProductVideo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !user?.id) return;
    const validation = validateUploadFile(file, 'video');
    if (validation) { setError(validation); return; }
    setMediaUploading(true); setError('');
    try {
      const path = `campustrader/${user.id}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      const result = await uploadPublicFile(storageBuckets.listingMedia, user.id, file, { path });
      if (result.error || !result.publicUrl) throw new Error(result.error || 'Video upload failed.');
      setForm((current) => ({ ...current, videoUrl: result.publicUrl || '' }));
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Video upload failed. Try again.');
    } finally {
      setMediaUploading(false);
    }
  }

  function toggleSimilarListing(listingId: string, checked: boolean) {
    const selected = new Set(form.similarIds.split(/[\s,]+/).map((id) => id.trim()).filter(Boolean));
    if (checked && selected.size >= 12) { setError('Choose no more than 12 similar products.'); return; }
    setError('');
    if (checked) selected.add(listingId);
    else selected.delete(listingId);
    setForm((current) => ({ ...current, similarIds: [...selected].join(', ') }));
  }

  async function saveProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    const mediaUrls = form.mediaUrls.split('\n').map((url) => url.trim()).filter(Boolean);
    const similarIds = form.similarIds.split(/[\s,]+/).map((id) => id.trim()).filter(Boolean);
    const variants = form.variants.split('\n').map((line) => {
      const separator = line.indexOf(':');
      if (separator < 1) return null;
      const name = line.slice(0, separator).trim();
      const options = line.slice(separator + 1).split(',').map((option) => option.trim()).filter(Boolean);
      return name && options.length ? { name, options } : null;
    }).filter((item): item is { name: string; options: string[] } => Boolean(item));
    if (!form.title.trim() || form.description.trim().length < 12 || !Number.isFinite(Number(form.price)) || Number(form.price) <= 0) {
      setError('Add a product title, a useful description and a valid customer price.');
      return;
    }
    if (mediaUrls.length > 8 || mediaUrls.some((url) => !url.startsWith('https://'))) {
      setError('Use up to 8 HTTPS image URLs, one per line.');
      return;
    }
    if (form.videoUrl.trim() && !form.videoUrl.trim().startsWith('https://')) {
      setError('The product video URL must use HTTPS.');
      return;
    }
    if (similarIds.some((id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))) {
      setError('Similar product references must be valid listing IDs, separated by commas.');
      return;
    }
    if (!selectedId && !form.stock.trim()) { setError('Set the real starting stock before publishing a new product.'); return; }
    if (form.stock.trim() && (!Number.isInteger(Number(form.stock)) || Number(form.stock) < 0)) {
      setError('Stock must be a whole number of zero or more.');
      return;
    }

    setBusy(true);
    try {
      const args = {
        p_title: form.title.trim(),
        p_description: form.description.trim(),
        p_category: form.category.trim(),
        p_price: Number(form.price),
        p_compare_at_price: form.compareAtPrice.trim() ? Number(form.compareAtPrice) : null,
        p_condition: form.condition,
        p_location: form.location.trim(),
        p_media_urls: mediaUrls,
        p_video_url: form.videoUrl.trim() || null,
        p_product_variants: variants,
        p_similar_listing_ids: similarIds,
        p_total_stock: form.stock.trim() ? Number(form.stock) : null,
      };
      const result = selectedId
        ? await supabase.rpc('admin_update_managed_listing', { p_listing_id: selectedId, ...args })
        : await supabase.rpc('admin_create_managed_listing', args);
      if (result.error) {
        setError(result.error.message.includes('QUANTITY_BELOW_COMMITTED_STOCK')
          ? 'Stock cannot be lower than already reserved or sold units.'
          : 'The product could not be saved. Check the details and try again.');
        return;
      }
      const createdId = typeof result.data === 'string' ? result.data : selectedId;
      if (!createdId) { setError('The product was saved but the listing reference was not returned. Refresh the catalogue before retrying.'); return; }
      const commerceDetails = await supabase.rpc('admin_update_listing_commerce_details', {
        p_listing_id: createdId,
        p_delivery_fee: form.deliveryFee.trim() ? Number(form.deliveryFee) : null,
        p_estimated_delivery: form.estimatedDelivery.trim() || null,
        p_return_policy: form.returnPolicy.trim() || null,
        p_specifications: form.specifications.trim() || null,
      });
      if (commerceDetails.error) { setError('Product saved, but delivery and return details were not saved. Reopen the product and retry those fields.'); return; }
      setMessage(selectedId ? 'Product updated.' : 'Product added to the catalogue.');
      setSelectedId(createdId);
      await load();
    } catch {
      setError('The product could not be saved. Your changes have not been confirmed.');
    } finally {
      setBusy(false);
    }
  }

  if (loading || adminLoading) return <div className="min-h-screen bg-slate-50 dark:bg-[#020617]"><Header /><main className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-500">Checking admin access…</main></div>;
  if (!isAdmin) return <div className="min-h-screen bg-slate-50 dark:bg-[#020617]"><Header /><main className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-xl font-bold">Admin access required</h1><Link href="/" className="mt-4 inline-block text-sm text-blue-600">Return to CampusTrader</Link></main></div>;

  return (
    <div className="min-h-screen bg-slate-50 pb-28 text-slate-950 dark:bg-[#020617] dark:text-white">
      <Header />
      <main className="mx-auto max-w-7xl px-3 py-6 sm:px-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div><Link href="/admin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500"><ArrowLeft className="size-4" /> Admin dashboard</Link><h1 className="mt-2 text-2xl font-bold">Managed catalogue</h1><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Create products, edit pricing and media, manage variations, similar products and stock.</p></div>
          <button type="button" onClick={newProduct} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white"><PackagePlus className="size-4" /> New product</button>
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-[0.75fr_1.25fr]">
          <aside className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/[0.08] dark:bg-[#0f172a]">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 dark:border-white/10"><Search className="size-4 text-slate-400" /><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search products" className="min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
            <p className="px-1 py-3 text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">{filtered.length} catalogue products</p>
            <div className="max-h-[70vh] space-y-1 overflow-y-auto">
              {filtered.map((item) => {
                const available = item.stock_total == null ? null : Math.max(0, item.stock_total - item.stock_reserved - item.stock_sold);
                return <button key={item.id} type="button" onClick={()=>selectListing(item)} className={`w-full rounded-xl p-3 text-left transition ${selectedId===item.id?'bg-blue-50 ring-1 ring-blue-200 dark:bg-blue-400/10 dark:ring-blue-400/20':'hover:bg-slate-50 dark:hover:bg-white/[0.04]'}`}>
                  <span className="block line-clamp-2 text-sm font-semibold">{item.title}</span>
                  <span className="mt-1 block text-[11px] text-slate-500">{item.category} · {item.status}</span>
                  <span className="mt-1 block text-xs font-bold">{item.price ? `KSh ${Number(item.price).toLocaleString('en-KE')}` : 'Price not set'}</span>
                  {available != null ? <span className="mt-1 block text-[10px] text-slate-500">Available {available} · Reserved {item.stock_reserved} · Sold {item.stock_sold}</span> : <span className="mt-1 block text-[10px] text-amber-600">Stock not configured</span>}
                </button>;
              })}
              {!filtered.length ? <p className="p-4 text-xs text-slate-500">No products match this search.</p> : null}
            </div>
          </aside>

          <form onSubmit={saveProduct} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/[0.08] dark:bg-[#0f172a] sm:p-5">
            <div className="flex items-center justify-between gap-3"><h2 className="font-bold">{selectedId ? 'Edit product' : 'Add product'}</h2>{selectedId ? <span className="text-[10px] text-slate-400">Existing listing</span> : <span className="text-[10px] text-slate-400">New listing</span>}</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold sm:col-span-2">Product title *<input value={form.title} onChange={e=>setForm({...form,title:e.target.value})} required maxLength={120} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="text-xs font-semibold">Category<input value={form.category} onChange={e=>setForm({...form,category:e.target.value})} maxLength={80} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="text-xs font-semibold">Condition<select value={form.condition} onChange={e=>setForm({...form,condition:e.target.value})} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm dark:border-white/10 dark:bg-[#0b111b]"><option value="new">New</option><option value="used">Pre-owned</option><option value="refurbished">Refurbished</option></select></label>
              <label className="text-xs font-semibold">Customer price (KSh) *<input value={form.price} onChange={e=>setForm({...form,price:e.target.value})} type="number" min="1" step="1" required className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="text-xs font-semibold">Previous price (KSh)<input value={form.compareAtPrice} onChange={e=>setForm({...form,compareAtPrice:e.target.value})} type="number" min="1" step="1" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /><span className="mt-1 block text-[10px] font-normal text-slate-400">Optional. Must be at least the current price.</span></label>
              <label className="text-xs font-semibold sm:col-span-2">Product description *<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} required minLength={12} maxLength={3000} rows={4} placeholder="Explain what the item is, what it does, its condition, important features and what is included." className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /><span className="mt-2 block text-[10px] font-normal leading-5 text-slate-500">Avoid: “Black backpack, 20 litres, polyester.” Better: “A lightweight 20-litre backpack suitable for everyday commuting, with a dedicated laptop compartment and adjustable shoulder straps.”</span></label>
              <label className="text-xs font-semibold sm:col-span-2">Location<input value={form.location} onChange={e=>setForm({...form,location:e.target.value})} maxLength={120} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="text-xs font-semibold">Delivery charge (KSh)<input value={form.deliveryFee} onChange={e=>setForm({...form,deliveryFee:e.target.value})} type="number" min="0" step="1" placeholder="Leave blank to confirm per order" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="text-xs font-semibold">Estimated delivery<input value={form.estimatedDelivery} onChange={e=>setForm({...form,estimatedDelivery:e.target.value})} maxLength={120} placeholder="e.g. 1–2 days, confirmed by WhatsApp" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="text-xs font-semibold sm:col-span-2">Returns and refund policy<textarea value={form.returnPolicy} onChange={e=>setForm({...form,returnPolicy:e.target.value})} rows={3} maxLength={800} placeholder="State the exact return conditions and how customers should report an item that differs from its description." className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <label className="text-xs font-semibold sm:col-span-2">Product specifications<textarea value={form.specifications} onChange={e=>setForm({...form,specifications:e.target.value})} rows={3} maxLength={2500} placeholder="Brand/model, dimensions, materials, key features, defects and included accessories." className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold">Upload product photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={uploadProductImages} disabled={mediaUploading} className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
                <label className="mt-3 block text-xs font-semibold">Product image URLs<textarea value={form.mediaUrls} onChange={e=>setForm({...form,mediaUrls:e.target.value})} rows={3} placeholder="Uploaded image URLs appear here. You can also paste HTTPS URLs, one per line." className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-semibold">Upload product video<input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={uploadProductVideo} disabled={mediaUploading} className="mt-1.5 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
                <label className="mt-3 block text-xs font-semibold">Product video URL<input value={form.videoUrl} onChange={e=>setForm({...form,videoUrl:e.target.value})} type="url" placeholder="Uploaded video URL or HTTPS video URL" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /></label>
              </div>
              {mediaUploading ? <p role="status" className="sm:col-span-2 text-xs text-blue-600 dark:text-blue-300">Uploading product media…</p> : null}
              <label className="text-xs font-semibold sm:col-span-2">Variations<textarea value={form.variants} onChange={e=>setForm({...form,variants:e.target.value})} rows={3} placeholder={'One group per line, e.g.\nColour: Black, Blue\nSize: Small, Medium, Large'} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-normal dark:border-white/10 dark:bg-[#0b111b]" /><span className="mt-1 block text-[10px] font-normal text-slate-400">Each line becomes a buyer selection. Keep options comma-separated.</span></label>
              <div className="sm:col-span-2">
                <p className="text-xs font-semibold">Similar products</p>
                <p className="mt-1 text-[10px] text-slate-400">Choose products to recommend below this product on its detail page.</p>
                <div className="mt-2 max-h-52 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2 dark:border-white/10">
                  {listings.filter((item) => item.id !== selectedId && item.status === 'active').slice(0, 60).map((item) => {
                    const checked = form.similarIds.split(/[\s,]+/).includes(item.id);
                    return <label key={item.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-xs hover:bg-slate-50 dark:hover:bg-white/[0.04]"><input type="checkbox" checked={checked} onChange={(event) => toggleSimilarListing(item.id, event.target.checked)} /><span className="min-w-0 flex-1 truncate">{item.title}</span><span className="shrink-0 text-[10px] text-slate-400">{item.category}</span></label>;
                  })}
                  {!listings.filter((item) => item.id !== selectedId && item.status === 'active').length ? <p className="p-2 text-[11px] text-slate-400">Add more products to select recommendations.</p> : null}
                </div>
              </div>
              <label className="text-xs font-semibold">Total stock<input value={form.stock} onChange={e=>setForm({...form,stock:e.target.value})} type="number" min="0" step="1" placeholder="Actual available quantity" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-normal dark:border-white/10 dark:bg-[#0b111b]" /><span className="mt-1 block text-[10px] font-normal text-slate-400">Reserved: {selectedId ? (listings.find(item=>item.id===selectedId)?.stock_reserved ?? 0) : 0} · Sold: {selectedId ? (listings.find(item=>item.id===selectedId)?.stock_sold ?? 0) : 0}. Orders reserve stock at checkout; completion moves reserved units to sold; cancellation releases them. Leave blank only to keep an existing tracked stock record.</span></label>
            </div>
            {error ? <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700 dark:bg-red-400/[0.08] dark:text-red-200">{error}</p> : null}
            {message ? <p role="status" className="rounded-xl bg-blue-50 p-3 text-xs text-blue-800 dark:bg-blue-400/[0.08] dark:text-blue-200">{message}</p> : null}
            <button type="submit" disabled={busy || mediaUploading} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white disabled:opacity-50"><Save className="size-4" />{busy ? 'Saving product…' : selectedId ? 'Save product changes' : 'Publish product'}</button>
          </form>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}

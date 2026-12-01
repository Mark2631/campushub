'use client';
import { useState } from 'react';
import { CheckCircle2, ImagePlus, Loader2, Video, X } from 'lucide-react';
import Image from 'next/image';
import { supabase } from '../lib/supabase';
import { compressImageFile, safeFileName, validateUploadFile } from '../lib/storage';
import { normalizeKenyanPhone } from '../lib/phoneValidation';

const WA = '254745706087';
const CATEGORIES = ['Electronics','Fashion','Furniture','Books','Food','Services','Business','Refurbished','Other'];
const field = 'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-white';
type Picked = { file: File; preview: string };

export default function PublicSellerSubmission() {
  const [v,setV] = useState({name:'',phone:'',title:'',category:'Electronics',condition:'Used',price:'',negotiable:false,description:'',location:'',delivery:'Collection or delivery (to be agreed)',fee:'',eta:'',returns:''});
  const [photos,setPhotos] = useState<Picked[]>([]);
  const [clip,setClip] = useState<Picked|null>(null);
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState('');
  const [error,setError] = useState('');
  const set = (key:string,value:string|boolean) => setV(old=>({...old,[key]:value}));
  const addPhotos = (files:FileList|null) => {
    if(!files)return;
    const accepted:Picked[]=[]; const errors:string[]=[];
    Array.from(files).forEach(file=>{
      const issue=validateUploadFile(file,'image',5*1024*1024);
      if(issue)errors.push(issue);
      else if(photos.length+accepted.length<8)accepted.push({file,preview:URL.createObjectURL(file)});
      else errors.push('Maximum 8 photos.');
    });
    setPhotos(old=>[...old,...accepted]); setError(errors.join(' '));
  };
  const upload = async (item:Picked,id:string,kind:'image'|'video') => {
    const file=kind==='image'?await compressImageFile(item.file,1600):item.file;
    const path=`seller-submissions/${id}/${Date.now()}-${crypto.randomUUID()}-${safeFileName(file.name)}`;
    const {data,error:uploadError}=await supabase.storage.from('seller-submissions').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});
    if(uploadError||!data)throw new Error(uploadError?.message||'Media upload failed.');
    return supabase.storage.from('listing-media').getPublicUrl(data.path).data.publicUrl;
  };
  const submit=async(e:React.FormEvent<HTMLFormElement>)=>{
    e.preventDefault(); if(busy)return; setError('');
    const phone=normalizeKenyanPhone(v.phone);
    if(!v.name.trim()||!phone||!v.title.trim()||!v.description.trim()||!v.location.trim()){setError('Enter your name, valid Kenyan phone number, title, full description and location.');return;}
    if(v.price.trim()&&(!Number.isFinite(Number(v.price))||Number(v.price)<=0)){setError('Enter a valid price or leave it blank.');return;}
    if(v.category!=='Services'&&!photos.length){setError('Add at least one real product photo.');return;}
    setBusy(true);
    try{
      const id=crypto.randomUUID(); const urls:string[]=[];
      for(let i=0;i<photos.length;i++){setStatus(`Uploading photo ${i+1} of ${photos.length}…`);urls.push(await upload(photos[i],id,'image'));}
      const videoUrl=clip? (setStatus('Uploading video…'),await upload(clip,id,'video')):'';
      const details=[
        'CAMPUS TRADER — NEW SELLER SUBMISSION',`Reference: ${id}`,'',
        `Seller: ${v.name.trim()}`,`Phone / WhatsApp: ${phone}`,`Title: ${v.title.trim()}`,
        `Category: ${v.category}`,`Condition: ${v.condition}`,
        `Price: ${v.price.trim()?'KSh '+Number(v.price).toLocaleString('en-KE'):'To be agreed'}`,
        `Negotiable: ${v.negotiable?'Yes':'No'}`,`Location: ${v.location.trim()}`,
        `Collection / delivery: ${v.delivery}`,`Delivery fee: ${v.fee||'To be confirmed'}`,
        `Estimated delivery: ${v.eta||'To be confirmed'}`,`Inspection / returns: ${v.returns||'To be discussed'}`,'',
        'Description:',v.description.trim(),'','Photos:',...(urls.length?urls.map((url,i)=>`${i+1}. ${url}`):['None']),
        '',`Video: ${videoUrl||'None'}`,'',
        'Please review this submission and contact me to verify it before publishing. I understand this is not automatically published.'
      ];
      setStatus('Opening WhatsApp…');
      window.location.assign(`https://wa.me/${WA}?text=${encodeURIComponent(details.join('\n'))}`);
    }catch(err){setError(err instanceof Error?err.message:'Could not prepare your submission. Please retry.');}
    finally{setBusy(false);setStatus('');}
  };
  return <form onSubmit={submit} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
    <div><p className="text-xs font-bold uppercase tracking-[.2em] text-blue-600">No account required</p><h1 className="mt-2 text-2xl font-bold">Sell with CampusTrader</h1><p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">Complete your listing once. We’ll send your details and uploaded media links to management on WhatsApp for review. Nothing goes live until it is verified.</p></div>
    <section className="space-y-3"><h2 className="font-semibold">Your contact details</h2><div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1 text-sm">Name / business name<input className={field} value={v.name} onChange={e=>set('name',e.target.value)} maxLength={100} required /></label>
      <label className="space-y-1 text-sm">Phone / WhatsApp<input className={field} type="tel" placeholder="07xx xxx xxx" value={v.phone} onChange={e=>set('phone',e.target.value)} required /></label>
    </div></section>
    <section className="space-y-3"><h2 className="font-semibold">Listing details</h2>
      <label className="block space-y-1 text-sm">Title<input className={field} value={v.title} onChange={e=>set('title',e.target.value)} placeholder="e.g. HP EliteBook 840 G8" maxLength={120} required /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">Category<select className={field} value={v.category} onChange={e=>set('category',e.target.value)}>{CATEGORIES.map(x=><option key={x}>{x}</option>)}</select></label>
        <label className="space-y-1 text-sm">Condition<select className={field} value={v.condition} onChange={e=>set('condition',e.target.value)}>{['New','Used','Refurbished','Service'].map(x=><option key={x}>{x}</option>)}</select></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Price (KSh, optional)<input className={field} type="number" min="1" value={v.price} onChange={e=>set('price',e.target.value)} placeholder="Leave blank to agree later" /></label><label className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-700">Negotiable<input type="checkbox" checked={v.negotiable} onChange={e=>set('negotiable',e.target.checked)} className="h-5 w-5 accent-blue-600" /></label></div>
      <label className="block space-y-1 text-sm">Full description<textarea className={field} rows={5} value={v.description} onChange={e=>set('description',e.target.value)} placeholder="Brand/model, specifications, features, what's included, defects or wear, and other useful details." maxLength={3000} required /></label>
      <label className="block space-y-1 text-sm">Location<input className={field} value={v.location} onChange={e=>set('location',e.target.value)} placeholder="Campus, estate, town or collection point" maxLength={160} required /></label>
    </section>
    <section className="space-y-3"><div><h2 className="font-semibold">Photos and video</h2><p className="text-xs text-slate-500">Up to 8 photos (5MB each) and one video (15MB).</p></div>
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-5 text-sm font-semibold dark:border-slate-700"><ImagePlus className="h-5 w-5"/>Add photos<input hidden type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e=>{addPhotos(e.target.files);e.currentTarget.value='';}}/></label>
      {photos.length>0&&<div className="grid grid-cols-4 gap-2">{photos.map((p,i)=><div key={p.preview} className="relative aspect-square overflow-hidden rounded-xl"><Image src={p.preview} alt={`Photo ${i+1}`} fill unoptimized className="object-cover"/><button type="button" onClick={()=>{URL.revokeObjectURL(p.preview);setPhotos(old=>old.filter((_,j)=>i!==j));}} className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white" aria-label="Remove photo"><X className="h-4 w-4"/></button></div>)}</div>}
      <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-slate-200 p-4 text-sm font-semibold dark:border-slate-700"><Video className="h-5 w-5"/>{clip?clip.file.name:'Add one video (optional)'}<input hidden type="file" accept="video/mp4,video/webm,video/quicktime" onChange={e=>{const f=e.target.files?.[0];if(f){const issue=validateUploadFile(f,'video',15*1024*1024);if(issue)setError(issue);else{if(clip)URL.revokeObjectURL(clip.preview);setClip({file:f,preview:URL.createObjectURL(f)});}}e.currentTarget.value='';}}/></label>
      {clip&&<button type="button" className="text-xs font-semibold text-red-600" onClick={()=>{URL.revokeObjectURL(clip.preview);setClip(null);}}>Remove video</button>}
    </section>
    <section className="space-y-3"><h2 className="font-semibold">Collection and delivery</h2>
      <label className="block space-y-1 text-sm">Fulfilment<select className={field} value={v.delivery} onChange={e=>set('delivery',e.target.value)}>{['Collection or delivery (to be agreed)','Campus collection','Delivery available','Collection only'].map(x=><option key={x}>{x}</option>)}</select></label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">Delivery fee<input className={field} type="number" min="0" value={v.fee} onChange={e=>set('fee',e.target.value)} placeholder="To be confirmed"/></label><label className="space-y-1 text-sm">Estimated delivery<input className={field} value={v.eta} onChange={e=>set('eta',e.target.value)} placeholder="e.g. Same day on campus"/></label></div>
      <label className="block space-y-1 text-sm">Inspection / return terms<textarea className={field} rows={2} value={v.returns} onChange={e=>set('returns',e.target.value)} placeholder="Explain inspection and any return conditions."/></label>
    </section>
    <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-950 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-100"><div className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-4 w-4"/>What happens next?</div><p className="mt-1">Your completed details and media links will open in a WhatsApp message to CampusTrader. Management will contact you to verify the listing before it is published.</p></div>
    {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
    <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60">{busy?<><Loader2 className="h-4 w-4 animate-spin"/>{status||'Preparing…'}</>:'Submit listing to CampusTrader on WhatsApp'}</button>
    <p className="text-center text-xs text-slate-500">By submitting, you confirm that you have the right to share the information and media. Submission does not guarantee publication.</p>
  </form>;
}

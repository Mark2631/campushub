'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ClipboardList, ImagePlus, UserRound, Video } from 'lucide-react';
import Image from 'next/image';
import BottomNav from '../../components/BottomNav';
import Header from '../../components/Header';
import useUser from '../../hooks/useUser';
import { getItemRequestById } from '../../lib/itemRequests';
import { getListingById, insertListing, normalizeCategory, normalizeListingCondition, updateListing, uploadListingMedia } from '../../lib/listings';
import { getProfileById, type ProfileRecord } from '../../lib/profiles';
import { compressImageFile, safeFileName, validateUploadFile } from '../../lib/storage';
import { supabase } from '../../lib/supabase';
import { isValidUuid } from '../../lib/validation';

const categories = ['Electronics', 'Fashion', 'Furniture', 'Books', 'Food', 'Services', 'Business', 'Refurbished', 'Other'];
const conditions = ['new', 'used', 'refurbished', 'service'];
const maxImageSize = 5 * 1024 * 1024;
const maxVideoSize = 15 * 1024 * 1024;
type SellTab = 'sell' | 'requests' | 'guide';

type SelectedMedia = {
  file: File;
  previewUrl: string;
};

function SellPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading, institution, pushNotification, profileContext, showToast } = useUser();
  const editListingId = searchParams.get('edit');
  const requestMode = searchParams.get('mode') === 'request';
  const sourceRequestId = searchParams.get('request');
  const [formData, setFormData] = useState({
    title: '',
    category: categories[0],
    price: '',
    negotiable: false,
    condition: conditions[0],
    description: '',
    location: '',
    deliveryFee: '',
    estimatedDelivery: '',
    returnPolicy: '',
  });
  const [images, setImages] = useState<SelectedMedia[]>([]);
  const [videoPreview, setVideoPreview] = useState<SelectedMedia | null>(null);
  const [stockConfirmed, setStockConfirmed] = useState(false);
  const [priceConfirmed, setPriceConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [createdListingId, setCreatedListingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [postWithoutMediaReady, setPostWithoutMediaReady] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);
  const [editDataLoadedId, setEditDataLoadedId] = useState<string | null>(null);
  const [existingMediaUrls, setExistingMediaUrls] = useState<string[]>([]);
  const [existingVideoUrl, setExistingVideoUrl] = useState<string | null>(null);
  const [sellerProfile, setSellerProfile] = useState<ProfileRecord | null>(null);
  const [sellerContactName, setSellerContactName] = useState('');
  const [sellerContactPhone, setSellerContactPhone] = useState('');
  const [whatsappUrl, setWhatsappUrl] = useState<string | null>(null);
  const [sellerDetailsLoading, setSellerDetailsLoading] = useState(false);
  const [requestForm, setRequestForm] = useState({
    title: '',
    category: categories[0],
    minPrice: '',
    maxPrice: '',
    location: '',
    description: '',
  });
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [requestWhatsAppUrl, setRequestWhatsAppUrl] = useState<string | null>(null);
  const [requestMessage, setRequestMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [requestPrefillMessage, setRequestPrefillMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<SellTab>(requestMode ? 'requests' : 'sell');

  const hasPreviewContent = images.length > 0 || Boolean(videoPreview) || Boolean(formData.title.trim());
  const isNewBusinessPost = !editListingId && profileContext.mode === 'business' && Boolean(profileContext.businessId);
  const activeSellerProfile = sellerProfile?.id === user?.id ? sellerProfile : null;
  const invalidSourceRequest = Boolean(sourceRequestId && !isValidUuid(sourceRequestId));
  const visibleRequestPrefillMessage = invalidSourceRequest ? 'That request is unavailable.' : requestPrefillMessage;
  const sellerDisplayName =
    profileContext.mode === 'business'
      ? profileContext.businessName || 'Business profile'
      : activeSellerProfile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Personal profile';
  const sellerLabel = profileContext.mode === 'business' ? 'Business seller' : 'Student seller';
  const sellerBadge =
    activeSellerProfile?.role === 'admin'
      ? 'Admin'
      : activeSellerProfile?.verification_status === 'verified' || activeSellerProfile?.badge_type === 'verified' || activeSellerProfile?.badge_type === 'blue'
        ? 'Verified'
        : 'Unverified';

  const [prevRequestMode, setPrevRequestMode] = useState(requestMode);
  if (requestMode !== prevRequestMode) {
    setPrevRequestMode(requestMode);
    if (requestMode) setActiveTab('requests');
  }

  useEffect(() => {
    const loadEditListing = async () => {
      if (!editListingId || !user) return;
      if (!isValidUuid(editListingId)) {
        setMessage({ type: 'error', text: 'Listing not found.' });
        return;
      }

      setEditDataLoadedId(null);
      setLoadingEdit(true);
      const { listing, error } = await getListingById(editListingId);
      setLoadingEdit(false);

      if (error) {
        console.error('Edit listing load failed:', error);
        setMessage({ type: 'error', text: 'Something went wrong. Try again.' });
        return;
      }

      if (!listing || listing.seller_id !== user.id) {
        setMessage({ type: 'error', text: 'You can only edit your own listings.' });
        return;
      }

      setFormData({
        title: listing.title,
        category: listing.category,
        price: listing.price != null && listing.price > 0 ? listing.price.toString() : '',
        negotiable: listing.negotiable,
        condition: normalizeListingCondition(listing.condition, listing.category),
        description: listing.description || '',
        location: listing.location || '',
        deliveryFee: listing.delivery_fee != null ? String(listing.delivery_fee) : '',
        estimatedDelivery: listing.estimated_delivery || '',
        returnPolicy: listing.return_policy || '',
      });
      setStockConfirmed(false);
      setPriceConfirmed(false);
      setCreatedListingId(listing.id);
      setExistingMediaUrls(listing.media_urls || []);
      setExistingVideoUrl(listing.video_url || null);
      setEditDataLoadedId(listing.id);
    };

    void loadEditListing();
  }, [editListingId, user]);

  useEffect(() => {
    if (!user) {
      return;
    }

    let isMounted = true;

    const loadSellerDetails = async () => {
      setSellerDetailsLoading(true);
      const { profile, error } = await getProfileById(user.id);
      if (!isMounted) return;
      if (error) {
        console.error('Seller details load failed:', error);
      }
      setSellerProfile(profile);
      const profileName = profile?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || '';
      if (profileName) setSellerContactName((current) => current || profileName);
      if (profile?.phone_number) setSellerContactPhone((current) => current || profile.phone_number || '');
      setSellerDetailsLoading(false);
    };

    void loadSellerDetails();

    return () => {
      isMounted = false;
    };
  }, [user]);

  useEffect(() => {
    if (!sourceRequestId) return;

    if (!isValidUuid(sourceRequestId)) {
      return;
    }

    let isMounted = true;

    const loadSourceRequest = async () => {
      const { request, error } = await getItemRequestById(sourceRequestId);
      if (!isMounted) return;

      if (error) {
        console.error('Request prefill failed:', error);
        setRequestPrefillMessage('Something went wrong. Try again.');
        return;
      }

      if (!request) {
        setRequestPrefillMessage('That request is unavailable.');
        return;
      }

      const nextCategory = normalizeCategory(request.category);
      setFormData((current) => ({
        ...current,
        title: current.title || request.title,
        category: nextCategory,
        condition: normalizeListingCondition(current.condition, nextCategory),
        description: current.description || [request.title, request.description].filter(Boolean).join('\n\n'),
        location: current.location || request.location || '',
      }));
      setRequestPrefillMessage('Request details copied into your listing form.');
    };

    void loadSourceRequest();

    return () => {
      isMounted = false;
    };
  }, [sourceRequestId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;

    setFormData((prev) => ({
      ...prev,
      [name]:
        name === 'category'
          ? normalizeCategory(value)
          : name === 'condition'
            ? normalizeListingCondition(value, prev.category)
            : type === 'checkbox'
              ? checked
              : value,
      ...(name === 'category' ? { condition: normalizeListingCondition(prev.condition, normalizeCategory(value)) } : {}),
    }));
  };

  const handleRequestChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setRequestForm((current) => ({
      ...current,
      [name]: name === 'category' ? normalizeCategory(value) : value,
    }));
  };

  const handleRequestSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (requestSubmitting) return;
    if (!sellerContactName.trim() || !sellerContactPhone.trim()) {
      const text = 'Add your name and WhatsApp number so we can respond to your request.';
      setRequestMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
      return;
    }
    const phone = sellerContactPhone.replace(/[^0-9+]/g, '').replace(/^0/, '254').replace(/^\+/, '');
    if (!/^254[17][0-9]{8}$/.test(phone)) {
      const text = 'Enter a valid Kenyan phone number, for example 0712345678.';
      setRequestMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
      return;
    }
    const requestText = [
      'CAMPUS TRADER — NEW BUYER REQUEST',
      '',
      `Name: ${sellerContactName.trim()}`,
      `WhatsApp: +${phone}`,
      `Request: ${requestForm.title.trim()}`,
      `Category: ${requestForm.category}`,
      `Budget: ${requestForm.minPrice ? `KSh ${requestForm.minPrice}` : 'Not specified'} – ${requestForm.maxPrice ? `KSh ${requestForm.maxPrice}` : 'Not specified'}`,
      `Location: ${requestForm.location || 'Not specified'}`,
      '',
      'Details:',
      requestForm.description || 'No additional details',
    ].join('\n');
    const url = `https://wa.me/254745706087?text=${encodeURIComponent(requestText)}`;
    setRequestWhatsAppUrl(url);
    setRequestSubmitting(true);
    setRequestMessage({ type: 'success', text: 'Your request is ready. Continue in WhatsApp to send it.' });
    showToast({ type: 'success', message: 'Opening WhatsApp with your request.' });
    window.open(url, '_blank', 'noopener,noreferrer');
    setRequestForm({ title: '', category: categories[0], minPrice: '', maxPrice: '', location: '', description: '' });
    setRequestSubmitting(false);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.currentTarget.files;
    if (files) {
      const validImages: SelectedMedia[] = [];
      const errors: string[] = [];

      Array.from(files).forEach((file) => {
        const validationError = validateUploadFile(file, 'image');
        if (validationError) {
          errors.push(validationError);
          return;
        }

        if (file.size > maxImageSize) {
          errors.push(`${file.name} must be 5MB or smaller.`);
          return;
        }

        validImages.push({ file, previewUrl: URL.createObjectURL(file) });
      });

      if (errors.length > 0) {
        setMessage({ type: 'error', text: errors.join(' ') });
        showToast({ type: 'error', message: errors.join(' ') });
      }

      const availableSlots = Math.max(0, 10 - existingMediaUrls.length - images.length);
      const acceptedImages = validImages.slice(0, availableSlots);
      validImages.slice(availableSlots).forEach((image) => URL.revokeObjectURL(image.previewUrl));
      if (acceptedImages.length < validImages.length) {
        const text = 'A listing can include up to 10 photos, including photos already attached.';
        setMessage({ type: 'error', text });
        showToast({ type: 'error', message: text });
      }
      setImages((prev) => [...prev, ...acceptedImages]);
      e.currentTarget.value = '';
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    if (file) {
      const validationError = validateUploadFile(file, 'video');
      if (validationError) {
        setMessage({ type: 'error', text: validationError });
        showToast({ type: 'error', message: validationError });
        return;
      }

      if (file.size > maxVideoSize) {
        setMessage({ type: 'error', text: 'Video is too large. Use a shorter clip under 15MB.' });
        showToast({ type: 'error', message: 'Video is too large. Use a shorter clip under 15MB.' });
        return;
      }

      if (videoPreview) {
        URL.revokeObjectURL(videoPreview.previewUrl);
      }

      setVideoPreview({ file, previewUrl: URL.createObjectURL(file) });
      e.currentTarget.value = '';
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      const imageToRemove = prev[index];
      if (imageToRemove) URL.revokeObjectURL(imageToRemove.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const removeExistingImage = (index: number) => {
    setExistingMediaUrls((current) => current.filter((_, currentIndex) => currentIndex !== index));
  };

  const removeVideo = () => {
    if (videoPreview) {
      URL.revokeObjectURL(videoPreview.previewUrl);
    }
    setVideoPreview(null);
  };

  const resetForm = () => {
    setFormData({
      title: '',
      category: categories[0],
      price: '',
      negotiable: false,
      condition: conditions[0],
      description: '',
      location: '',
      deliveryFee: '',
      estimatedDelivery: '',
      returnPolicy: '',
    });
    images.forEach((image) => URL.revokeObjectURL(image.previewUrl));
    if (videoPreview) URL.revokeObjectURL(videoPreview.previewUrl);
    setImages([]);
    setVideoPreview(null);
    setStockConfirmed(false);
    setPriceConfirmed(false);
    setPostWithoutMediaReady(false);
    setExistingMediaUrls([]);
    setExistingVideoUrl(null);
    };

  const validateListingForm = () => {
    if (editListingId && !user) return 'Sign in to edit an existing listing.';
    if (!editListingId) {
      if (!sellerContactName.trim()) return 'Your name is required.';
      const contactPhone = sellerContactPhone.replace(/[^0-9+]/g, '').replace(/^0/, '254').replace(/^\+/, '');
      if (!/^254[17][0-9]{8}$/.test(contactPhone)) return 'Enter a valid Kenyan WhatsApp number, for example 0712345678.';
    }
    if (!formData.title.trim()) return 'Title is required.';
    if (formData.price.trim() && Number.isNaN(Number(formData.price))) return 'Price must be a valid number.';
    if (formData.price.trim() && Number(formData.price) < 0) return 'Price cannot be negative.';
    if (formData.price.trim() && Number(formData.price) === 0) return 'Leave the price blank if buyers should contact you to agree on a price.';
    if (formData.deliveryFee.trim() && (!Number.isFinite(Number(formData.deliveryFee)) || Number(formData.deliveryFee) < 0)) return 'Delivery fee must be a valid amount of zero or more.';
    const isPhysicalProduct = normalizeListingCondition(formData.condition, formData.category) !== 'service';
    if (isPhysicalProduct && existingMediaUrls.length + images.length === 0) {
      return 'Add at least one real photo of the product before submitting. Product listings without photos are not accepted.';
    }
    if (isPhysicalProduct && formData.description.trim().length < 30) {
      return 'Add useful product specifications: brand/model, key features, defects, included accessories and what the buyer will receive.';
    }
    if (isPhysicalProduct && !formData.estimatedDelivery.trim()) {
      return "Add an estimated delivery time, or write 'To be confirmed before payment' if timing depends on the buyer's location.";
    }
    if (isPhysicalProduct && !stockConfirmed) return 'Confirm that the product is currently available before submitting.';
    if (isPhysicalProduct && !priceConfirmed) return 'Confirm that the listed price is current before submitting.';
    return null;
  };

  const createListing = async (options?: { skipMedia?: boolean }) => {
    if (!user) {
      throw new Error('Sign in to post a listing.');
    }

    setUploadStatus('Creating listing...');
    const mediaUrls: string[] = options?.skipMedia ? (editListingId ? [...existingMediaUrls] : []) : [...existingMediaUrls];
    let videoUrl: string | null = options?.skipMedia ? (editListingId ? existingVideoUrl : null) : existingVideoUrl;

    if (!options?.skipMedia) {
      if (images.length > 0) {
        let completedUploads = 0;
        setUploadStatus(`Uploading 1 of ${images.length}...`);
        const slowTimer = window.setTimeout(() => {
          showToast({ type: 'warning', message: 'Upload is taking longer than expected. Keep this page open.' });
        }, 20000);
        const uploads = await Promise.all(
          images.map(async (image) => {
            const compressed = await compressImageFile(image.file, 1600);
            const { publicUrl, error } = await uploadListingMedia('listing-media', user.id, compressed);
            completedUploads += 1;
            setUploadStatus(`Uploading ${Math.min(completedUploads + 1, images.length)} of ${images.length}...`);
            if (error || !publicUrl) {
              throw new Error(`Image upload failed: ${error || 'Unknown error'}`);
            }
            return publicUrl;
          })
        ).finally(() => {
          window.clearTimeout(slowTimer);
        });
        mediaUrls.push(...uploads);
      }

      // Upload video if present
      if (videoPreview) {
        setUploadStatus('Uploading video...');
        const { publicUrl, error } = await uploadListingMedia('listing-media', user.id, videoPreview.file);
        if (error || !publicUrl) {
          throw new Error(`Video upload failed: ${error || 'Unknown error'}`);
        }
        videoUrl = publicUrl;
      }
    }

    setUploadStatus('Creating listing...');
    const listingPayload = {
      title: formData.title,
      category: formData.category,
      price: formData.price,
      negotiable: formData.negotiable,
      condition: normalizeListingCondition(formData.condition, formData.category),
      description: formData.description,
      location: formData.location,
      deliveryFee: formData.deliveryFee,
      estimatedDelivery: formData.estimatedDelivery,
      returnPolicy: formData.returnPolicy,
      businessId: profileContext.mode === 'business' ? profileContext.businessId : null,
      mediaUrls,
      videoUrl,
      status: isNewBusinessPost ? 'active' as const : undefined,
      campus: institution,
    };

    if (editListingId) {
      return updateListing(editListingId, user.id, listingPayload);
    }

    return insertListing(user.id, listingPayload);
  };

  const submitListing = async (options?: { skipMedia?: boolean }) => {
    if (isSubmitting) return;
    if (editListingId && (loadingEdit || editDataLoadedId !== editListingId)) {
      const text = 'Listing details are still loading. Wait a moment, then try again.';
      setMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
      return;
    }

    const validationError = validateListingForm();
    if (validationError) {
      setMessage({ type: 'error', text: validationError });
      showToast({ type: 'error', message: validationError });
      return;
    }

    let whatsappWindow: Window | null = null;
    if (!editListingId) whatsappWindow = window.open('about:blank', '_blank');
    let slowSubmitTimer: number | undefined;

    try {
      setIsSubmitting(true);
      setMessage(null);
      setWhatsappUrl(null);
      setCreatedListingId(null);
      setPostWithoutMediaReady(false);
      showToast({ type: 'info', message: editListingId ? 'Saving your listing...' : 'Preparing your WhatsApp submission...' });
      slowSubmitTimer = window.setTimeout(() => {
        showToast({ type: 'warning', message: 'Upload is taking longer than expected. Keep this page open.' });
      }, 15000);

      if (editListingId) {
        const { listing, error } = await createListing(options);
        if (error) throw new Error(typeof error === 'string' ? error : 'We could not update this listing.');
        setCreatedListingId(listing?.id || null);
        const successText = 'Listing updated successfully.';
        setMessage({ type: 'success', text: successText });
        showToast({ type: 'success', message: successText });
        void Promise.resolve(pushNotification({
          type: 'listing updated',
          title: 'Listing updated',
          body: `${listing?.title || 'Your listing'} has been updated.`,
        })).catch((notificationError) => console.warn('Listing notification delivery failed:', notificationError));
        resetForm();
        window.dispatchEvent(new CustomEvent('campustrader:listing-created', { detail: { listing: listing ?? null, institution } }));
        window.dispatchEvent(new Event('campustrader:listings-refresh'));
        router.refresh();
        router.replace('/profile#my-listings');
        return;
      }

      const submissionId = crypto.randomUUID();
      const mediaUrls: string[] = [];
      let videoUrl: string | null = null;
      const uploadOne = async (file: File, kind: 'image' | 'video') => {
        const prepared = kind === 'image' ? await compressImageFile(file, 1600) : file;
        const path = `${submissionId}/${crypto.randomUUID()}-${safeFileName(prepared.name)}`;
        const { error } = await supabase.storage.from('seller-submissions').upload(path, prepared, {
          cacheControl: '3600',
          upsert: false,
          contentType: prepared.type,
        });
        if (error) throw new Error(`Media upload failed: ${error.message}`);
        const { data } = supabase.storage.from('seller-submissions').getPublicUrl(path);
        if (!data.publicUrl) throw new Error('Could not prepare a media link for WhatsApp.');
        return data.publicUrl;
      };

      for (let i = 0; i < images.length; i += 1) {
        setUploadStatus(`Uploading photo ${i + 1} of ${images.length}...`);
        mediaUrls.push(await uploadOne(images[i].file, 'image'));
      }
      if (videoPreview) {
        setUploadStatus('Uploading video...');
        videoUrl = await uploadOne(videoPreview.file, 'video');
      }

      const phone = sellerContactPhone.replace(/[^0-9+]/g, '').replace(/^0/, '254').replace(/^\+/, '');
      const submissionText = [
        'CAMPUS TRADER — NEW SELLER LISTING SUBMISSION',
        `Submission ID: ${submissionId}`,
        '',
        `Seller: ${sellerContactName.trim()}`,
        `Seller WhatsApp: +${phone}`,
        `Campus: ${institution}`,
        `Seller account: ${user ? (profileContext.mode === 'business' ? profileContext.businessName || 'Business account' : 'Signed-in personal account') : 'Guest submission'}`,
        `Listing type: ${normalizeListingCondition(formData.condition, formData.category) === 'service' ? 'Service' : 'Product'}`,
        `Title: ${formData.title.trim()}`,
        `Category: ${formData.category}`,
        `Condition: ${normalizeListingCondition(formData.condition, formData.category)}`,
        `Price: ${formData.price.trim() ? `KSh ${Number(formData.price).toLocaleString()}` : 'Ask seller / to be agreed'}`,
        `Negotiable: ${formData.negotiable ? 'Yes' : 'No'}`,
        `Location: ${formData.location || 'Not specified'}`,
        `Delivery fee: ${formData.deliveryFee ? `KSh ${formData.deliveryFee}` : 'To be confirmed'}`,
        `Estimated delivery: ${formData.estimatedDelivery || 'To be confirmed'}`,
        `Inspection / return terms: ${formData.returnPolicy || 'Not specified'}`,
        '',
        'Description:',
        formData.description || 'No description supplied',
        '',
        `Photos (${mediaUrls.length}):`,
        ...(mediaUrls.length ? mediaUrls.map((url, index) => `${index + 1}. ${url}`) : ['No photos attached']),
        `Video: ${videoUrl || 'No video attached'}`,
        '',
        'Please review this listing for approval. It has NOT been published to the marketplace.',
      ].join('\n');
      const url = `https://wa.me/254745706087?text=${encodeURIComponent(submissionText)}`;
      setWhatsappUrl(url);
      if (whatsappWindow) whatsappWindow.location.href = url;
      else window.open(url, '_blank', 'noopener,noreferrer');
      const successText = 'Submission prepared. Continue in WhatsApp to send your listing for review. It will not appear on the marketplace until approved.';
      setMessage({ type: 'success', text: successText });
      showToast({ type: 'success', message: 'Listing details and media are ready for WhatsApp.' });
      resetForm();
    } catch (error) {
      if (whatsappWindow && !whatsappWindow.closed) whatsappWindow.close();
      console.error('Seller submission failed:', error);
      const text = error instanceof Error ? error.message : 'Something went wrong. Try again.';
      setMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
    } finally {
      if (slowSubmitTimer) window.clearTimeout(slowSubmitTimer);
      setIsSubmitting(false);
      setUploadStatus('');
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await submitListing();
  };


  if (loading) {
    return (
      <div className="flex flex-col min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:bg-gradient-to-br dark:from-black dark:to-zinc-950 text-gray-900 dark:text-white pb-24">
        <Header />
        <main className="max-w-6xl mx-auto px-4 py-8 flex-1 flex items-center justify-center">
          <div className="text-center text-gray-600 dark:text-zinc-400">
            <div className="h-12 w-12 rounded-full border-2 border-gray-300 dark:border-zinc-700 border-t-blue-500 animate-spin mx-auto mb-4" />
            <p>Loading...</p>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:bg-gradient-to-br dark:from-black dark:to-zinc-950 text-gray-900 dark:text-white pb-24">
      <Header />
      <main className="max-w-6xl mx-auto w-full px-4 py-6 sm:py-8">
        <header className="mb-5">
          <h1 className="text-3xl font-bold">{editListingId ? 'Edit listing' : 'Sell'}</h1>
          <p className="text-sm text-gray-600 dark:text-zinc-400 mt-2">Submit products or services for review, or send us a buyer request directly on WhatsApp.</p>
        </header>

        <div className="mb-5 grid grid-cols-3 gap-1 rounded-2xl border border-gray-200 bg-white p-1 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          {[
            ['sell', 'Sell an item/service'],
            ['requests', 'Requests'],
            ['guide', 'My selling guide'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setActiveTab(value as SellTab)}
              className={`min-h-11 rounded-xl px-2 py-2 text-xs font-bold transition sm:text-sm ${
                activeTab === value
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-600 hover:bg-gray-50 dark:text-zinc-300 dark:hover:bg-zinc-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loadingEdit ? <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">Loading listing details...</div> : null}
        {visibleRequestPrefillMessage ? (
          <div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm font-semibold text-blue-800 dark:border-blue-900/40 dark:bg-blue-950/40 dark:text-blue-200">
            {visibleRequestPrefillMessage}
          </div>
        ) : null}

        {activeTab === 'sell' ? (
          <section className="mb-5 rounded-2xl border border-gray-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white">
                <UserRound className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  {user ? (
                    <>
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-700 dark:bg-blue-950 dark:text-blue-200">
                        Posting as {profileContext.mode === 'business' ? profileContext.businessName || 'business' : 'personal profile'}
                      </span>
                      <span className="rounded-full bg-gray-100 px-2.5 py-1 text-[10px] font-semibold uppercase text-gray-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {sellerBadge}
                      </span>
                    </>
                  ) : (
                    <span className="rounded-full bg-blue-50 px-3 py-1 text-blue-700 dark:bg-blue-950 dark:text-blue-200">Guest submission</span>
                  )}
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200">WhatsApp submission</span>
                </div>
                <p className="mt-2 truncate text-base font-semibold text-gray-900 dark:text-white">
                  {user ? (sellerDetailsLoading ? 'Loading seller...' : sellerDisplayName) : sellerContactName || 'Guest seller'}
                </p>
                <p className="mt-1 text-sm text-gray-600 dark:text-zinc-400">{user ? sellerLabel : 'Guest seller'} · Your listing is sent for review, not published automatically.</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-semibold text-gray-700 dark:text-zinc-300">Your name
                    <input value={sellerContactName} onChange={(event) => setSellerContactName(event.target.value)} maxLength={100} required placeholder="Name" className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm font-normal text-gray-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
                  </label>
                  <label className="space-y-1 text-xs font-semibold text-gray-700 dark:text-zinc-300">Your WhatsApp number
                    <input value={sellerContactPhone} onChange={(event) => setSellerContactPhone(event.target.value)} maxLength={20} required inputMode="tel" placeholder="0712 345 678" className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm font-normal text-gray-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white" />
                  </label>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {activeTab === 'requests' ? (
          <form id="request-item" onSubmit={handleRequestSubmit} className="mb-6 space-y-4 rounded-2xl border border-gray-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                <ClipboardList className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Send a request</h2>
                <p className="mt-1 text-sm text-gray-600 dark:text-zinc-400">Tell CampusTrader what you are looking for. Your request will be sent directly to WhatsApp.</p>
              </div>
            </div>

            {requestMessage ? (
              <div className={`rounded-2xl border p-3 text-sm font-semibold ${requestMessage.type === 'success' ? 'border-green-200 bg-green-50 text-green-800 dark:border-green-900/40 dark:bg-green-950/40 dark:text-green-200' : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/40 dark:bg-red-950/40 dark:text-red-200'}`}>
                {requestMessage.text}
                {requestWhatsAppUrl && requestMessage.type === 'success' ? <a href={requestWhatsAppUrl} target="_blank" rel="noreferrer" className="ml-2 underline">Open WhatsApp</a> : null}
              </div>
            ) : null}

            <div className="grid gap-4 lg:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium text-gray-900 dark:text-white">What are you looking for?</span>
                <input type="text" name="title" value={requestForm.title} onChange={handleRequestChange} placeholder="e.g., Laptop charger" className="w-full rounded-2xl border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white dark:placeholder-zinc-500" required />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium text-gray-900 dark:text-white">Category</span>
                <select name="category" value={requestForm.category} onChange={handleRequestChange} className="w-full rounded-2xl border border-gray-300 bg-white px-4 py-3 text-gray-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white">
                  {categories.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </label>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <label className="space-y-2 text-sm">
                <span className="font-medium text-gray-900 dark:text-white">Min price</span>
                <input type="number" name="minPrice" value={requestForm.minPrice} onChange={handleRequestChange} placeholder="KSh" className="w-full rounded-2xl border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white dark:placeholder-zinc-500" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium text-gray-900 dark:text-white">Max price</span>
                <input type="number" name="maxPrice" value={requestForm.maxPrice} onChange={handleRequestChange} placeholder="KSh" className="w-full rounded-2xl border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white dark:placeholder-zinc-500" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium text-gray-900 dark:text-white">Location</span>
                <input type="text" name="location" value={requestForm.location} onChange={handleRequestChange} placeholder="Campus area" className="w-full rounded-2xl border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white dark:placeholder-zinc-500" />
              </label>
            </div>

            <label className="space-y-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">Description</span>
              <textarea name="description" value={requestForm.description} onChange={handleRequestChange} rows={3} placeholder="Add size, model, deadline, or service details." className="w-full resize-none rounded-2xl border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder-gray-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white dark:placeholder-zinc-500" />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-2 text-sm"><span className="font-medium text-gray-900 dark:text-white">Your name</span><input value={sellerContactName} onChange={(event) => setSellerContactName(event.target.value)} required maxLength={100} className="w-full rounded-2xl border border-gray-300 bg-white px-4 py-3 text-gray-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white" placeholder="Your name" /></label>
              <label className="space-y-2 text-sm"><span className="font-medium text-gray-900 dark:text-white">Your WhatsApp number</span><input value={sellerContactPhone} onChange={(event) => setSellerContactPhone(event.target.value)} required maxLength={20} inputMode="tel" className="w-full rounded-2xl border border-gray-300 bg-white px-4 py-3 text-gray-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-white" placeholder="0712 345 678" /></label>
            </div>
            <button type="submit" disabled={requestSubmitting} className="w-full rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto">
              {requestSubmitting ? 'Preparing request...' : 'Send request to WhatsApp'}
            </button>
          </form>
        ) : null}

        {activeTab === 'guide' ? (
          <section className="mb-6 space-y-3 rounded-2xl border border-gray-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            {[
              ['Meet safely', 'Meet inside campus or a public nearby place.'],
              ['Inspect first', 'Let buyers check the item before any payment.'],
              ['Keep proof', 'Use clear photos, honest condition, and chat records.'],
              ['Use fair pricing', 'Price services and used items clearly.'],
            ].map(([summary, detail]) => (
              <details key={summary} className="rounded-2xl border border-gray-200 bg-gray-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
                <summary className="cursor-pointer text-sm font-bold text-gray-900 dark:text-white">{summary}</summary>
                <p className="mt-2 text-sm leading-6 text-gray-600 dark:text-zinc-400">{detail}</p>
              </details>
            ))}
          </section>
        ) : null}

        {activeTab === 'sell' && message && (
          <div className={`mb-6 rounded-2xl border p-4 ${message.type === 'success' ? 'border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200' : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-200'}`}>
            <p className="font-medium">{message.text}</p>
            {message.type === 'success' && (
              <div className="mt-2 flex flex-wrap gap-3 text-sm">
                {whatsappUrl ? <a href={whatsappUrl} target="_blank" rel="noreferrer" className="font-semibold underline hover:no-underline">Open WhatsApp submission</a> : null}
                {createdListingId ? (
                  <Link href={`/listing/${createdListingId}`} className="font-semibold underline hover:no-underline">
                    View listing
                  </Link>
                ) : null}
                <Link href="/" className="font-semibold underline hover:no-underline">
                  Go to Home
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMessage(null);
                    setCreatedListingId(null);
                  }}
                  className="font-semibold underline hover:no-underline"
                >
                  Post another
                </button>
              </div>
            )}
            {message.type === 'error' && postWithoutMediaReady ? (
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => submitListing()}
                  disabled={isSubmitting}
                  className="rounded-2xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Retry upload
                </button>
                <button
                  type="button"
                  onClick={() => submitListing({ skipMedia: true })}
                  disabled={isSubmitting}
                  className="rounded-2xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Post without media
                </button>
              </div>
            ) : null}
          </div>
        )}

        {activeTab === 'sell' ? (
        <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 sm:p-8">
          <div className="flex flex-col items-start gap-3 rounded-2xl bg-gray-50 p-4 sm:flex-row sm:items-center dark:bg-zinc-800">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white font-semibold text-sm">1</div>
            <div>
              <h2 className="font-semibold text-gray-900 dark:text-white">Step 1: Media</h2>
              <p className="text-sm text-gray-600 dark:text-zinc-400">Upload up to 10 images and 1 optional video.</p>
            </div>
          </div>

          {/* Multiple Images Upload */}
          <div>
            <label className="relative block rounded-2xl border-2 border-dashed border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-950 p-8 text-center cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 transition">
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                multiple
                onChange={handleImageUpload}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
              <ImagePlus className="mx-auto mb-3 h-8 w-8 text-blue-600 dark:text-blue-300 sm:h-10 sm:w-10" aria-hidden="true" />
              <p className="font-medium text-gray-900 dark:text-white">Click to upload images</p>
              <p className="text-sm text-gray-600 dark:text-zinc-400">or drag and drop</p>
              <p className="text-xs text-gray-500 dark:text-zinc-500 mt-2">JPG, JPEG, PNG, or WebP up to 10 images</p>
            </label>

            {existingMediaUrls.length > 0 ? (
              <div className="mt-4">
                <p className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">Photos already on this listing</p>
                <p className="mb-3 text-xs text-gray-600 dark:text-zinc-400">These photos stay attached when you save. Remove any you no longer want.</p>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
                  {existingMediaUrls.map((url, index) => (
                    <div key={url + '-' + index} className="relative overflow-hidden rounded-xl border border-gray-200 bg-gray-100 dark:border-zinc-700 dark:bg-zinc-800">
                      <Image src={url} alt={'Existing listing photo ' + (index + 1)} width={320} height={160} unoptimized className="h-28 w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => removeExistingImage(index)}
                        aria-label={'Remove existing photo ' + (index + 1)}
                        className="absolute right-1 top-1 rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold text-white shadow"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : editListingId && loadingEdit ? (
              <p className="mt-3 text-xs text-gray-500 dark:text-zinc-400">Loading existing photos…</p>
            ) : null}

            {/* Image Previews */}
            {images.length > 0 && (
              <div className="mt-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                {images.map((image, index) => (
                  <div key={index} className="relative rounded-lg overflow-hidden bg-gray-200 dark:bg-zinc-800">
                    <Image src={image.previewUrl} alt={`Preview ${index + 1}`} width={320} height={80} className="w-full h-20 object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(index)}
                      className="absolute top-1 right-1 bg-red-500 hover:bg-red-600 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
            {images.length > 0 ? (
              <div className="mt-3 rounded-2xl border border-gray-200 bg-white p-3 text-xs text-gray-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                <p className="mb-2 font-semibold text-gray-900 dark:text-white">Selected images</p>
                <ul className="space-y-1">
                  {images.map((image, index) => (
                    <li key={`${image.file.name}-${image.file.size}-${index}`} className="truncate">
                      {image.file.name}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className="text-xs text-gray-600 dark:text-zinc-400 mt-2">{existingMediaUrls.length + images.length}/10 photos attached · At least one real product photo is required for physical products.</p>
          </div>

          {/* Single Video Upload */}
          <div>
            <label className="block space-y-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">Optional: Add a video (max 1)</span>
              <div className="relative block rounded-2xl border-2 border-dashed border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-950 p-6 text-center cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 transition">
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={handleVideoUpload}
                  disabled={!!videoPreview}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              <Video className="mx-auto mb-2 h-7 w-7 text-blue-600 dark:text-blue-300 sm:h-8 sm:w-8" aria-hidden="true" />
                <p className="text-sm font-medium text-gray-900 dark:text-white">{videoPreview ? videoPreview.file.name : 'Click to upload video'}</p>
                <p className="text-xs text-gray-600 dark:text-zinc-400">MP4, WebM, or MOV up to 15MB</p>
              </div>
            </label>

            {existingVideoUrl && !videoPreview ? (
              <div className="relative mt-4 overflow-hidden rounded-xl border border-gray-200 bg-black dark:border-zinc-700">
                <video src={existingVideoUrl} controls className="max-h-64 w-full bg-black" />
                <button
                  type="button"
                  onClick={() => setExistingVideoUrl(null)}
                  className="absolute right-2 top-2 rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow"
                >
                  Remove existing video
                </button>
              </div>
            ) : null}

            {/* Video Preview */}
            {videoPreview && (
              <div className="mt-4 relative rounded-lg overflow-hidden bg-gray-900">
                <video src={videoPreview.previewUrl} controls className="w-full max-h-64 bg-black" />
                <button
                  type="button"
                  onClick={removeVideo}
                  className="absolute top-2 right-2 bg-red-500 hover:bg-red-600 text-white rounded-full w-8 h-8 flex items-center justify-center"
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          {/* Form Fields */}
          <div className="mt-8 flex flex-col items-start gap-3 rounded-2xl bg-gray-50 p-4 sm:flex-row sm:items-center dark:bg-zinc-800">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white font-semibold text-sm">2</div>
            <div>
              <h2 className="font-semibold text-gray-900 dark:text-white">Step 2: Details</h2>
              <p className="text-sm text-gray-600 dark:text-zinc-400">Add the basics buyers need to decide fast.</p>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <label className="space-y-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">Title *</span>
              <input
                type="text"
                name="title"
                value={formData.title}
                onChange={handleChange}
                placeholder="e.g., iPhone 13 Pro, Textbooks Bundle"
                className="w-full rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                required
              />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">Category</span>
              <select
                name="category"
                value={formData.category}
                onChange={handleChange}
                className="w-full rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-gray-900 dark:text-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              >
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <label className="space-y-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">Price (KSh, optional)</span>
              <input
                type="number"
                name="price"
                value={formData.price}
                onChange={handleChange}
                placeholder="Leave blank to ask seller"
                min="1"
                step="1"
                className="w-full rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
              <span className="block text-xs text-gray-500 dark:text-zinc-500">Leave it blank if buyers should contact you to agree on a price. Enter a price above KSh 0 when you have a fixed price.</span>
            </label>
            <label className="flex items-center justify-between rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-sm cursor-pointer hover:border-blue-400 dark:hover:border-blue-500 transition">
              <span className="font-medium text-gray-900 dark:text-white">Negotiable</span>
              <input
                type="checkbox"
                name="negotiable"
                checked={formData.negotiable}
                onChange={handleChange}
                className="h-5 w-5 rounded border-gray-300 bg-white text-blue-600 cursor-pointer"
              />
            </label>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <label className="space-y-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">Condition</span>
              <select
                name="condition"
                value={formData.condition}
                onChange={handleChange}
                className="w-full rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-gray-900 dark:text-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              >
                {conditions.map((condition) => (
                  <option key={condition} value={condition}>
                    {condition.charAt(0).toUpperCase() + condition.slice(1)}
                  </option>
                ))}
              </select>
              {formData.category === 'Services' ? (
                <p className="text-xs text-gray-500 dark:text-zinc-500">Services automatically use service condition.</p>
              ) : null}
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">Location</span>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={handleChange}
                placeholder="Campus area or building"
                className="w-full rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">Delivery fee (KSh, optional)</span>
              <input type="number" min="0" step="1" name="deliveryFee" value={formData.deliveryFee} onChange={handleChange} placeholder="Leave blank if it depends on location" className="w-full rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" />
              <span className="text-xs text-gray-500 dark:text-zinc-500">The team confirms the final delivery fee with the buyer before payment.</span>
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium text-gray-900 dark:text-white">Estimated delivery time</span>
              <input type="text" maxLength={120} name="estimatedDelivery" value={formData.estimatedDelivery} onChange={handleChange} placeholder="e.g. Same day within campus, 1–2 days nearby" className="w-full rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" />
            </label>
            <label className="space-y-2 text-sm lg:col-span-2">
              <span className="font-medium text-gray-900 dark:text-white">Inspection / return terms (optional)</span>
              <textarea rows={2} maxLength={800} name="returnPolicy" value={formData.returnPolicy} onChange={handleChange} placeholder="Explain inspection arrangements and any return conditions. Do not promise returns you cannot honour." className="w-full resize-y rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20" />
            </label>
          </div>

          <label className="space-y-2 text-sm">
            <span className="font-medium text-gray-900 dark:text-white">Description & product specifications</span>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleChange}
              rows={4}
              className="w-full resize-none rounded-2xl bg-white dark:bg-zinc-950 border border-gray-300 dark:border-zinc-800 px-4 py-3 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-zinc-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
              placeholder="For products, include brand/model, size, key specifications, what is included, defects or wear, and anything buyers should know. Be specific and honest."
            />
          </label>

          <div className="grid gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900/50 dark:bg-blue-950/20">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">Supplier confirmation</p>
            <label className="flex items-start gap-3 text-sm leading-6 text-gray-700 dark:text-zinc-300">
              <input type="checkbox" checked={stockConfirmed} onChange={(event) => setStockConfirmed(event.target.checked)} className="mt-1 size-4 accent-blue-600" />
              <span>I confirm this product is currently available. I will keep its stock updated and respond promptly when CampusTrader checks availability.</span>
            </label>
            <label className="flex items-start gap-3 text-sm leading-6 text-gray-700 dark:text-zinc-300">
              <input type="checkbox" checked={priceConfirmed} onChange={(event) => setPriceConfirmed(event.target.checked)} className="mt-1 size-4 accent-blue-600" />
              <span>I confirm the price shown is accurate. If no price is shown, I will confirm the final price with CampusTrader before the buyer pays.</span>
            </label>
          </div>

          <div className="mt-8 flex flex-col items-start gap-3 rounded-2xl bg-gray-50 p-4 sm:flex-row sm:items-center dark:bg-zinc-800">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-600 text-white font-semibold text-sm">3</div>
            <div>
              <h2 className="font-semibold text-gray-900 dark:text-white">Step 3: Review & Submit</h2>
              <p className="text-sm text-gray-600 dark:text-zinc-400">Review your details before sending them to CampusTrader on WhatsApp.</p>
            </div>
          </div>

          <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5 dark:border-zinc-800 dark:bg-zinc-950">
            {hasPreviewContent ? (
              <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
                <div className="space-y-3">
                  <div className="flex h-48 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-slate-700 to-slate-900 text-center text-white">
                    {images[0] ? (
                      <Image src={images[0].previewUrl} alt="Listing preview" width={1200} height={480} className="h-full w-full object-cover" />
                    ) : (
                      <div className="px-6">
                        <p className="text-xs font-semibold uppercase tracking-[0.24em]">{formData.category}</p>
                        <p className="mt-3 text-xl font-bold">{formData.title || 'Your listing preview'}</p>
                      </div>
                    )}
                  </div>
                  {videoPreview ? (
                    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                      Video ready: {videoPreview.file.name}
                    </div>
                  ) : null}
                </div>
                <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                  <p className="text-lg font-bold text-gray-900 dark:text-white">{formData.title || 'Add a title'}</p>
                  <p className="text-sm text-gray-600 dark:text-zinc-400">{formData.location || 'Add a location'}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700 dark:bg-zinc-800 dark:text-zinc-300">{formData.category}</span>
                    <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold capitalize text-gray-700 dark:bg-zinc-800 dark:text-zinc-300">{normalizeListingCondition(formData.condition, formData.category)}</span>
                    {formData.negotiable ? <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-900/30 dark:text-blue-200">Negotiable</span> : null}
                  </div>
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{formData.price.trim() && Number(formData.price) > 0 ? `KSh ${Number(formData.price).toLocaleString()}` : 'Ask seller for price'}</p>
                  <p className="text-sm leading-6 text-gray-600 dark:text-zinc-400">{formData.description || 'Add a short description so buyers know what you are offering.'}</p>
                  <div className="border-t border-gray-200 pt-3 dark:border-zinc-800">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-zinc-500">Seller</p>
                    <p className="mt-1 truncate text-sm font-semibold text-gray-900 dark:text-white">{sellerContactName || sellerDisplayName}</p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-600 dark:text-zinc-400">Your preview will appear here once you add media or details.</p>
            )}
          </div>

  

          <button
            type="submit"
            disabled={isSubmitting || loadingEdit || (Boolean(editListingId) && editDataLoadedId !== editListingId)}
            className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 disabled:from-gray-400 disabled:to-gray-500 px-5 py-4 text-sm font-semibold text-white transition disabled:cursor-not-allowed"
          >
            {loadingEdit ? 'Loading listing…' : isSubmitting ? uploadStatus || 'Preparing...' : editListingId ? 'Save changes' : 'Send listing to WhatsApp'}
          </button>
          {isSubmitting && uploadStatus ? (
            <p className="text-center text-sm font-semibold text-blue-600 dark:text-blue-300">{uploadStatus}</p>
          ) : null}
        </form>
        ) : null}
      </main>

      <BottomNav />
    </div>
  );
}

export default function SellPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col bg-gradient-to-br from-gray-50 to-gray-100 pb-24 text-gray-900 dark:bg-gradient-to-br dark:from-black dark:to-zinc-950 dark:text-white">
          <Header />
          <main className="max-w-6xl mx-auto flex w-full flex-1 items-center justify-center px-4 py-8">
            <div className="h-12 w-12 rounded-full border-2 border-gray-300 border-t-blue-500 animate-spin dark:border-zinc-700" />
          </main>
          <BottomNav />
        </div>
      }
    >
      <SellPageContent />
    </Suspense>
  );
}

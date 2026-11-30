'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import BottomNav from '../../components/BottomNav';
import Header from '../../components/Header';
import AdminTransactionDesk from '../../components/AdminTransactionDesk';
import AdminGuestOrders from '../../components/AdminGuestOrders';
import ManualDeliveryRequests from '../../components/ManualDeliveryRequests';
import Logo from '../../components/Logo';
import useUser from '../../hooks/useUser';
import { DEFAULT_CAMPUS, SUPPORTED_INSTITUTIONS, institutionLabel, type Institution } from '../../lib/validation';
import {
  Community,
  CommunityPost,
  createCommunity,
  deleteCommunity,
  createCommunityPost,
  getCommunities,
  getCommunityPosts,
  updateCommunityCoverUrl,
  updateCommunityPostPin,
  updateCommunityPostStatus,
  updateCommunityStatus,
  uploadCommunityMedia,
} from '../../lib/community';
import {
  AdminDashboardData,
  addAdminByEmail,
  getAdminDashboardData,
  getAdminAudit,
  updateReportStatus,
  suspendUser,
  unblockUser,
  banUser,
  warnUser,
  approveBusiness,
  rejectBusiness,
  revokeBusiness,
  suspendBusiness,
  terminateBusiness,
  hideListing,
  restoreListing,
  approveListingSubmission,
  rejectListingSubmission,
  deleteListingAsAdmin,
  approveVerification,
  rejectVerification,
  revokeVerification,
  sendReportResponse,
  adminSetUserRole,
} from '../../lib/admin';
const emptyDashboard: AdminDashboardData = {
  verifications: [],
  communityRequests: [],
  itemRequests: [],
  contacts: [],
  businesses: [],
  listings: [],
  users: [],
  reports: [],
  stats: {
    users: 0,
    listings: 0,
    businesses: 0,
    reports: 0,
    complaints: 0,
    pendingVerifications: 0,
    activeListings: 0,
    reportedListings: 0,
    pendingBusinesses: 0,
    openRequests: 0,
  },
  complaints: [],
  errors: [],
};

const reportStatuses = ['pending', 'reviewed', 'resolved'] as const;

function formatStatus(status?: string | null) {
  if (!status) return 'Unknown';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(date?: string) {
  if (!date) return 'No date';
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date));
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/70 p-6 text-center text-sm text-zinc-500">
      {text}
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const color =
    status === 'verified' || status === 'approved' || status === 'resolved'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
      : status === 'rejected' || status === 'hidden' || status === 'banned' || status === 'suspended'
        ? 'border-red-500/30 bg-red-500/10 text-red-200'
        : status === 'reviewed' || status === 'reported'
          ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
          : status === 'admin'
            ? 'border-blue-500/30 bg-blue-500/10 text-blue-200'
            : 'border-zinc-700 bg-zinc-900 text-zinc-300';

  return <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${color}`}>{formatStatus(status)}</span>;
}

function ModalDialog({
  isOpen,
  title,
  onClose,
  onConfirm,
  children,
  confirmText = 'Confirm',
  isLoading = false,
}: {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  onConfirm: () => void;
  children: React.ReactNode;
  confirmText?: string;
  isLoading?: boolean;
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 max-w-md w-full shadow-2xl">
        <h2 className="text-xl font-bold text-white">{title}</h2>
        <div className="mt-4 text-zinc-300">{children}</div>
        <div className="mt-6 flex gap-3">
          <button onClick={onClose} disabled={isLoading} className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-100 transition hover:border-zinc-600 disabled:opacity-60">
            Cancel
          </button>
          <button onClick={onConfirm} disabled={isLoading} className="flex-1 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60">
            {isLoading ? 'Processing...' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ModalState {
  type: 'user_suspend' | 'user_unblock' | 'user_ban' | 'user_warn' | 'business_approve' | 'business_reject' | 'business_revoke' | 'business_suspend' | 'business_terminate' | 'listing_hide' | 'listing_restore' | 'listing_delete' | 'verification_reject' | 'verification_revoke' | 'report_response' | null;
  userId?: string;
  businessId?: string;
  listingId?: string;
  verificationId?: string;
  reportId?: string;
  reporterId?: string;
  notes?: string;
}

function reviewInputForId(
  current: Record<string, { price: string; negotiable: boolean; reason: string }>,
  listingId: string
) {
  return current[listingId] || { price: '', negotiable: false, reason: '' };
}

export default function AdminPage() {
  const { loading: userLoading, isAdmin, adminLoading, user: authUser, showToast } = useUser();
  const [dashboard, setDashboard] = useState<AdminDashboardData>(emptyDashboard);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'users' | 'businesses' | 'requests' | 'listings' | 'guest-orders' | 'payments' | 'delivery' | 'service-delivery' | 'verifications' | 'reports' | 'communities'>('overview');
  const [modalState, setModalState] = useState<ModalState>({ type: null });
  const [modalNotes, setModalNotes] = useState('');
  const [modalTitle, setModalTitle] = useState('');
  const [modalMessage, setModalMessage] = useState('');
  const [communities, setCommunities] = useState<Community[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [selectedCommunityId, setSelectedCommunityId] = useState('');
  const [communityWorking, setCommunityWorking] = useState(false);
  const [communityForm, setCommunityForm] = useState({ name: '', description: '', category: 'Announcements', campus: DEFAULT_CAMPUS as Institution, postingMode: 'admin_only' as const });
  const [communityPostForm, setCommunityPostForm] = useState({ content: '', isPinned: false });
  const [communityMedia, setCommunityMedia] = useState<File[]>([]);
  const [communityCoverFile, setCommunityCoverFile] = useState<File | null>(null);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [auditEntries, setAuditEntries] = useState<Awaited<ReturnType<typeof getAdminAudit>>['data']>([]);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [listingReviewInputs, setListingReviewInputs] = useState<Record<string, { price: string; negotiable: boolean; reason: string }>>({});

  const contactsById = useMemo(() => {
    return new Map(dashboard.contacts.map((contact) => [contact.id, contact]));
  }, [dashboard.contacts]);
  const loadDashboard = useCallback(async () => {
    if (!isAdmin) return;

    setLoadingDashboard(true);
    const [data, communityData, auditData] = await Promise.all([
      getAdminDashboardData(),
      getCommunities(authUser?.id, undefined, true),
      getAdminAudit(20),
    ]);
    setDashboard(data);
    setAuditEntries(auditData.data);
    setAuditError(auditData.error);
    setCommunities(communityData.communities);
    const activeCommunities = communityData.communities.filter((community) => community.status === 'active');
    const nextSelectedId = activeCommunities.some((community) => community.id === selectedCommunityId)
      ? selectedCommunityId
      : activeCommunities[0]?.id || '';
    setSelectedCommunityId(nextSelectedId);
    setLoadingDashboard(false);
  }, [authUser?.id, isAdmin, selectedCommunityId]);

  useEffect(() => {
    if (!isAdmin) return;

    let isMounted = true;

    const loadInitialDashboard = async () => {
      const [data, communityData] = await Promise.all([
        getAdminDashboardData(),
        getCommunities(authUser?.id, undefined, true),
        ]);
      if (isMounted) {
        setDashboard(data);
        setCommunities(communityData.communities);
        const activeCommunities = communityData.communities.filter((community) => community.status === 'active');
        if (activeCommunities[0]) {
          setSelectedCommunityId((current) => activeCommunities.some((community) => community.id === current) ? current : activeCommunities[0].id);
        }
      }
    };

    loadInitialDashboard();

    return () => {
      isMounted = false;
    };
  }, [authUser?.id, isAdmin]);

  useEffect(() => {
    if (!isAdmin || !selectedCommunityId) return;

    let mounted = true;
    const loadPosts = async () => {
      const { posts, error } = await getCommunityPosts(selectedCommunityId, authUser?.id);
      if (!mounted) return;
      if (error) console.error('Admin community posts load failed:', error);
      setCommunityPosts(posts);
    };

    void loadPosts();
    return () => {
      mounted = false;
    };
  }, [authUser?.id, isAdmin, selectedCommunityId]);

  const runAction = async (id: string, action: () => Promise<{ error: string | null }>, successText: string) => {
    setWorkingId(id);
    setMessage(null);
    const { error } = await action();
    setWorkingId(null);

    if (error) {
      setMessage({ type: 'error', text: error });
      showToast({ type: 'error', message: error });
      return;
    }

    setMessage({ type: 'success', text: successText });
    showToast({ type: 'success', message: successText });
    await loadDashboard();
  };

  const reviewInputFor = (listing: AdminDashboardData['listings'][number]) => listingReviewInputs[listing.id] || {
    price: '',
    negotiable: Boolean(listing.negotiable),
    reason: listing.moderation_reason || '',
  };

  const updateListingReviewInput = (
    listingId: string,
    patch: Partial<{ price: string; negotiable: boolean; reason: string }>
  ) => {
    setListingReviewInputs((current) => ({
      ...current,
      [listingId]: { ...reviewInputForId(current, listingId), ...patch },
    }));
  };

  const openModal = (
    type: ModalState['type'],
    title: string,
    message: string,
    targetId?: string,
    targetType?: 'user' | 'business' | 'listing' | 'verification' | 'report'
  ) => {
    setModalState({
      type,
      ...(targetType === 'user' && { userId: targetId }),
      ...(targetType === 'business' && { businessId: targetId }),
      ...(targetType === 'listing' && { listingId: targetId }),
      ...(targetType === 'verification' && { verificationId: targetId }),
      ...(targetType === 'report' && { reportId: targetId }),
    });
    setModalTitle(title);
    setModalMessage(message);
    setModalNotes('');
  };

  const confirmAction = async () => {
    if (!authUser?.id || workingId !== null) return;
    setWorkingId('modal-action');
    setMessage(null);

    try {
      let error = null;

      switch (modalState.type) {
        case 'user_suspend':
          if (modalState.userId) {
            const result = await suspendUser(modalState.userId, authUser.id, modalNotes || 'Suspended by admin');
            error = result.error;
          }
          break;
        case 'user_unblock':
          if (modalState.userId) {
            const result = await unblockUser(modalState.userId, authUser.id, modalNotes || 'Unblocked by admin');
            error = result.error;
          }
          break;
        case 'user_ban':
          if (modalState.userId) {
            const result = await banUser(modalState.userId, authUser.id, modalNotes || 'Banned by admin');
            error = result.error;
          }
          break;
        case 'user_warn':
          if (modalState.userId) {
            const result = await warnUser(modalState.userId, authUser.id, 'Admin Warning', modalNotes || 'You have been warned by an admin.');
            error = result.error;
          }
          break;
        case 'business_approve':
          if (modalState.businessId) {
            const result = await approveBusiness(modalState.businessId, authUser.id);
            error = result.error;
          }
          break;
        case 'business_reject':
          if (modalState.businessId) {
            const result = await rejectBusiness(modalState.businessId, authUser.id, modalNotes || 'Does not meet verification requirements');
            error = result.error;
          }
          break;
        case 'business_revoke':
          if (modalState.businessId) {
            const result = await revokeBusiness(modalState.businessId, authUser.id, modalNotes || 'Verification revoked');
            error = result.error;
          }
          break;
        case 'business_suspend':
          if (modalState.businessId) {
            const result = await suspendBusiness(modalState.businessId, authUser.id, modalNotes || 'Suspended by admin');
            error = result.error;
          }
          break;
        case 'business_terminate':
          if (modalState.businessId) {
            const result = await terminateBusiness(modalState.businessId, authUser.id, modalNotes || 'Terminated by admin');
            error = result.error;
          }
          break;
        case 'listing_hide':
          if (modalState.listingId) {
            const result = await hideListing(modalState.listingId, authUser.id, modalNotes || 'Hidden by admin');
            error = result.error;
          }
          break;
        case 'listing_restore':
          if (modalState.listingId) {
            const result = await restoreListing(modalState.listingId, authUser.id);
            error = result.error;
          }
          break;
        case 'listing_delete':
          if (modalState.listingId) {
            const result = await deleteListingAsAdmin(modalState.listingId, authUser.id, modalNotes || 'Deleted by admin');
            error = result.error;
          }
          break;
        case 'verification_reject':
          if (modalState.verificationId && modalState.userId) {
            const result = await rejectVerification(modalState.verificationId, authUser.id, modalState.userId, modalNotes || 'Verification requirements not met');
            error = result.error;
          }
          break;
        case 'verification_revoke':
          if (modalState.userId) {
            const result = await revokeVerification(modalState.userId, authUser.id, modalNotes || 'Verification revoked');
            error = result.error;
          }
          break;
        case 'report_response':
          if (modalState.reporterId) {
            const result = await sendReportResponse(modalState.reporterId, authUser.id, modalNotes || 'Thank you for your report.');
            error = result.error;
          }
          break;
      }

      if (error) {
        // Keep the dialog and entered reason visible so the admin can retry
        // or correct the reason instead of having to reopen the action.
        setMessage({ type: 'error', text: error });
        showToast({ type: 'error', message: error });
        return;
      }

      setModalState({ type: null });
      setMessage({ type: 'success', text: 'Action completed successfully.' });
      showToast({ type: 'success', message: 'Action completed successfully.' });
      try {
        await loadDashboard();
      } catch (refreshError) {
        console.error('Admin action succeeded, but dashboard refresh failed:', refreshError);
        const refreshMessage = 'Action completed, but the dashboard could not refresh. Reload the page to see the latest state.';
        setMessage({ type: 'error', text: refreshMessage });
        showToast({ type: 'error', message: refreshMessage });
      }
    } catch (err) {
      console.error('Error in confirmAction:', err);
      setMessage({ type: 'error', text: 'The action failed unexpectedly. Your changes were not confirmed; retry or refresh the dashboard.' });
      showToast({ type: 'error', message: 'The action failed unexpectedly. Your changes were not confirmed; retry or refresh the dashboard.' });
    } finally {
      setWorkingId(null);
    }
  };

  const handleApproveListing = async (listingId: string) => {
    const listing = dashboard.listings.find((item) => item.id === listingId);
    const values = listingReviewInputs[listingId] || {
      price: '',
      negotiable: Boolean(listing?.negotiable),
      reason: listing?.moderation_reason || '',
    };
    const price = Number(values.price || '');
    if (!Number.isFinite(price) || price <= 0) {
      const text = 'Set the final public price before publishing.';
      setMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
      return;
    }
    if (!listing) {
      const text = 'This catalogue record could not be loaded. Refresh the dashboard and try again.';
      setMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
      return;
    }
    const isPhysicalProduct = listing.listing_type === 'PHYSICAL_PRODUCT';
    const hasRealPhoto = Array.isArray(listing.media_urls)
      && listing.media_urls.some((url) => typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://')));
    if (isPhysicalProduct && !hasRealPhoto) {
      const text = 'A physical product needs at least one real product photo before management can publish it.';
      setMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
      return;
    }
    if (isPhysicalProduct && (!listing.description || listing.description.trim().length < 40)) {
      const text = 'Add a useful product description with specifications, condition details and what the buyer should expect before publishing.';
      setMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
      return;
    }
    if (isPhysicalProduct && !['new', 'used', 'refurbished'].includes(String(listing.condition).toLowerCase())) {
      const text = 'Confirm whether the product is new, pre-owned or refurbished before publishing.';
      setMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
      return;
    }
    await runAction(
      listingId,
      () => approveListingSubmission(listingId, price, Boolean(values.negotiable)),
      'Listing approved and published.'
    );
  };

  const handleRejectListing = async (listingId: string) => {
    const listing = dashboard.listings.find((item) => item.id === listingId);
    const reason = listingReviewInputs[listingId]?.reason || listing?.moderation_reason || '';
    if (reason.trim().length < 4) {
      const text = 'Add a short reason before rejecting this submission.';
      setMessage({ type: 'error', text });
      showToast({ type: 'error', message: text });
      return;
    }
    await runAction(
      listingId,
      () => rejectListingSubmission(listingId, reason),
      'Submission rejected and kept off the marketplace.'
    );
  };

  const handleCommunityCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!authUser?.id) return;

    setCommunityWorking(true);
    const { community, error } = await createCommunity({
      adminId: authUser.id,
      adminEmail: authUser.email,
      name: communityForm.name,
      description: communityForm.description,
      category: communityForm.category,
      campus: communityForm.campus,
      postingMode: communityForm.postingMode,
    });

    if (error || !community) {
      setCommunityWorking(false);
      console.error('Community create failed:', error);
      setMessage({ type: 'error', text: error || 'Something went wrong. Try again.' });
      showToast({ type: 'error', message: error || 'Something went wrong. Try again.' });
      return;
    }

    let nextCommunity = community;
    if (communityCoverFile) {
      const { publicUrl, error: uploadError } = await uploadCommunityMedia(community.id, authUser.id, communityCoverFile);
      if (uploadError || !publicUrl) {
        console.error('Community cover upload failed:', uploadError);
        setCommunityWorking(false);
        setMessage({ type: 'error', text: 'Upload failed. Please retry.' });
        showToast({ type: 'error', message: 'Upload failed. Please retry.' });
        return;
      }

      const { error: coverError } = await updateCommunityCoverUrl(community.id, authUser.id, authUser.email, publicUrl);
      if (coverError) {
        console.error('Community cover save failed:', coverError);
      } else {
        nextCommunity = { ...community, cover_url: publicUrl };
      }
    }

    setCommunityWorking(false);
    setCommunities((current) => [nextCommunity, ...current]);
    setSelectedCommunityId(community.id);
    setCommunityForm({ name: '', description: '', category: 'Announcements', campus: DEFAULT_CAMPUS, postingMode: 'admin_only' });
    setCommunityCoverFile(null);
    setMessage({ type: 'success', text: 'Community created.' });
    showToast({ type: 'success', message: 'Community created.' });
  };

  const handleCommunityPostCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!authUser?.id || !selectedCommunityId) return;

    setCommunityWorking(true);
    const mediaUrls: string[] = [];

    for (const file of communityMedia) {
      const { publicUrl, error } = await uploadCommunityMedia(selectedCommunityId, authUser.id, file);
      if (error || !publicUrl) {
        console.error('Community media upload failed:', error);
        setCommunityWorking(false);
        setMessage({ type: 'error', text: 'Upload failed. Please retry.' });
        showToast({ type: 'error', message: 'Upload failed. Please retry.' });
        return;
      }
      mediaUrls.push(publicUrl);
    }

    const { post, error } = await createCommunityPost({
      communityId: selectedCommunityId,
      authorId: authUser.id,
      authorEmail: authUser.email,
      content: communityPostForm.content,
      mediaUrls,
      isPinned: communityPostForm.isPinned,
    });
    setCommunityWorking(false);

    if (error || !post) {
      console.error('Community post create failed:', error);
      setMessage({ type: 'error', text: error || 'Something went wrong. Try again.' });
      showToast({ type: 'error', message: error || 'Something went wrong. Try again.' });
      return;
    }

    setCommunityPosts((current) => [post, ...current]);
    setCommunityPostForm({ content: '', isPinned: false });
    setCommunityMedia([]);
    setMessage({ type: 'success', text: 'Community post published.' });
    showToast({ type: 'success', message: 'Community post published.' });
  };

  const runCommunityAction = async (action: () => Promise<{ error: string | null }>, successText: string) => {
    setCommunityWorking(true);
    const { error } = await action();
    setCommunityWorking(false);

    if (error) {
      setMessage({ type: 'error', text: error });
      showToast({ type: 'error', message: error });
      return;
    }

    setMessage({ type: 'success', text: successText });
    showToast({ type: 'success', message: successText });
    const { communities: refreshedCommunities } = await getCommunities(authUser?.id, undefined, true);
    setCommunities(refreshedCommunities);

    // A deleted selection must not leave the manager pointing at a stale ID.
    const activeCommunities = refreshedCommunities.filter((community) => community.status === 'active');
    const nextSelectedId = activeCommunities.some((community) => community.id === selectedCommunityId)
      ? selectedCommunityId
      : activeCommunities[0]?.id || '';
    setSelectedCommunityId(nextSelectedId);
    const { posts } = nextSelectedId
      ? await getCommunityPosts(nextSelectedId, authUser?.id)
      : { posts: [] as CommunityPost[] };
    setCommunityPosts(posts);
  };

  const handleAddAdmin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!authUser?.id) return;

    setWorkingId('add-admin');
    const { error } = await addAdminByEmail(authUser.id, newAdminEmail);
    setWorkingId(null);

    if (error) {
      setMessage({ type: 'error', text: error });
      showToast({ type: 'error', message: error });
      return;
    }

    setNewAdminEmail('');
    setMessage({ type: 'success', text: 'Admin added.' });
    showToast({ type: 'success', message: 'Admin added.' });
    await loadDashboard();
  };


  if (userLoading || adminLoading) {
    return (
      <div className="flex min-h-screen flex-col bg-black pb-24 text-white">
        <Header />
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:py-8">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-8 text-center text-zinc-400">Checking access...</div>
        </main>
        <BottomNav />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col bg-black pb-24 text-white">
        <Header />
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:py-8">
          <div className="rounded-2xl border border-red-900/70 bg-red-950/30 p-8 text-center">
            <h2 className="text-2xl font-bold text-red-100">Access denied.</h2>
            <p className="mt-2 text-sm text-red-200/80">This area is restricted to the CampusTrader admin account.</p>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-black pb-24 text-white">
      <Header />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:py-8">
        <header className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="mb-4">
              <Logo />
            </div>
            <p className="text-sm font-semibold uppercase tracking-wide text-blue-300">CampusTrader Admin</p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Moderation dashboard</h1>
            <p className="mt-2 text-sm text-zinc-400">Control users, businesses, listings, verification, and handle reports.</p>
          </div>
          <button
            onClick={loadDashboard}
            disabled={loadingDashboard}
            className="rounded-2xl border border-zinc-700 bg-zinc-900 px-5 py-3 text-sm font-semibold text-zinc-100 transition hover:border-blue-500 hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingDashboard ? 'Refreshing...' : 'Refresh'}
          </button>
        </header>

        {message && (
          <div
            className={`mb-6 rounded-2xl border p-4 ${
              message.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                : 'border-red-500/30 bg-red-500/10 text-red-100'
            }`}
          >
            <p className="font-medium">{message.text}</p>
          </div>
        )}

        {dashboard.errors.length > 0 && (
          <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
            <p className="font-semibold">Some admin data could not load.</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {dashboard.errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="mb-6 flex gap-2 overflow-x-auto border-b border-zinc-800 pb-0">
          {(['overview', 'users', 'businesses', 'requests', 'listings', 'guest-orders', 'payments', 'delivery', 'service-delivery', 'verifications', 'reports', 'communities'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-3 text-sm font-semibold transition ${
                tab === t ? 'border-b-2 border-blue-500 text-blue-300' : 'text-zinc-400 hover:text-zinc-300'
              }`}
            >
              {t === 'guest-orders' ? 'Guest orders' : t === 'payments' ? 'Escrow' : t === 'delivery' ? 'D-Delivery' : t === 'service-delivery' ? 'Service delivery' : t === 'requests' ? `Buyer requests (${dashboard.stats.openRequests})` : formatStatus(t)}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {tab === 'overview' && (
          <div className="space-y-8">
            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-bold">Platform stats</h2>
              </div>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-8">
                {[
                  ['Users', dashboard.stats.users],
                  ['Listings', dashboard.stats.listings],
                  ['Pending verification', dashboard.stats.pendingVerifications],
                  ['Reports', dashboard.stats.reports],
                  ['Complaints', dashboard.stats.complaints],
                  ['Active listings', dashboard.stats.activeListings],
                  ['Reported listings', dashboard.stats.reportedListings],
                  ['Businesses', dashboard.stats.businesses],
                  ['Open buyer requests', dashboard.stats.openRequests],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
                    <p className="text-2xl font-bold text-white">{value}</p>
                    <p className="mt-2 text-sm text-zinc-500">{label}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="grid gap-6 xl:grid-cols-2">
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-5">
                <h2 className="mb-4 text-xl font-bold">Latest users</h2>
                <div className="space-y-3">
                  {dashboard.users.length > 0 ? (
                    dashboard.users.slice(0, 5).map((profile) => (
                      <article key={profile.id} className="rounded-2xl border border-zinc-800 bg-black p-4">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">{profile.full_name || profile.email || profile.id}</p>
                            <p className="mt-1 truncate text-sm text-zinc-500">{profile.email || 'No email'}</p>
                          </div>
                          <div className="flex gap-2">
                            <StatusPill status={profile.verification_status || 'unverified'} />
                            {profile.role === 'admin' && <StatusPill status="admin" />}
                          </div>
                        </div>
                      </article>
                    ))
                  ) : (
                    <EmptyState text="No users found." />
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-5">
                <h2 className="mb-4 text-xl font-bold">Latest reports</h2>
                <div className="space-y-3">
                  {dashboard.reports.length > 0 ? (
                    dashboard.reports.slice(0, 5).map((report) => (
                      <article key={report.id} className="rounded-2xl border border-zinc-800 bg-black p-4">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-white">{report.reason || 'Report'}</p>
                            <p className="mt-1 truncate text-sm text-zinc-5">{formatStatus(report.target_type)}</p>
                          </div>
                          <StatusPill status={report.status} />
                        </div>
                      </article>
                    ))
                  ) : (
                    <EmptyState text="No reports found." />
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Users Tab */}
        {tab === 'users' && (
          <section className="space-y-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
              <div>
                <h2 className="text-xl font-bold">User management ({dashboard.users.length} users)</h2>
                <p className="mt-1 text-sm text-zinc-400">Add trusted admins and manage account status.</p>
              </div>
              <form onSubmit={handleAddAdmin} className="flex w-full gap-2 sm:max-w-md">
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(event) => setNewAdminEmail(event.target.value)}
                  placeholder="admin@email.com"
                  className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                  required
                />
                <button
                  disabled={workingId === 'add-admin'}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                >
                  {workingId === 'add-admin' ? 'Adding...' : 'Add admin'}
                </button>
              </form>
            </div>
            <div className="space-y-3">
              {dashboard.users.length > 0 ? (
                dashboard.users.map((user) => (
                  <article key={user.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-white">{user.full_name || user.email || user.id}</p>
                          <StatusPill status={user.verification_status || 'unverified'} />
                          {user.role === 'admin' && <StatusPill status="admin" />}
                        </div>
                        <p className="mt-2 text-sm text-zinc-400">{user.email}</p>
                        <p className="mt-1 text-xs text-zinc-600">{formatDate(user.created_at)}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={async () => {
                            setWorkingId(user.id);
                            const result = await adminSetUserRole(user.id, user.role === 'admin' ? 'user' : 'admin');
                            setWorkingId(null);
                            if (result.error) { showToast({ type: 'error', message: result.error }); return; }
                            showToast({ type: 'success', message: user.role === 'admin' ? 'Admin access removed.' : 'User promoted to admin.' });
                            await loadDashboard();
                          }}
                          disabled={workingId === user.id}
                          className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                        >
                          {workingId === user.id ? 'Saving...' : user.role === 'admin' ? 'Remove admin' : 'Make admin'}
                        </button>
                        <button
                          onClick={() => openModal('user_warn', 'Warn User', `Send a warning to ${user.full_name || user.email}?`, user.id, 'user')}
                          className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
                        >
                          Warn
                        </button>
                        <button
                          onClick={() => openModal('user_suspend', 'Suspend User', `Suspend ${user.full_name || user.email}?`, user.id, 'user')}
                          className="rounded-xl bg-orange-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-orange-700"
                        >
                          Suspend
                        </button>
                        <button
                          onClick={() => openModal('user_unblock', 'Unblock User', `Unblock ${user.full_name || user.email}?`, user.id, 'user')}
                          className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                        >
                          Unblock
                        </button>
                        <button
                          onClick={() => openModal('user_ban', 'Ban User', `Ban ${user.full_name || user.email} from the platform?`, user.id, 'user')}
                          className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
                        >
                          Ban
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              ) : (
                <EmptyState text="No users found." />
              )}
            </div>
          </section>
        )}

        {/* Businesses Tab */}
        {tab === 'businesses' && (
          <section className="space-y-6">
            <h2 className="text-xl font-bold">Business management ({dashboard.businesses.length} businesses)</h2>
            <div className="space-y-3">
              {dashboard.businesses.length > 0 ? (
                dashboard.businesses.map((business) => {
                  const ownerContact = contactsById.get(business.owner_id || business.user_id);
                  return (
                  <article key={business.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-white">{business.business_name}</p>
                          <StatusPill status={business.verification_status} />
                        </div>
                        <p className="mt-2 text-sm text-zinc-400">{business.category} · {business.location}</p>
                        <p className="mt-1 text-sm text-zinc-500">{business.description || 'No description'}</p>
                        <div className="mt-3 rounded-lg border border-zinc-800 bg-black/40 px-3 py-2 text-xs text-zinc-400">
                          <p>Owner: {ownerContact?.full_name || ownerContact?.email || business.owner_id || business.user_id || 'Not linked'}</p>
                          {ownerContact?.phone_number ? <p className="mt-1">Phone: <a href={`tel:${ownerContact.phone_number}`} className="font-semibold text-blue-300 underline">{ownerContact.phone_number}</a></p> : null}
                          {ownerContact?.email ? <p className="mt-1">Email: <a href={`mailto:${ownerContact.email}`} className="font-semibold text-blue-300 underline">{ownerContact.email}</a></p> : null}
                          {!ownerContact?.phone_number && !ownerContact?.email ? <p className="mt-1">Owner contact details are not available on this profile.</p> : null}
                        </div>
                        <p className="mt-1 text-xs text-zinc-600">{formatDate(business.created_at)}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {['unverified', 'pending'].includes(business.verification_status) && (
                          <>
                            <button
                              onClick={() => openModal('business_approve', 'Approve Business', `Approve "${business.business_name}"?`, business.id, 'business')}
                              className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => openModal('business_reject', 'Reject Business', `Reject "${business.business_name}"?`, business.id, 'business')}
                              className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {business.verification_status === 'verified' && (
                          <>
                            <button
                              onClick={() => openModal('business_revoke', 'Revoke Verification', `Revoke verification for "${business.business_name}"?`, business.id, 'business')}
                              className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
                            >
                              Revoke
                            </button>
                            <button
                              onClick={() => openModal('business_suspend', 'Suspend Business', `Suspend "${business.business_name}"?`, business.id, 'business')}
                              className="rounded-xl bg-orange-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-orange-700"
                            >
                              Suspend
                            </button>
                            <button
                              onClick={() => openModal('business_terminate', 'Terminate Business', `Terminate "${business.business_name}"?`, business.id, 'business')}
                              className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
                            >
                              Terminate
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                  );
                })
              ) : (
                <EmptyState text="No businesses found." />
              )}
            </div>
          </section>
        )}

        {/* Buyer Requests Tab */}
        {tab === 'requests' && (
          <section className="space-y-6">
            <div>
              <h2 className="text-xl font-bold">Buyer requests ({dashboard.itemRequests.length} open)</h2>
              <p className="mt-1 max-w-2xl text-sm text-zinc-400">These are people actively looking for products. Use their details to match demand with campus sellers and businesses.</p>
            </div>
            <div className="space-y-3">
              {dashboard.itemRequests.length > 0 ? dashboard.itemRequests.map((request) => {
                const requester = request.user_id ? contactsById.get(request.user_id) : null;
                const budget = request.min_price != null || request.max_price != null
                  ? request.min_price != null && request.max_price != null
                    ? `KSh ${Number(request.min_price).toLocaleString('en-KE')}–${Number(request.max_price).toLocaleString('en-KE')}`
                    : request.min_price != null
                      ? `From KSh ${Number(request.min_price).toLocaleString('en-KE')}`
                      : `Up to KSh ${Number(request.max_price).toLocaleString('en-KE')}`
                  : 'Budget not specified';
                return (
                  <article key={request.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-white">{request.title}</h3>
                          <StatusPill status={request.status} />
                          {request.category ? <span className="text-xs text-zinc-500">{request.category}</span> : null}
                        </div>
                        <p className="mt-2 text-sm leading-6 text-zinc-300">{request.description || 'No extra details supplied.'}</p>
                        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                          <span>{budget}</span>
                          {request.location ? <span>{request.location}</span> : null}
                          {request.campus ? <span>{request.campus}</span> : null}
                          <span>{request.interested_count || 0} interested</span>
                          <span>{formatDate(request.created_at)}</span>
                        </div>
                      </div>
                      <div className="min-w-0 rounded-xl border border-zinc-800 bg-black/40 p-3 text-xs text-zinc-400 lg:w-72">
                        <p className="font-semibold text-zinc-200">{requester?.full_name || requester?.email || 'Requester contact unavailable'}</p>
                        {requester?.phone_number ? (
                          <p className="mt-2">Phone: <a href={`tel:${requester.phone_number}`} className="font-semibold text-blue-300 underline">{requester.phone_number}</a></p>
                        ) : <p className="mt-2">No phone number on profile.</p>}
                        {requester?.email ? (
                          <p className="mt-1">Email: <a href={`mailto:${requester.email}`} className="font-semibold text-blue-300 underline">{requester.email}</a></p>
                        ) : <p className="mt-1">No email on profile.</p>}
                      </div>
                    </div>
                  </article>
                );
              }) : <EmptyState text="No open buyer requests." />}
            </div>
          </section>
        )}

        {/* Listings Tab */}
        {tab === 'listings' && (
          <section className="space-y-6">
            <div>
              <h2 className="text-xl font-bold">Product review & moderation ({dashboard.listings.length})</h2>
              <p className="mt-1 max-w-2xl text-sm text-zinc-400">Check the photos, description and condition. Set the price CampusTrader will publish and decide whether bargaining is allowed.</p>
              <p className="mt-2 text-xs font-semibold text-amber-300">{dashboard.listings.filter((listing) => listing.moderation_status === 'pending_review').length} submissions awaiting review</p>
            </div>
            <div className="space-y-3">
              {dashboard.listings.length > 0 ? (
                dashboard.listings.map((listing) => {
                  const reviewInput = reviewInputFor(listing);
                  const awaitingReview = listing.moderation_status === 'pending_review';
                  return (
                    <article key={listing.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-white">{listing.title}</p>
                            <StatusPill status={awaitingReview ? 'pending_review' : listing.status} />
                            {listing.category ? <span className="text-xs text-zinc-500">{listing.category}</span> : null}
                          </div>
                          <p className="mt-2 text-sm text-zinc-400">
                            {listing.condition || 'Condition not supplied'} · {listing.location || 'No location'}
                          </p>
                          <p className="mt-1 text-sm leading-6 text-zinc-300">{listing.description || 'No description supplied.'}</p>
                          <div className="mt-2 rounded-lg border border-zinc-800 bg-black/40 px-3 py-2 text-xs text-zinc-400">
                            <p>Submitted by: {contactsById.get(listing.seller_id)?.full_name || contactsById.get(listing.seller_id)?.email || listing.seller_id}</p>
                            {contactsById.get(listing.seller_id)?.phone_number ? <p className="mt-1">Phone: <a href={`tel:${contactsById.get(listing.seller_id)?.phone_number}`} className="font-semibold text-blue-300 underline">{contactsById.get(listing.seller_id)?.phone_number}</a></p> : null}
                            {contactsById.get(listing.seller_id)?.email ? <p className="mt-1">Email: <a href={`mailto:${contactsById.get(listing.seller_id)?.email}`} className="font-semibold text-blue-300 underline">{contactsById.get(listing.seller_id)?.email}</a></p> : null}
                            {!contactsById.get(listing.seller_id)?.phone_number && !contactsById.get(listing.seller_id)?.email ? <p className="mt-1">No contact details available on this profile.</p> : null}
                          </div>
                          {listing.media_urls?.length ? (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {listing.media_urls.map((url, index) => (
                                <a key={url} href={url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-blue-300 underline underline-offset-2">
                                  Open photo {index + 1}
                                </a>
                              ))}
                            </div>
                          ) : <p className="mt-2 text-xs text-amber-300">No product photos were submitted.</p>}
                          <p className="mt-2 text-xs text-zinc-600">{formatDate(listing.created_at)}</p>
                        </div>
                      </div>

                      {awaitingReview ? (
                        <div className="mt-4 grid gap-3 rounded-xl border border-amber-900/70 bg-amber-950/20 p-3 md:grid-cols-[1fr_auto]">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-amber-200">Seller&apos;s suggested price</p>
                            <p className="mt-1 text-sm font-semibold text-white">{listing.price != null && listing.price > 0 ? `KSh ${listing.price.toLocaleString('en-KE')}` : 'No suggestion supplied'}</p>
                            <p className="mt-1 text-xs text-zinc-400">Suggestion only. Set the final price below.</p>
                          </div>
                          <form
                            className="grid gap-3 md:col-span-2 md:grid-cols-[minmax(0,1fr)_auto]"
                            onSubmit={(event) => { event.preventDefault(); void handleApproveListing(listing.id); }}
                          >
                            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                              <label className="block text-xs font-semibold text-zinc-300">
                                Final public price (KSh)
                                <input
                                  type="number"
                                  min="1"
                                  step="1"
                                  required
                                  value={reviewInput.price}
                                  onChange={(event) => updateListingReviewInput(listing.id, { price: event.target.value })}
                                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-500"
                                  placeholder="Enter price"
                                />
                              </label>
                              <label className="flex items-center gap-2 self-end rounded-lg border border-zinc-700 px-3 py-2.5 text-xs font-semibold text-zinc-200">
                                <input
                                  type="checkbox"
                                  checked={reviewInput.negotiable}
                                  onChange={(event) => updateListingReviewInput(listing.id, { negotiable: event.target.checked })}
                                  className="h-4 w-4 rounded border-zinc-600 bg-zinc-900 text-blue-600"
                                />
                                Allow negotiation
                              </label>
                            </div>
                            <button type="submit" disabled={workingId !== null} className="self-end rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60">
                              {workingId === listing.id ? 'Publishing…' : 'Approve & publish'}
                            </button>
                          </form>
                          <div className="md:col-span-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                            <input
                              value={reviewInput.reason}
                              onChange={(event) => updateListingReviewInput(listing.id, { reason: event.target.value })}
                              placeholder="Reason for rejection (required when rejecting)"
                              className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs text-white outline-none focus:border-red-500"
                            />
                            <button type="button" disabled={workingId !== null} onClick={() => void handleRejectListing(listing.id)} className="rounded-lg border border-red-800 px-4 py-2.5 text-xs font-bold text-red-300 hover:bg-red-950/50 disabled:opacity-60">
                              {workingId === listing.id ? 'Saving…' : 'Reject submission'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          <p className="text-sm font-semibold text-zinc-300">
                            {listing.price != null && listing.price > 0 ? `KSh ${listing.price.toLocaleString('en-KE')}` : 'No public price'} · {listing.negotiable ? 'Negotiable' : 'Fixed price'}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {listing.status !== 'hidden' && (
                              <button onClick={() => openModal('listing_hide', 'Hide Listing', `Hide "${listing.title}"?`, listing.id, 'listing')} className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700">Hide</button>
                            )}
                            <button onClick={() => openModal('listing_delete', 'Remove Listing', `Remove "${listing.title}" from the marketplace?`, listing.id, 'listing')} className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700">Remove</button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })
              ) : (
                <EmptyState text="No listings or submissions found." />
              )}
            </div>
          </section>
        )}

        {/* Verifications Tab */}
        {tab === 'verifications' && (
          <section className="space-y-6">
            <h2 className="text-xl font-bold">Verification requests ({dashboard.verifications.length} pending)</h2>
            <div className="space-y-3">
              {dashboard.verifications.length > 0 ? (
                dashboard.verifications.map((request) => {
                  const requester = contactsById.get(request.user_id);
                  return (
                    <article key={request.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-white">{formatStatus(request.type || request.request_type)}</p>
                            <StatusPill status={request.status} />
                          </div>
                          <p className="mt-2 text-sm text-zinc-400">
                            Requester: {requester?.full_name || requester?.email || request.user_id}
                          </p>
                          {requester?.phone_number ? <p className="mt-1 text-xs text-zinc-400">Phone: <a href={`tel:${requester.phone_number}`} className="font-semibold text-blue-300 underline">{requester.phone_number}</a></p> : null}
                          {requester?.email ? <p className="mt-1 text-xs text-zinc-400">Email: <a href={`mailto:${requester.email}`} className="font-semibold text-blue-300 underline">{requester.email}</a></p> : null}
                          <p className="mt-1 text-sm text-zinc-500">Document: {request.document_name || 'No document'}</p>
                          {request.document_urls?.length ? (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {request.document_urls.map((url) => (
                                <a key={url} href={url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-blue-300 underline">
                                  View
                                </a>
                              ))}
                            </div>
                          ) : null}
                          <p className="mt-1 text-xs text-zinc-600">{formatDate(request.created_at)}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={async () => {
                              setWorkingId(request.id);
                              const result = await approveVerification(request.id, authUser!.id, request.user_id, request.business_id);
                              setWorkingId(null);
                              if (result.error) {
                                setMessage({ type: 'error', text: result.error });
                                showToast({ type: 'error', message: result.error });
                              } else {
                                setMessage({ type: 'success', text: 'Verification approved.' });
                                showToast({ type: 'success', message: 'Verification approved.' });
                                await loadDashboard();
                              }
                            }}
                            disabled={workingId === request.id}
                            className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => {
                              setModalState({ type: 'verification_reject', verificationId: request.id, userId: request.user_id });
                              setModalTitle('Reject Verification');
                              setModalMessage('Reject this verification request?');
                              setModalNotes('');
                            }}
                            className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
                          >
                            Reject
                          </button>
                          <button
                            onClick={() => {
                              setModalState({ type: 'verification_revoke', userId: request.user_id });
                              setModalTitle('Revoke Verification');
                              setModalMessage('Revoke verification for this user?');
                              setModalNotes('');
                            }}
                            className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
                          >
                            Revoke
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })
              ) : (
                <EmptyState text="No pending verification requests." />
              )}
            </div>

            <div className="space-y-3 border-t border-zinc-800 pt-6">
              <div>
                <h3 className="text-lg font-bold">Community requests ({dashboard.communityRequests.length} pending)</h3>
                <p className="mt-1 text-sm text-zinc-400">Review student-created communities before they become visible.</p>
              </div>
              {dashboard.communityRequests.length > 0 ? dashboard.communityRequests.map((request) => {
                const requester = request.created_by ? contactsById.get(request.created_by) : null;
                return (
                  <article key={request.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-white">{request.name}</p>
                          <StatusPill status={request.status} />
                        </div>
                        <p className="mt-1 text-sm text-zinc-400">{request.category} · {request.campus}</p>
                        <p className="mt-2 whitespace-pre-wrap text-sm text-zinc-300">{request.description}</p>
                        <p className="mt-2 text-xs text-zinc-500">Requested by {requester?.full_name || requester?.email || 'CampusTrader user'} · {formatDate(request.created_at)}</p>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          disabled={workingId === request.id}
                          onClick={() => runAction(request.id, () => updateCommunityStatus(request.id, authUser!.id, authUser!.email, 'active'), 'Community approved and published.')}
                          className="min-h-10 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={workingId === request.id}
                          onClick={() => runAction(request.id, () => updateCommunityStatus(request.id, authUser!.id, authUser!.email, 'rejected'), 'Community request rejected.')}
                          className="min-h-10 rounded-xl border border-red-800 bg-red-950/40 px-4 py-2 text-sm font-semibold text-red-200 disabled:opacity-60"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  </article>
                );
              }) : <EmptyState text="No pending community requests." />}
            </div>
          </section>
        )}

        {/* Reports Tab */}
        {tab === 'reports' && (
          <section className="space-y-6">
            <h2 className="text-xl font-bold">Reports ({dashboard.reports.length} total)</h2>
            <div className="space-y-3">
              {dashboard.reports.length > 0 ? (
                dashboard.reports.map((report) => (
                  <article key={report.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-white">{formatStatus(report.target_type)} Report</p>
                          <StatusPill status={report.status} />
                        </div>
                        <p className="mt-2 text-sm text-zinc-400">{report.reason || report.details || 'No reason provided'}</p>
                        <p className="mt-1 text-xs text-zinc-600">
                          Target: {report.target_id} · Reporter: {report.reporter_id ? contactsById.get(report.reporter_id)?.full_name || contactsById.get(report.reporter_id)?.email || report.reporter_id : 'Unknown'}
                        </p>
                        {report.reporter_id && contactsById.get(report.reporter_id)?.phone_number ? <p className="mt-1 text-xs text-zinc-400">Reporter phone: <a href={`tel:${contactsById.get(report.reporter_id)?.phone_number}`} className="text-blue-300 underline">{contactsById.get(report.reporter_id)?.phone_number}</a></p> : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={report.status}
                          onChange={(e) => {
                            const status = e.target.value as 'pending' | 'reviewed' | 'resolved';
                            runAction(
                              report.id,
                              () => updateReportStatus(report.id, status),
                              `Report marked as ${status}.`
                            );
                          }}
                          className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white outline-none transition focus:border-blue-500"
                        >
                          {reportStatuses.map((status) => (
                            <option key={status} value={status}>
                              {formatStatus(status)}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => {
                            setModalState({ type: 'report_response', reporterId: report.reporter_id ?? undefined });
                            setModalTitle('Send Response');
                            setModalMessage('Send a response to the reporter?');
                            setModalNotes('');
                          }}
                          className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                        >
                          Respond
                        </button>
                      </div>
                    </div>
                  </article>
                ))
              ) : (
                <EmptyState text="No reports found." />
              )}
            </div>
          </section>
        )}

        {/* Communities Tab */}
        {tab === 'communities' && (
          <section className="space-y-6">
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-xl font-bold">Communities</h2>
                <p className="mt-1 text-sm text-zinc-400">Official campus groups, posts, pins, and moderation.</p>
              </div>
              <select
                value={selectedCommunityId}
                onChange={(event) => setSelectedCommunityId(event.target.value)}
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white outline-none transition focus:border-blue-500"
              >
                {communities.filter((community) => community.status === 'active').map((community) => (
                  <option key={community.id} value={community.id}>
                    {community.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
              <div className="space-y-6">
                <form onSubmit={handleCommunityCreate} className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
                  <h3 className="font-bold text-white">Create official community</h3>
                  <input
                    value={communityForm.name}
                    onChange={(event) => setCommunityForm((current) => ({ ...current, name: event.target.value }))}
                    placeholder="Community name"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                  />
                  <input
                    value={communityForm.category}
                    onChange={(event) => setCommunityForm((current) => ({ ...current, category: event.target.value }))}
                    placeholder="Category"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                  />
                  <label className="block text-xs font-semibold text-zinc-300">
                    Campus
                    <select
                      value={communityForm.campus}
                      onChange={(event) => setCommunityForm((current) => ({ ...current, campus: event.target.value as Institution }))}
                      className="mt-1 w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                    >
                      {SUPPORTED_INSTITUTIONS.map((institution) => (
                        <option key={institution} value={institution}>{institutionLabel(institution)}</option>
                      ))}
                    </select>
                  </label>
                  <p className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs font-semibold text-zinc-300">
                    Only CampusTrader management can publish to this community.
                  </p>
                  <label className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-semibold text-zinc-100">
                    Cover image
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={(event) => setCommunityCoverFile(event.currentTarget.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                  {communityCoverFile ? <p className="text-xs text-zinc-500">{communityCoverFile.name}</p> : null}
                  <textarea
                    value={communityForm.description}
                    onChange={(event) => setCommunityForm((current) => ({ ...current, description: event.target.value }))}
                    rows={3}
                    placeholder="Description"
                    className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                  />
                  <button disabled={communityWorking} className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60">
                    {communityWorking ? 'Saving...' : 'Create community'}
                  </button>
                </form>

                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-zinc-300">Active communities ({communities.filter((community) => community.status === 'active').length})</h3>
                  {communities.filter((community) => community.status === 'active').map((community) => (
                    <article key={community.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">{community.name}</p>
                          <p className="mt-1 text-sm text-zinc-500">
                            {community.category} · {community.memberCount || 0} followers · Management-only posting
                          </p>
                        </div>
                        <StatusPill status={community.status} />
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedCommunityId(community.id)}
                          aria-pressed={selectedCommunityId === community.id}
                          className={`min-h-10 rounded-xl border px-4 py-2 text-sm font-semibold transition ${selectedCommunityId === community.id ? 'border-blue-500 bg-blue-600 text-white' : 'border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-blue-500'}`}
                        >
                          {selectedCommunityId === community.id ? 'Managing' : 'Manage'}
                        </button>
                        <button
                          type="button"
                          disabled={communityWorking}
                          onClick={() => {
                            const confirmed = window.confirm(
                              `Permanently delete “${community.name}” and all of its posts and memberships? This cannot be undone.`
                            );
                            if (!confirmed) return;
                            void runCommunityAction(
                              () => deleteCommunity(community.id, authUser!.id, authUser!.email),
                              'Community deleted.'
                            );
                          }}
                          className="rounded-xl border border-red-800 bg-red-950/50 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-900 disabled:opacity-60"
                        >
                          Delete
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </div>

              <div className="space-y-6">
                <form onSubmit={handleCommunityPostCreate} className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
                  <h3 className="font-bold text-white">Manage community posts</h3>
                  <p className="text-xs text-zinc-500">{communities.find((community) => community.id === selectedCommunityId)?.name || 'Select an active community'} · publish and moderate posts</p>
                  <textarea
                    value={communityPostForm.content}
                    onChange={(event) => setCommunityPostForm((current) => ({ ...current, content: event.target.value }))}
                    rows={4}
                    placeholder="Official post content"
                    className="w-full resize-none rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                  />
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <label className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-semibold text-zinc-100">
                      Upload media
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/jpg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                        onChange={(event) => setCommunityMedia(Array.from(event.currentTarget.files || []).slice(0, 4))}
                        className="hidden"
                      />
                    </label>
                    <label className="flex items-center gap-2 text-sm text-zinc-300">
                      <input
                        type="checkbox"
                        checked={communityPostForm.isPinned}
                        onChange={(event) => setCommunityPostForm((current) => ({ ...current, isPinned: event.target.checked }))}
                      />
                      Pin post
                    </label>
                  </div>
                  {communityMedia.length > 0 ? (
                    <p className="text-xs text-zinc-500">{communityMedia.length} media file(s) selected</p>
                  ) : null}
                  <button disabled={communityWorking || !selectedCommunityId} className="w-full rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60">
                    {communityWorking ? 'Publishing...' : 'Publish post'}
                  </button>
                </form>

                <div className="space-y-3">
                  {communityPosts.length > 0 ? (
                    communityPosts.map((post) => (
                      <article key={post.id} className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4">
                        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {post.is_pinned ? <StatusPill status="pinned" /> : null}
                              <StatusPill status={post.status} />
                              <span className="text-xs text-zinc-500">{formatDate(post.created_at)}</span>
                            </div>
                            <p className="mt-3 line-clamp-3 text-sm leading-6 text-zinc-300">{post.content || 'Media post'}</p>
                            <p className="mt-2 text-xs text-zinc-600">{post.comments?.length || 0} comments · {post.reactionCount || 0} reactions</p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              disabled={communityWorking}
                              onClick={() => runCommunityAction(
                                () => updateCommunityPostPin(post.id, authUser!.id, authUser!.email, !post.is_pinned),
                                post.is_pinned ? 'Post unpinned.' : 'Post pinned.'
                              )}
                              className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60"
                            >
                              {post.is_pinned ? 'Unpin' : 'Pin'}
                            </button>
                            <button
                              disabled={communityWorking}
                              onClick={() => runCommunityAction(
                                () => updateCommunityPostStatus(post.id, authUser!.id, authUser!.email, post.status === 'active' ? 'hidden' : 'active'),
                                post.status === 'active' ? 'Post hidden.' : 'Post restored.'
                              )}
                              className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
                            >
                              {post.status === 'active' ? 'Hide' : 'Restore'}
                            </button>
                          </div>
                        </div>
                      </article>
                    ))
                  ) : (
                    <EmptyState text="No posts found for this community." />
                  )}
                </div>
              </div>
            </div>
          </section>
        )}

        {tab === 'guest-orders' && <AdminGuestOrders />}

        {tab === 'payments' && <AdminTransactionDesk mode="escrow" />}

  {tab === 'delivery' && <AdminTransactionDesk mode="delivery" />}

  {tab === 'service-delivery' && <ManualDeliveryRequests />}

  {/* Backend audit data remains loaded for troubleshooting, but is intentionally not a visible admin navigation section. */}
  {false && (
    <section className="space-y-4">
  <div>
  <h2 className="text-xl font-bold">Admin audit</h2>
  <p className="mt-1 text-sm text-zinc-400">Recent administrative actions.</p>
  </div>
  {auditError ? <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200">{auditError}</p> : null}
  {auditEntries.length === 0 ? <EmptyState text="No recent admin actions." /> : (
    <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950">
      <div className="divide-y divide-zinc-800">
        {auditEntries.map((entry) => (
          <div key={entry.id} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-zinc-100">{formatStatus(entry.action_type)}</p>
              <p className="truncate text-xs text-zinc-500">{entry.target_type}{entry.reason ? ` · ${entry.reason}` : ''}</p>
            </div>
            <time className="shrink-0 text-xs text-zinc-500">{formatDate(entry.created_at)}</time>
          </div>
        ))}
      </div>
    </div>
  )}
  </section>
  )}
      </main>

      <ModalDialog isOpen={modalState.type !== null} title={modalTitle} onClose={() => setModalState({ type: null })} onConfirm={confirmAction} isLoading={workingId !== null}>
        <div className="space-y-4">
          <p className="text-sm text-zinc-300">{modalMessage}</p>
          {modalState.type && ['user_warn', 'user_suspend', 'business_reject', 'business_revoke', 'business_suspend', 'business_terminate', 'listing_hide', 'listing_delete', 'verification_reject', 'verification_revoke', 'report_response'].includes(modalState.type) && (
            <textarea
              placeholder="Add notes or message (optional)"
              value={modalNotes}
              onChange={(e) => setModalNotes(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-blue-500"
              rows={3}
            />
          )}
        </div>
      </ModalDialog>

      <BottomNav />
    </div>
  );
}

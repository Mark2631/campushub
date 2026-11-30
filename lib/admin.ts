import { supabase } from './supabase';
import { createAdminNotificationRecord } from './notifications';
import { ComplaintRecord, getComplaints, updateComplaintStatus } from './complaints';
import { cleanText, isMissingColumnError, isValidUuid } from './validation';

export interface AdminVerificationRequest {
  id: string;
  user_id: string;
  business_id?: string | null;
  request_type: string;
  type?: string | null;
  document_name?: string | null;
  document_urls?: string[] | null;
  admin_note?: string | null;
  status: string;
  created_at?: string;
}

export interface AdminBusiness {
  id: string;
  user_id: string;
  owner_id?: string | null;
  business_name: string;
  category: string;
  location: string;
  description: string | null;
  verification_status: string;
  created_at?: string;
}

export interface AdminListing {
  id: string;
  seller_id: string;
  title: string;
  description?: string | null;
  category?: string | null;
  condition?: string | null;
  price: number | null;
  negotiable?: boolean | null;
  status: string;
  moderation_status?: string | null;
  moderation_reason?: string | null;
  media_urls?: string[] | null;
  business_id?: string | null;
  listing_type?: string | null;
  location: string | null;
  created_at?: string;
}

export interface AdminReport {
  id: string;
  reporter_id?: string | null;
  target_type?: string | null;
  target_id?: string | null;
  reason?: string | null;
  details?: string | null;
  status: string;
  created_at?: string;
}

export interface AdminUser {
  id: string;
  email: string | null;
  full_name: string | null;
  phone_number?: string | null;
  verification_status: string | null;
  role: string | null;
  created_at?: string;
}

export interface PlatformStats {
  users: number;
  listings: number;
  businesses: number;
  reports: number;
  complaints: number;
  pendingVerifications: number;
  activeListings: number;
  reportedListings: number;
  pendingBusinesses: number;
  openRequests: number;
}

export interface AdminAuditEntry {
  id: string;
  action_type: string;
  target_type: string;
  target_id: string | null;
  reason: string | null;
  created_at: string;
}

export async function getAdminAudit(limit = 20) {
  const { data, error } = await supabase
    .from('admin_actions')
    .select('id, action_type, target_type, target_id, reason, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  return { data: (data || []) as AdminAuditEntry[], error: error?.message || null };
}

export interface AdminCommunityRequest {
  id: string;
  name: string;
  description: string;
  category: string;
  campus: string;
  status: string;
  created_by: string | null;
  created_at?: string;
}

export interface AdminItemRequest {
  id: string;
  user_id: string | null;
  title: string;
  description: string | null;
  category: string | null;
  min_price: number | null;
  max_price: number | null;
  location: string | null;
  interested_count: number;
  status: string;
  campus?: string | null;
  institution_id?: string | null;
  created_at?: string;
}

export interface AdminContact {
  id: string;
  full_name: string | null;
  email: string | null;
  phone_number: string | null;
}

export interface AdminDashboardData {
  verifications: AdminVerificationRequest[];
  communityRequests: AdminCommunityRequest[];
  itemRequests: AdminItemRequest[];
  contacts: AdminContact[];
  businesses: AdminBusiness[];
  listings: AdminListing[];
  users: AdminUser[];
  reports: AdminReport[];
  complaints: ComplaintRecord[];
  stats: PlatformStats;
  errors: string[];
}

async function safeSection<T>(
  label: string,
  fallback: T,
  query: () => PromiseLike<{ data: T | null; error: { message: string } | null }>
) {
  try {
    const { data, error } = await query();
    if (error) {
      console.error(`${label} error:`, error);
      return { data: fallback, error: `Could not load ${label}.` };
    }

    return { data: data ?? fallback, error: null };
  } catch (error) {
    console.error(`${label} error:`, error);
    return { data: fallback, error: `Could not load ${label}: ${String(error)}` };
  }
}

async function safeCount(label: string, query: () => PromiseLike<{ count: number | null; error: { message: string } | null }>) {
  try {
    const { count, error } = await query();
    if (error) {
      console.error(`${label} count error:`, error);
      return { count: 0, error: `Could not load ${label}.` };
    }

    return { count: count || 0, error: null };
  } catch (error) {
    console.error(`${label} count error:`, error);
    return { count: 0, error: `Could not load ${label}.` };
  }
}

function storagePathFromUrl(url: string) {
  const marker = '/storage/v1/object/';
  const markerIndex = url.indexOf(marker);
  if (markerIndex < 0) return url;
  const remainder = url.slice(markerIndex + marker.length).replace(/^sign\//, '').replace(/^public\//, '');
  const bucketPrefix = 'verification-media/';
  return remainder.startsWith(bucketPrefix) ? remainder.slice(bucketPrefix.length) : remainder;
}

async function signedVerificationUrls(urls: string[] | null | undefined) {
  if (!urls?.length) return [];
  const signedUrls = await Promise.all(urls.map(async (url) => {
    const { data, error } = await supabase.storage.from('verification-media').createSignedUrl(storagePathFromUrl(url), 3600);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  }));
  return signedUrls.filter((url): url is string => Boolean(url));
}

export async function adminSetUserRole(targetUserId: string, newRole: 'admin' | 'user') {
  if (!isValidUuid(targetUserId)) return { error: 'Invalid user.' };
  const { data, error } = await supabase.rpc('admin_set_user_role', { target_user_id: targetUserId, new_role: newRole });
  return { data, error: error?.message || null };
}

async function insertOptionalNotification(userId: string, type: string, title: string, body: string) {
  await createAdminNotificationRecord({ userId, type, title, body });
}

function idsAreValid(...ids: Array<string | null | undefined>) {
  return ids.every((id) => !id || isValidUuid(id));
}

function invalidAdminAction() {
  return { error: 'You do not have permission to do that.' };
}

async function assertCurrentUserIsAdmin(expectedAdminId?: string) {
  const { data: authData, error: authError } = await supabase.auth.getUser();
  const currentUser = authData.user;

  if (authError || !currentUser?.id || !currentUser.email) {
    if (authError) console.error('Admin auth check failed:', authError);
    return false;
  }

  if (expectedAdminId && currentUser.id !== expectedAdminId) {
    return false;
  }

  const { data, error } = await supabase
    .from('admins')
    .select('id')
    .eq('email', currentUser.email.toLowerCase())
    .maybeSingle();

  if (error) {
    console.error('Admin table check failed:', error);
    return false;
  }

  return Boolean(data);
}

export async function getAdminDashboardData(): Promise<AdminDashboardData> {
  const errors: string[] = [];

  const [
    verificationsResponse,
    communityRequestsResponse,
    businessesResponse,
    listingsResponse,
    usersResponse,
    reportsResponse,
    itemRequestsResponse,
    usersCount,
    listingsCount,
    businessesCount,
    reportsCount,
    complaintsCount,
    activeListingsCount,
    reportedListingsCount,
    openRequestsCount,
    complaintsResponse,
  ] = await Promise.all([
    safeSection('verification requests', [] as AdminVerificationRequest[], async () => {
      const fetchRequests = (includeRequestType: boolean, includeDocumentName: boolean) => {
        const columns = [
          'id',
          'user_id',
          'business_id',
          'type',
          ...(includeRequestType ? ['request_type'] : []),
          ...(includeDocumentName ? ['document_name'] : []),
          'document_urls',
          'admin_note',
          'status',
          'created_at',
        ].join(', ');
        return supabase.from('verification_requests').select(columns)
          .eq('status', 'pending')
          .order('created_at', { ascending: false });
      };

      let response = await fetchRequests(true, true);
      if (response.error && isMissingColumnError(response.error, 'verification_requests', 'request_type')) {
        response = await fetchRequests(false, true) as typeof response;
      }
      if (response.error && isMissingColumnError(response.error, 'verification_requests', 'document_name')) {
        response = await fetchRequests(false, false) as typeof response;
      }
      const rows = (response.data || []) as unknown as Array<Record<string, unknown>>;
      const requests = rows.map((row) => ({
        id: String(row.id || ''),
        user_id: String(row.user_id || ''),
        business_id: typeof row.business_id === 'string' ? row.business_id : null,
        type: typeof row.type === 'string' ? row.type : null,
        request_type: typeof row.request_type === 'string'
          ? row.request_type
          : typeof row.type === 'string' ? row.type : 'identity',
        document_name: typeof row.document_name === 'string' ? row.document_name : null,
        document_urls: Array.isArray(row.document_urls) ? row.document_urls.filter((url): url is string => typeof url === 'string') : [],
        admin_note: typeof row.admin_note === 'string' ? row.admin_note : null,
        status: String(row.status || 'pending'),
        created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
      })) satisfies AdminVerificationRequest[];
      const withSignedUrls = await Promise.all(requests.map(async (request) => ({
        ...request,
        document_urls: await signedVerificationUrls(request.document_urls),
      })));
      return { data: withSignedUrls, error: response.error };
    }),
    safeSection('community requests', [] as AdminCommunityRequest[], async () => {
      const fetchRequests = (includeCreator: boolean) => supabase
        .from('communities')
        .select(includeCreator
          ? 'id, name, description, category, campus, status, created_by, created_at'
          : 'id, name, description, category, campus, status, created_at')
        .eq('status', 'pending')
        .eq('is_official', false)
        .order('created_at', { ascending: false })
        .limit(50);
      let response = await fetchRequests(true);
      if (response.error && isMissingColumnError(response.error, 'communities', 'created_by')) {
        response = await fetchRequests(false) as typeof response;
      }
      const rows = (response.data || []) as unknown as Array<Record<string, unknown>>;
      return {
        data: rows.map((row) => ({
          id: String(row.id || ''),
          name: String(row.name || 'Untitled community'),
          description: String(row.description || ''),
          category: typeof row.category === 'string' ? row.category : 'General',
          campus: typeof row.campus === 'string' ? row.campus : '',
          status: String(row.status || 'pending'),
          created_by: typeof row.created_by === 'string' ? row.created_by : null,
          created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
        })) as AdminCommunityRequest[],
        error: response.error,
      };
    }),
    safeSection('businesses', [] as AdminBusiness[], async () => {
      const fetchBusinesses = (includeOwnerId: boolean, includeUserId: boolean) => {
        const columns = [
          'id',
          ...(includeOwnerId ? ['owner_id'] : []),
          ...(includeUserId ? ['user_id'] : []),
          'business_name',
          'category',
          'location',
          'description',
          'verification_status',
          'created_at',
        ].join(', ');
        return supabase.from('businesses').select(columns)
          .order('created_at', { ascending: false })
          .limit(100);
      };
      let includeOwnerId = true;
      let includeUserId = true;
      let response = await fetchBusinesses(includeOwnerId, includeUserId);
      if (response.error && isMissingColumnError(response.error, 'businesses', 'owner_id')) {
        includeOwnerId = false;
        response = await fetchBusinesses(includeOwnerId, includeUserId) as typeof response;
      }
      if (response.error && isMissingColumnError(response.error, 'businesses', 'user_id')) {
        includeUserId = false;
        response = await fetchBusinesses(includeOwnerId, includeUserId) as typeof response;
      }
      const rows = (response.data || []) as unknown as Array<Record<string, unknown>>;
      return {
        data: rows.map((row) => {
          const ownerId = typeof row.owner_id === 'string' ? row.owner_id : null;
          const userId = typeof row.user_id === 'string' ? row.user_id : ownerId;
          return {
            id: String(row.id || ''),
            owner_id: ownerId || userId,
            user_id: userId || ownerId || '',
            business_name: String(row.business_name || 'Unnamed business'),
            category: typeof row.category === 'string' ? row.category : '',
            location: typeof row.location === 'string' ? row.location : '',
            description: typeof row.description === 'string' ? row.description : null,
            verification_status: typeof row.verification_status === 'string' ? row.verification_status : 'unverified',
            created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
          };
        }) as AdminBusiness[],
        error: response.error,
      };
    }),
    safeSection('listings', [] as AdminListing[], async () => {
      const fetchListings = (includeModerationReason: boolean, includeModerationStatus: boolean) => {
        const columns = [
          'id',
          'seller_id',
          'title',
          'description',
          'category',
          'listing_type',
          'condition',
          'price',
          'negotiable',
          'status',
          ...(includeModerationStatus ? ['moderation_status'] : []),
          ...(includeModerationReason ? ['moderation_reason'] : []),
          'media_urls',
          'business_id',
          'location',
          'created_at',
        ].join(', ');
        const query = supabase.from('listings').select(columns);
        return (includeModerationStatus
          ? query.or('status.in.(active,reported),moderation_status.eq.pending_review')
          : query.in('status', ['active', 'reported']))
          .order('created_at', { ascending: false })
          .limit(100);
      };
      let response = await fetchListings(true, true);
      if (response.error && isMissingColumnError(response.error, 'listings', 'moderation_reason')) {
        response = await fetchListings(false, true) as typeof response;
      }
      if (response.error && isMissingColumnError(response.error, 'listings', 'moderation_status')) {
        response = await fetchListings(false, false) as typeof response;
      }
      return { data: (response.data || []) as unknown as AdminListing[], error: response.error };
    }),
    safeSection('users', [] as AdminUser[], async () => {
      const fetchUsers = (includePhone: boolean) => supabase
        .from('profiles')
        .select(includePhone
          ? 'id, email, full_name, phone_number, verification_status, role, created_at'
          : 'id, email, full_name, verification_status, role, created_at')
        .order('created_at', { ascending: false })
        .limit(100);
      let response = await fetchUsers(true);
      if (response.error && isMissingColumnError(response.error, 'profiles', 'phone_number')) {
        response = await fetchUsers(false) as typeof response;
      }
      const rows = (response.data || []) as unknown as Array<Record<string, unknown>>;
      return {
        data: rows.map((row) => ({
          id: String(row.id || ''),
          email: typeof row.email === 'string' ? row.email : null,
          full_name: typeof row.full_name === 'string' ? row.full_name : null,
          phone_number: typeof row.phone_number === 'string' ? row.phone_number : null,
          verification_status: typeof row.verification_status === 'string' ? row.verification_status : null,
          role: typeof row.role === 'string' ? row.role : null,
          created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
        })) as AdminUser[],
        error: response.error,
      };
    }),
    safeSection('reports', [] as AdminReport[], async () => {
      const fetchReports = (includeDetails: boolean) => supabase
        .from('reports')
        .select(includeDetails
          ? 'id, reporter_id, target_type, target_id, reason, details, status, created_at'
          : 'id, reporter_id, target_type, target_id, reason, status, created_at')
        .order('created_at', { ascending: false })
        .limit(100);
      let response = await fetchReports(true);
      if (response.error && isMissingColumnError(response.error, 'reports', 'details')) {
        response = await fetchReports(false) as typeof response;
      }
      const rows = (response.data || []) as unknown as Array<Record<string, unknown>>;
      return {
        data: rows.map((row) => ({
          id: String(row.id || ''),
          reporter_id: typeof row.reporter_id === 'string' ? row.reporter_id : null,
          target_type: typeof row.target_type === 'string' ? row.target_type : null,
          target_id: typeof row.target_id === 'string' ? row.target_id : null,
          reason: typeof row.reason === 'string' ? row.reason : null,
          details: typeof row.details === 'string' ? row.details : null,
          status: String(row.status || 'pending'),
          created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
        })) as AdminReport[],
        error: response.error,
      };
    }),
    safeSection('buyer item requests', [] as AdminItemRequest[], async () => {
      const fetchItemRequests = (includeInterest: boolean, includeCampus: boolean, includeInstitution: boolean) => {
        const columns = [
          'id', 'user_id', 'title', 'description', 'category', 'min_price', 'max_price',
          'location', ...(includeInterest ? ['interested_count'] : []), 'status',
          ...(includeCampus ? ['campus'] : []),
          ...(includeInstitution ? ['institution_id'] : []),
          'created_at',
        ].join(', ');
        return supabase.from('item_requests').select(columns)
          .eq('status', 'open')
          .order('created_at', { ascending: false })
          .limit(100);
      };
      let includeInterest = true;
      let includeCampus = true;
      let includeInstitution = true;
      let response = await fetchItemRequests(includeInterest, includeCampus, includeInstitution);
      if (response.error && isMissingColumnError(response.error, 'item_requests', 'interested_count')) {
        includeInterest = false;
        response = await fetchItemRequests(includeInterest, includeCampus, includeInstitution) as typeof response;
      }
      if (response.error && isMissingColumnError(response.error, 'item_requests', 'campus')) {
        includeCampus = false;
        response = await fetchItemRequests(includeInterest, includeCampus, includeInstitution) as typeof response;
      }
      if (response.error && isMissingColumnError(response.error, 'item_requests', 'institution_id')) {
        includeInstitution = false;
        response = await fetchItemRequests(includeInterest, includeCampus, includeInstitution) as typeof response;
      }
      const rows = (response.data || []) as unknown as Array<Record<string, unknown>>;
      return {
        data: rows.map((row) => ({
          id: String(row.id || ''),
          user_id: typeof row.user_id === 'string' ? row.user_id : null,
          title: String(row.title || 'Untitled request'),
          description: typeof row.description === 'string' ? row.description : null,
          category: typeof row.category === 'string' ? row.category : null,
          min_price: row.min_price == null ? null : Number(row.min_price),
          max_price: row.max_price == null ? null : Number(row.max_price),
          location: typeof row.location === 'string' ? row.location : null,
          interested_count: typeof row.interested_count === 'number' ? row.interested_count : 0,
          status: String(row.status || 'open'),
          campus: typeof row.campus === 'string' ? row.campus : null,
          institution_id: typeof row.institution_id === 'string' ? row.institution_id : null,
          created_at: typeof row.created_at === 'string' ? row.created_at : undefined,
        })) as AdminItemRequest[],
        error: response.error,
      };
    }),
    safeCount('users', () => supabase.from('profiles').select('id', { count: 'exact', head: true })),
    safeCount('listings', () => supabase.from('listings').select('id', { count: 'exact', head: true })),
    safeCount('businesses', () => supabase.from('businesses').select('id', { count: 'exact', head: true })),
    safeCount('reports', () => supabase.from('reports').select('id', { count: 'exact', head: true })),
    safeCount('complaints', () => supabase.from('complaints').select('id', { count: 'exact', head: true })),
    safeCount('active listings', () => supabase.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'active')),
    safeCount('reported listings', () => supabase.from('listings').select('id', { count: 'exact', head: true }).eq('status', 'reported')),
    safeCount('open item requests', () => supabase.from('item_requests').select('id', { count: 'exact', head: true }).eq('status', 'open')),
    getComplaints().catch((error) => {
      console.error('Complaints error:', error);
      return { complaints: [] as ComplaintRecord[], error: 'Could not load complaints.' };
    }),
  ]);

  const contactIds = Array.from(new Set([
    ...verificationsResponse.data.map((row) => row.user_id),
    ...businessesResponse.data.map((row) => row.owner_id || row.user_id),
    ...listingsResponse.data.map((row) => row.seller_id),
    ...usersResponse.data.map((row) => row.id),
    ...reportsResponse.data.map((row) => row.reporter_id || ''),
    ...itemRequestsResponse.data.map((row) => row.user_id || ''),
  ])).filter((id): id is string => isValidUuid(id));

  const contactsResponse = await safeSection('contact details', [] as AdminContact[], async () => {
    if (contactIds.length === 0) return { data: [] as AdminContact[], error: null };
    const fetchContacts = (includePhone: boolean) => supabase
      .from('profiles')
      .select(includePhone ? 'id, full_name, email, phone_number' : 'id, full_name, email')
      .in('id', contactIds)
      .limit(1000);
    let response = await fetchContacts(true);
    if (response.error && isMissingColumnError(response.error, 'profiles', 'phone_number')) {
      response = await fetchContacts(false) as typeof response;
    }
    const rows = (response.data || []) as unknown as Array<Record<string, unknown>>;
    return {
      data: rows.map((row) => ({
        id: String(row.id || ''),
        full_name: typeof row.full_name === 'string' ? row.full_name : null,
        email: typeof row.email === 'string' ? row.email : null,
        phone_number: typeof row.phone_number === 'string' ? row.phone_number : null,
      })) as AdminContact[],
      error: response.error,
    };
  });

  [
    verificationsResponse.error,
    communityRequestsResponse.error,
    businessesResponse.error,
    listingsResponse.error,
    usersResponse.error,
    reportsResponse.error,
    itemRequestsResponse.error,
    contactsResponse.error,
    usersCount.error,
    listingsCount.error,
    businessesCount.error,
    reportsCount.error,
    complaintsCount.error,
    activeListingsCount.error,
    reportedListingsCount.error,
    openRequestsCount.error,
    complaintsResponse.error ? 'Could not load complaints.' : null,
  ].forEach((message) => {
    if (message) errors.push(message);
  });

  return {
    verifications: verificationsResponse.data,
    communityRequests: communityRequestsResponse.data,
    itemRequests: itemRequestsResponse.data,
    contacts: contactsResponse.data,
    businesses: businessesResponse.data,
    listings: listingsResponse.data,
    users: usersResponse.data,
    reports: reportsResponse.data,
    complaints: complaintsResponse.complaints,
    stats: {
      users: usersCount.count,
      listings: listingsCount.count,
      businesses: businessesCount.count,
      reports: reportsCount.count,
      complaints: complaintsCount.count,
      pendingVerifications: verificationsResponse.data.length,
      activeListings: activeListingsCount.count,
      reportedListings: reportedListingsCount.count,
      pendingBusinesses: businessesResponse.data.filter((business) => ['unverified', 'pending'].includes(business.verification_status)).length,
      openRequests: openRequestsCount.count,
    },
    errors,
  };
}

export async function setUserVerificationStatus(request: AdminVerificationRequest, status: 'verified' | 'rejected') {
  if (!idsAreValid(request.id, request.user_id)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin())) return invalidAdminAction();

  const requestStatus = status === 'verified' ? 'verified' : 'rejected';

  const [{ error: profileError }, { error: requestError }] = await Promise.all([
    supabase
      .from('profiles')
      .update(status === 'verified' ? { verification_status: status, badge_type: 'blue' } : { verification_status: status })
      .eq('id', request.user_id),
    supabase
      .from('verification_requests')
      .update({ status: requestStatus })
      .eq('id', request.id),
  ]);

  if (profileError || requestError) {
    console.error('Error updating user verification:', { profileError, requestError, request });
    return invalidAdminAction();
  }

  return { error: null };
}

export async function setBusinessVerificationStatus(businessId: string, status: 'verified' | 'rejected') {
  if (!isValidUuid(businessId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin())) return invalidAdminAction();

  const { error } = await supabase
    .from('businesses')
    .update(status === 'verified' ? { verification_status: status, badge_type: 'gold' } : { verification_status: status })
    .eq('id', businessId);

  if (error) console.error('Error updating business verification:', error);
  return { error: error ? 'Something went wrong. Try again.' : null };
}

export async function updateListingStatus(listingId: string, status: 'hidden' | 'reported') {
  if (!isValidUuid(listingId)) return invalidAdminAction();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user?.id) return invalidAdminAction();

  return runAdminListingAction(
    listingId,
    authData.user.id,
    status === 'hidden' ? 'hide' : 'report',
    `Marked as ${status} by admin`
  );
}

export async function deleteListing(listingId: string) {
  if (!isValidUuid(listingId)) return invalidAdminAction();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user?.id) return invalidAdminAction();

  return runAdminListingAction(listingId, authData.user.id, 'delete', 'Deleted by admin');
}

export async function updateReportStatus(reportId: string, status: 'pending' | 'reviewed' | 'resolved') {
  if (!isValidUuid(reportId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin())) return invalidAdminAction();

  const { error } = await supabase
    .from('reports')
    .update({ status })
    .eq('id', reportId);

  if (error) console.error('Error updating report status:', error);
  return { error: error ? 'Something went wrong. Try again.' : null };
}

// ============================================================================
// USER MANAGEMENT
// ============================================================================

export interface AdminUserDetail extends AdminUser {
  account_status?: string | null;
  admin_warnings_count?: number | null;
  last_admin_warning?: string | null;
}

export async function getUserDetails(userId: string) {
  if (!isValidUuid(userId)) {
    return { user: null, error: 'Something went wrong. Try again.' };
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, verification_status, badge_type, role, account_status, admin_warnings_count, last_admin_warning, created_at')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching user details:', error);
    return { user: null, error: 'Something went wrong. Try again.' };
  }

  return { user: (data || null) as AdminUserDetail | null, error: null };
}

export async function suspendUser(userId: string, adminId: string, reason: string) {
  if (!idsAreValid(userId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const [{ error: profileError }, { error: auditError }] = await Promise.all([
    supabase.from('profiles').update({ account_status: 'suspended' }).eq('id', userId),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'user_suspend',
      target_type: 'user',
      target_id: userId,
      reason,
    }),
  ]);

  if (profileError || auditError) {
    console.error('Error suspending user:', { profileError, auditError });
    return invalidAdminAction();
  }

  return { error: null };
}

export async function unblockUser(userId: string, adminId: string, reason: string) {
  if (!idsAreValid(userId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const [{ error: profileError }, { error: auditError }] = await Promise.all([
    supabase.from('profiles').update({ account_status: 'active' }).eq('id', userId),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'user_unblock',
      target_type: 'user',
      target_id: userId,
      reason,
    }),
  ]);

  if (profileError || auditError) {
    console.error('Error unblocking user:', { profileError, auditError });
    return invalidAdminAction();
  }

  return { error: null };
}

export async function banUser(userId: string, adminId: string, reason: string) {
  if (!idsAreValid(userId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const [{ error: profileError }, { error: auditError }] = await Promise.all([
    supabase.from('profiles').update({ account_status: 'banned' }).eq('id', userId),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'user_ban',
      target_type: 'user',
      target_id: userId,
      reason,
    }),
  ]);

  if (profileError || auditError) {
    console.error('Error banning user:', { profileError, auditError });
    return invalidAdminAction();
  }

  return { error: null };
}

export async function warnUser(userId: string, adminId: string, title: string, message: string) {
  if (!idsAreValid(userId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const now = new Date().toISOString();
  const [{ error: profileError }, { error: noticeError }] = await Promise.all([
    supabase
      .from('profiles')
      .update({
        admin_warnings_count: supabase.rpc('increment_warning_count', { user_id: userId }),
        last_admin_warning: now,
      })
      .eq('id', userId),
    supabase.from('admin_notices').insert({
      user_id: userId,
      admin_id: adminId,
      notice_type: 'warning',
      title,
      message,
    }),
  ]);

  if (profileError || noticeError) {
    console.error('Error warning user:', { profileError, noticeError });
    return invalidAdminAction();
  }

  return { error: null };
}

// ============================================================================
// BUSINESS MANAGEMENT
// ============================================================================

export interface AdminBusinessDetail extends AdminBusiness {
  status?: string | null;
}

export async function getBusinessDetails(businessId: string) {
  if (!isValidUuid(businessId)) {
    return { business: null, error: 'Something went wrong. Try again.' };
  }

  const { data, error } = await supabase
    .from('businesses')
    .select('id, owner_id, user_id, business_name, category, location, description, verification_status, badge_type, status, created_at')
    .eq('id', businessId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching business details:', error);
    return { business: null, error: 'Something went wrong. Try again.' };
  }

  return { business: (data || null) as AdminBusinessDetail | null, error: null };
}

export async function approveBusiness(businessId: string, adminId: string) {
  if (!idsAreValid(businessId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const [{ error: bizError }, { error: auditError }] = await Promise.all([
    supabase
      .from('businesses')
      .update({ verification_status: 'verified', badge_type: 'gold', status: 'active' })
      .eq('id', businessId),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'business_approve',
      target_type: 'business',
      target_id: businessId,
    }),
  ]);

  if (bizError || auditError) {
    console.error('Error approving business:', { bizError, auditError });
    return invalidAdminAction();
  }

  return { error: null };
}

export async function rejectBusiness(businessId: string, adminId: string, reason: string) {
  if (!idsAreValid(businessId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const business = await getBusinessDetails(businessId);

  const [{ error: bizError }, { error: noticeError }, { error: auditError }] = await Promise.all([
    supabase
      .from('businesses')
      .update({ verification_status: 'rejected', status: 'active' })
      .eq('id', businessId),
    business.business?.owner_id
      ? supabase.from('admin_notices').insert({
          user_id: business.business.owner_id,
          admin_id: adminId,
          notice_type: 'business_rejected',
          title: 'Business Verification Rejected',
          message: `Your business "${business.business.business_name}" verification was rejected. Reason: ${reason}`,
          related_id: businessId,
        })
      : Promise.resolve({ error: null }),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'business_reject',
      target_type: 'business',
      target_id: businessId,
      reason,
    }),
  ]);

  if (bizError || noticeError || auditError) {
    console.error('Error rejecting business:', { bizError, noticeError, auditError });
    return invalidAdminAction();
  }

  return { error: null };
}

export async function revokeBusiness(businessId: string, adminId: string, reason: string) {
  if (!idsAreValid(businessId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const [{ error: bizError }, { error: auditError }] = await Promise.all([
    supabase
      .from('businesses')
      .update({ verification_status: 'unverified', badge_type: 'none' })
      .eq('id', businessId),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'business_revoke',
      target_type: 'business',
      target_id: businessId,
      reason,
    }),
  ]);

  if (bizError || auditError) {
    console.error('Error revoking business:', { bizError, auditError });
    return invalidAdminAction();
  }

  return { error: null };
}

export async function suspendBusiness(businessId: string, adminId: string, reason: string) {
  if (!idsAreValid(businessId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const [{ error: bizError }, { error: auditError }] = await Promise.all([
    supabase.from('businesses').update({ status: 'suspended' }).eq('id', businessId),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'business_suspend',
      target_type: 'business',
      target_id: businessId,
      reason,
    }),
  ]);

  if (bizError || auditError) {
    console.error('Error suspending business:', { bizError, auditError });
    return invalidAdminAction();
  }

  return { error: null };
}

export async function terminateBusiness(businessId: string, adminId: string, reason: string) {
  if (!idsAreValid(businessId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const [{ error: bizError }, { error: auditError }] = await Promise.all([
    supabase.from('businesses').update({ status: 'terminated' }).eq('id', businessId),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'business_terminate',
      target_type: 'business',
      target_id: businessId,
      reason,
    }),
  ]);

  if (bizError || auditError) {
    console.error('Error terminating business:', { bizError, auditError });
    return invalidAdminAction();
  }

  return { error: null };
}

// ============================================================================
// LISTING MODERATION
// ============================================================================

type AdminListingAction = 'hide' | 'restore' | 'delete' | 'report';

async function runAdminListingAction(
  listingId: string,
  adminId: string,
  action: AdminListingAction,
  reason?: string
): Promise<{ error: string | null }> {
  if (!idsAreValid(listingId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  try {
    const { data, error } = await supabase.rpc('admin_moderate_listing', {
      p_listing_id: listingId,
      p_action: action,
      p_reason: reason || null,
    });

    if (error) {
      console.error(`Admin listing ${action} failed:`, {
        code: error.code,
        message: error.message,
        listingId,
      });

      if (error.code === '42501') return invalidAdminAction();
      if (error.code === 'P0002') {
        return { error: 'This listing no longer exists. Refresh the admin dashboard and try again.' };
      }
      return {
        error: action === 'delete'
          ? 'Could not delete this listing. Please retry.'
          : action === 'hide'
            ? 'Could not hide this listing. Please retry.'
            : action === 'restore'
              ? 'Could not restore this listing. Please retry.'
              : 'Could not mark this listing as reported. Please retry.',
      };
    }

    if (data !== listingId) {
      return { error: 'The listing was not changed. Refresh the admin dashboard and try again.' };
    }

    return { error: null };
  } catch (err) {
    console.error(`Unexpected admin listing ${action} failure:`, err);
    return { error: 'The listing action failed unexpectedly. Please retry.' };
  }
}

export async function hideListing(listingId: string, adminId: string, reason: string) {
  return runAdminListingAction(listingId, adminId, 'hide', reason);
}

export async function restoreListing(listingId: string, adminId: string) {
  return runAdminListingAction(listingId, adminId, 'restore');
}

export async function deleteListingAsAdmin(listingId: string, adminId: string, reason: string) {
  return runAdminListingAction(listingId, adminId, 'delete', reason);
}

// ============================================================================
// VERIFICATION MODERATION
// ============================================================================

export async function approveVerification(verificationId: string, adminId: string, userId: string, businessId?: string | null, addBadge = true) {
  if (!idsAreValid(verificationId, adminId, userId, businessId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const [{ error: verifyError }, { error: profileError }, businessResult] = await Promise.all([
    supabase
      .from('verification_requests')
      .update({
        status: 'verified',
        reviewed_by: adminId,
        reviewed_at: new Date().toISOString(),
      })
      .eq('id', verificationId),
    supabase.from('profiles').update({ verification_status: 'verified', ...(addBadge && { badge_type: 'blue' }) }).eq('id', userId),
    businessId
      ? supabase.from('businesses').update({ verification_status: 'verified', badge_type: 'gold', status: 'active' }).eq('id', businessId)
      : Promise.resolve({ error: null }),
  ]);

  if (verifyError || profileError || businessResult.error) {
    console.error('Error approving verification:', { verifyError, profileError, businessError: businessResult.error });
    return invalidAdminAction();
  }

  await Promise.all([
    insertOptionalNotification(
      userId,
      'verification approved',
      'Verification approved',
      'Your verification request was approved.'
    ),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'verification_approve',
      target_type: 'verification',
      target_id: verificationId,
    }).then(({ error }) => {
      if (error) console.error('Optional admin audit insert failed:', error);
    }),
  ]);

  return { error: null };
}

export async function rejectVerification(verificationId: string, adminId: string, userId: string, reason: string) {
  if (!idsAreValid(verificationId, adminId, userId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const { error: verifyError } = await supabase
    .from('verification_requests')
    .update({
      status: 'rejected',
      reviewed_by: adminId,
      reviewed_at: new Date().toISOString(),
      admin_note: reason,
    })
    .eq('id', verificationId);

  if (verifyError) {
    console.error('Error rejecting verification:', { verifyError });
    return invalidAdminAction();
  }

  await Promise.all([
    insertOptionalNotification(
      userId,
      'verification rejected',
      'Verification rejected',
      `Your verification request was rejected. Reason: ${reason}`
    ),
    supabase
      .from('admin_notices')
      .insert({
        user_id: userId,
        admin_id: adminId,
        notice_type: 'verification_rejected',
        title: 'Verification Request Rejected',
        message: `Your verification request was rejected. Reason: ${reason}`,
        related_id: verificationId,
      })
      .then(({ error }) => {
        if (error) console.error('Optional admin notice insert failed:', error);
      }),
    supabase
      .from('admin_actions')
      .insert({
        admin_id: adminId,
        action_type: 'verification_reject',
        target_type: 'verification',
        target_id: verificationId,
        reason,
      })
      .then(({ error }) => {
        if (error) console.error('Optional admin audit insert failed:', error);
      }),
  ]);

  return { error: null };
}

export async function revokeVerification(userId: string, adminId: string, reason: string) {
  if (!idsAreValid(userId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const [{ error: profileError }, { error: auditError }] = await Promise.all([
    supabase.from('profiles').update({ verification_status: 'unverified', badge_type: 'none' }).eq('id', userId),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'verification_revoke',
      target_type: 'user',
      target_id: userId,
      reason,
    }),
  ]);

  if (profileError || auditError) {
    console.error('Error revoking verification:', { profileError, auditError });
    return invalidAdminAction();
  }

  return { error: null };
}

// ============================================================================
// REPORTS HANDLING
// ============================================================================

export async function resolveReport(reportId: string, adminId: string, resolution: string, action?: string) {
  if (!idsAreValid(reportId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const { error } = await Promise.all([
    supabase
      .from('reports')
      .update({
        status: 'resolved',
        reviewed_by: adminId,
        reviewed_at: new Date().toISOString(),
        resolution,
      })
      .eq('id', reportId),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'report_resolve',
      target_type: 'report',
      target_id: reportId,
      reason: action,
    }),
  ]).then((results) => {
    const errors = results.map((r) => r.error).filter(Boolean);
    return errors.length > 0 ? { error: errors[0] } : { error: null };
  });

  if (error) {
    console.error('Error resolving report:', error);
    return invalidAdminAction();
  }

  return { error: null };
}

export async function sendReportResponse(reporterId: string, adminId: string, message: string) {
  if (!idsAreValid(reporterId, adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const { error } = await supabase.from('admin_notices').insert({
    user_id: reporterId,
    admin_id: adminId,
    notice_type: 'report_response',
    title: 'Report Response',
    message,
  });

  if (error) {
    console.error('Error sending report response:', error);
    return invalidAdminAction();
  }

  await insertOptionalNotification(reporterId, 'report response', 'Report response', message);

  return { error: null };
}

export async function addAdminByEmail(adminId: string, email: string) {
  if (!isValidUuid(adminId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const normalizedEmail = cleanText(email, 180).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { error: 'Enter a valid email address.' };
  }

  const [{ error: adminError }, { error: profileError }, { error: auditError }] = await Promise.all([
    supabase.from('admins').upsert({ email: normalizedEmail }, { onConflict: 'email' }),
    supabase
      .from('profiles')
      .update({
        role: 'admin',
        badge_type: 'admin',
        verification_status: 'verified',
        account_status: 'active',
      })
      .eq('email', normalizedEmail),
    supabase.from('admin_actions').insert({
      admin_id: adminId,
      action_type: 'user_verify',
      target_type: 'user',
      target_id: adminId,
      reason: `Added admin ${normalizedEmail}`,
    }),
  ]);

  if (adminError) {
    console.error('Add admin failed:', adminError);
    return { error: 'Something went wrong. Try again.' };
  }

  if (profileError) console.error('Admin profile promotion failed:', profileError);
  if (auditError) console.error('Add admin audit failed:', auditError);

  return { error: null };
}

// ============================================================================
// ADMIN HELPERS
// ============================================================================

export async function logAdminAction(
  adminId: string,
  actionType: string,
  targetType: string,
  targetId: string,
  reason?: string
) {
  if (!idsAreValid(adminId, targetId)) return invalidAdminAction();
  if (!(await assertCurrentUserIsAdmin(adminId))) return invalidAdminAction();

  const { error } = await supabase.from('admin_actions').insert({
    admin_id: adminId,
    action_type: actionType,
    target_type: targetType,
    target_id: targetId,
    reason,
  });

  if (error) {
    console.error('Error logging admin action:', error);
  }

  return { error: error ? 'Something went wrong. Try again.' : null };
}

export async function getAllAdminActions(adminId?: string, limit = 100) {
  if (adminId && !isValidUuid(adminId)) {
    return { actions: [], error: null };
  }

  let query = supabase
    .from('admin_actions')
    .select('id, admin_id, action_type, target_type, target_id, reason, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (adminId) {
    query = query.eq('admin_id', adminId);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error fetching admin actions:', error);
    return { actions: [], error: 'Something went wrong. Try again.' };
  }

  return { actions: data || [], error: null };
}

export { updateComplaintStatus };


export async function approveListingSubmission(
  listingId: string,
  finalPrice: number,
  negotiable: boolean
) {
  if (!isValidUuid(listingId) || !Number.isFinite(finalPrice) || finalPrice <= 0) {
    return { error: 'Enter a valid public price above KSh 0.' };
  }

  const { data: authData, error: authError } = await supabase.auth.getUser();
  const adminId = authData.user?.id;
  if (authError || !adminId || !(await assertCurrentUserIsAdmin(adminId))) {
    return invalidAdminAction();
  }

  const reviewedAt = new Date().toISOString();
  const runApproval = (includeReviewDetails: boolean) => {
    const payload: Record<string, unknown> = {
      price: finalPrice,
      negotiable,
      status: 'active',
      moderation_status: 'safe',
      updated_at: reviewedAt,
    };
    if (includeReviewDetails) {
      payload.reviewed_by = adminId;
      payload.reviewed_at = reviewedAt;
      payload.moderation_reason = null;
    }
    return supabase
      .from('listings')
      .update(payload)
      .eq('id', listingId)
      .eq('status', 'hidden')
      .eq('moderation_status', 'pending_review')
      .select('id')
      .maybeSingle();
  };
  let { data, error } = await runApproval(true);
  if (error && (
    isMissingColumnError(error, 'listings', 'reviewed_by')
    || isMissingColumnError(error, 'listings', 'reviewed_at')
    || isMissingColumnError(error, 'listings', 'moderation_reason')
  )) {
    ({ data, error } = await runApproval(false));
  }

  if (error) {
    console.error('Listing approval failed:', error);
    return { error: 'The listing could not be approved. Refresh the queue and try again.' };
  }
  if (!data) return { error: 'This submission is no longer waiting for review.' };

  const { error: auditError } = await supabase.from('admin_actions').insert({
    admin_id: adminId,
    action_type: 'listing_approved',
    target_type: 'listing',
    target_id: listingId,
    reason: `Published at KSh ${Math.round(finalPrice).toLocaleString('en-KE')} · ${negotiable ? 'Negotiable' : 'Fixed price'}`,
  });
  if (auditError) console.error('Listing approval audit could not be recorded:', auditError);

  return { error: null };
}

export async function rejectListingSubmission(listingId: string, reason: string) {
  const cleanReason = cleanText(reason, 500);
  if (!isValidUuid(listingId) || cleanReason.length < 4) {
    return { error: 'Add a short reason before rejecting this submission.' };
  }

  const { data: authData, error: authError } = await supabase.auth.getUser();
  const adminId = authData.user?.id;
  if (authError || !adminId || !(await assertCurrentUserIsAdmin(adminId))) {
    return invalidAdminAction();
  }

  const reviewedAt = new Date().toISOString();
  const runRejection = (includeReviewDetails: boolean) => {
    const payload: Record<string, unknown> = {
      status: 'hidden',
      moderation_status: 'rejected',
      updated_at: reviewedAt,
    };
    if (includeReviewDetails) {
      payload.reviewed_by = adminId;
      payload.reviewed_at = reviewedAt;
      payload.moderation_reason = cleanReason;
    }
    return supabase
      .from('listings')
      .update(payload)
      .eq('id', listingId)
      .eq('status', 'hidden')
      .eq('moderation_status', 'pending_review')
      .select('id')
      .maybeSingle();
  };
  let { data, error } = await runRejection(true);
  if (error && (
    isMissingColumnError(error, 'listings', 'reviewed_by')
    || isMissingColumnError(error, 'listings', 'reviewed_at')
    || isMissingColumnError(error, 'listings', 'moderation_reason')
  )) {
    ({ data, error } = await runRejection(false));
  }

  if (error) {
    console.error('Listing rejection failed:', error);
    return { error: 'The submission could not be rejected. Refresh the queue and try again.' };
  }
  if (!data) return { error: 'This submission is no longer waiting for review.' };

  const { error: auditError } = await supabase.from('admin_actions').insert({
    admin_id: adminId,
    action_type: 'listing_rejected',
    target_type: 'listing',
    target_id: listingId,
    reason: cleanReason,
  });
  if (auditError) console.error('Listing rejection audit could not be recorded:', auditError);

  return { error: null };
}

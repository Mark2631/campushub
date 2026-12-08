import { User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { safeFileName, storageBuckets, uploadPublicFile, validateUploadFile } from './storage';
import { DEFAULT_CAMPUS, GENERIC_ERROR, UPLOAD_ERROR, cleanMultilineText, cleanText, isAllowedValue, isValidUuid, normalizeInstitution } from './validation';
import { getInstitutionIdForCode, getInstitutionIdForUser } from './institutions';

export interface ProfileRecord {
  id: string;
  email?: string | null;
  full_name?: string | null;
  avatar_url?: string | null;
  verification_status?: string | null;
  badge_type?: string | null;
  role?: string | null;
  account_status?: string | null;
  phone_number?: string | null;
  email_verified?: boolean | null;
  campus?: string | null;
  institution_id?: string | null;
  created_at?: string;
}

export interface BusinessRecord {
  id: string;
  owner_id?: string;
  user_id?: string;
  business_name: string;
  category: string;
  location: string;
  description: string;
  verification_status: string;
  badge_type?: string | null;
  institution_id?: string;
  delivery_available?: boolean;
  created_at?: string;
}

export interface VerificationRequestRecord {
  id: string;
  user_id: string;
  business_id?: string | null;
  request_type?: string | null;
  type?: string | null;
  document_name: string | null;
  document_urls?: string[] | null;
  admin_note?: string | null;
  status: string;
  created_at?: string;
}

function serializeError(error: unknown) {
  return JSON.stringify(error, Object.getOwnPropertyNames(error || {}), 2);
}

function extractMissingColumn(message: string, table: string) {
  const match = message.match(new RegExp(`column\\s+${table}\\.([a-zA-Z0-9_]+)\\s+does not exist`, 'i'));
  return match?.[1] || null;
}

async function safeUpsert(table: string, payload: Record<string, unknown>, onConflict = 'id') {
  const workingPayload = { ...payload };

  while (true) {
    const { data, error } = await supabase.from(table).upsert(workingPayload, { onConflict }).select('*').single();

    if (!error) {
      return { data, error: null };
    }

    const missingColumn = extractMissingColumn(error.message, table);
    console.error(`${table} upsert error:`, serializeError(error), { workingPayload });

    if (!missingColumn || !(missingColumn in workingPayload) || Object.keys(workingPayload).length <= 1) {
      return { data: null, error: GENERIC_ERROR };
    }

    delete workingPayload[missingColumn];
  }
}

export async function ensureProfile(user: User) {
  const fullName =
    user.user_metadata?.full_name || user.user_metadata?.fullName || user.user_metadata?.name || '';
  const avatarUrl = user.user_metadata?.avatar_url || user.user_metadata?.avatar || null;
  const existing = await getProfileById(user.id);
  const current = existing.profile;

  if (current) {
    // Never upsert institution fields for an existing profile. PostgreSQL runs
    // a BEFORE INSERT trigger for an upsert before resolving its conflict; a
    // stale campus label could otherwise make routine sync fail every time.
    // An UPDATE of only editable fields preserves the original signup campus
    // and cannot accidentally change a user's role or verification state.
    const patch: Record<string, string | null> = {};
    if (user.email && current.email !== user.email) patch.email = user.email;
    if (!current.full_name && fullName) patch.full_name = fullName;
    if (!current.avatar_url && avatarUrl) patch.avatar_url = avatarUrl;

    if (Object.keys(patch).length === 0) {
      return { profile: current as ProfileRecord, error: null };
    }

    const { data, error } = await supabase
      .from('profiles')
      .update(patch)
      .eq('id', user.id)
      .select('*')
      .maybeSingle();

    if (error) {
      console.error('Existing profile sync failed:', serializeError(error));
      return { profile: current as ProfileRecord, error: GENERIC_ERROR };
    }

    return { profile: (data || current) as ProfileRecord, error: null };
  }

  // New profiles receive only ordinary-user fields. Administrator membership
  // is granted exclusively by the database's verified, user-ID-based admin flow.
  const rawInstitution =
    user.user_metadata?.institution_code ||
    user.user_metadata?.institution ||
    DEFAULT_CAMPUS;
  const institutionCode = normalizeInstitution(rawInstitution);

  let institutionId: string | null = null;
  try {
    institutionId = await getInstitutionIdForCode(institutionCode);
  } catch (err) {
    console.error('Profile institution lookup failed:', err);
  }

  if (!institutionId) {
    return {
      profile: null,
      error: 'Choose a supported institution before finishing account setup.',
    };
  }

  const payload: Record<string, unknown> = {
    id: user.id,
    email: user.email || null,
    full_name: fullName,
    avatar_url: avatarUrl,
    campus: institutionCode,
    institution_id: institutionId,
  };

  const { data, error } = await safeUpsert('profiles', payload);
  if (error) {
    console.error('New profile creation failed:', serializeError(error));
    return { profile: null, error };
  }

  return { profile: (data || null) as ProfileRecord | null, error: null };
}

export async function upsertProfile(user: User) {
  return ensureProfile(user);
}

export async function getProfileById(userId: string) {
  if (!isValidUuid(userId)) {
    return { profile: null, error: null };
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    console.error('Error fetching profile:', serializeError(error));
    const fallback = await supabase
      .from('marketplace_profiles')
      .select('id, full_name, avatar_url, phone_number, badge_type, verification_status, created_at')
      .eq('id', userId)
      .maybeSingle();

    if (fallback.error) {
      console.error('Error fetching public profile:', serializeError(fallback.error));
      return { profile: null, error: GENERIC_ERROR };
    }

    return { profile: (fallback.data || null) as ProfileRecord | null, error: null };
  }

  return { profile: (data || null) as ProfileRecord | null, error: null };
}

export async function saveProfileAvatar(userId: string, file: File) {
  if (!isValidUuid(userId)) {
    return { avatarUrl: null, error: GENERIC_ERROR };
  }

  const validationError = validateUploadFile(file, 'image', 5 * 1024 * 1024);
  if (validationError) {
    return { avatarUrl: null, error: validationError };
  }

  const path = `${userId}/avatar-${Date.now()}-${safeFileName(file.name)}`;
  const { publicUrl, error: uploadError } = await uploadPublicFile(storageBuckets.profileMedia, userId, file, {
    timeoutMs: 25000,
    upsert: true,
    path,
  });

  if (uploadError || !publicUrl) {
    return {
      avatarUrl: null,
      error: UPLOAD_ERROR,
    };
  }

  const { data, error } = await safeUpsert('profiles', {
    id: userId,
    avatar_url: publicUrl,
  });

  if (error) {
    console.error('Profile avatar save failed:', error);
    return { avatarUrl: null, error: GENERIC_ERROR };
  }

  const confirmed = await getProfileById(userId);
  const confirmedUrl = confirmed.profile?.avatar_url;

  if (confirmed.error || confirmedUrl !== publicUrl) {
    return {
      avatarUrl: publicUrl,
      error: GENERIC_ERROR,
    };
  }

  return { avatarUrl: confirmedUrl || (data as ProfileRecord | null)?.avatar_url || publicUrl, error: null };
}

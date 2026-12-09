import { supabase } from './supabase';

export async function checkIsAdmin() {
  const { data, error } = await supabase.rpc('is_admin');

  if (error) {
    console.error('Error checking administrator access:', error);
    return { isAdmin: false, error: 'Something went wrong. Try again.' };
  }

  return { isAdmin: data === true, error: null };
}

export async function autoVerifyAdminProfile(userId: string) {
  const { isAdmin } = await checkIsAdmin();

  if (!isAdmin) return { error: null };

  const { error } = await supabase
    .from('profiles')
    .update({
      verification_status: 'verified',
      badge_type: 'admin',
      role: 'admin',
    })
    .eq('id', userId);

  if (error) {
    console.error('Error auto-verifying admin profile:', error);
    return { error: 'Something went wrong. Try again.' };
  }

  return { error: null };
}

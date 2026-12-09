BEGIN;
-- The live managed-marketplace projection must never expose supplier phone
-- numbers, even when a supplier has an active catalogue listing.
CREATE OR REPLACE VIEW public.marketplace_profiles AS
SELECT
  p.id,
  p.full_name,
  p.avatar_url,
  NULL::text AS phone_number,
  p.badge_type,
  p.verification_status,
  p.created_at
FROM public.profiles AS p
WHERE COALESCE(p.account_status, 'active'::text) = 'active'::text;

ALTER VIEW public.marketplace_profiles SET (security_invoker = true);
COMMIT;

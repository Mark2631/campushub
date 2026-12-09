-- Replace owner-rights public projections with invoker-rights views.
-- Anonymous callers receive only the columns required by these curated views.
DROP POLICY IF EXISTS hardening_businesses_anon_deny ON public.businesses;
DROP POLICY IF EXISTS public_businesses_anon_read ON public.businesses;
CREATE POLICY public_businesses_anon_read
  ON public.businesses FOR SELECT TO anon
  USING (COALESCE(status,'active')='active');

DROP POLICY IF EXISTS public_profiles_anon_read ON public.profiles;
CREATE POLICY public_profiles_anon_read
  ON public.profiles FOR SELECT TO anon
  USING (COALESCE(account_status,'active')='active');

DROP POLICY IF EXISTS public_review_ratings_anon_read ON public.reviews;
CREATE POLICY public_review_ratings_anon_read
  ON public.reviews FOR SELECT TO anon
  USING (true);

GRANT SELECT (id,business_name,verification_status,badge_type,delivery_available,status)
  ON public.businesses TO anon;
GRANT SELECT (id,full_name,avatar_url,badge_type,verification_status,created_at,account_status)
  ON public.profiles TO anon;
GRANT SELECT (seller_id,rating) ON public.reviews TO anon;

ALTER VIEW public.marketplace_businesses SET (security_invoker=true);
ALTER VIEW public.marketplace_profiles SET (security_invoker=true);
ALTER VIEW public.marketplace_seller_rating_summary SET (security_invoker=true);

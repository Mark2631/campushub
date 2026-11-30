-- Marketplace listing quality, freshness and paid placement metadata.
-- This migration is intentionally additive; existing listings remain valid.
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS specifications text,
  ADD COLUMN IF NOT EXISTS delivery_fee numeric(10,2),
  ADD COLUMN IF NOT EXISTS estimated_delivery text,
  ADD COLUMN IF NOT EXISTS return_policy text,
  ADD COLUMN IF NOT EXISTS last_stock_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS is_sponsored boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sponsored_until timestamptz;

-- Existing records use their last edit time as the initial freshness baseline.
UPDATE public.listings
SET last_stock_confirmed_at = COALESCE(updated_at, created_at)
WHERE last_stock_confirmed_at IS NULL;

CREATE INDEX IF NOT EXISTS listings_active_sponsored_until_idx
  ON public.listings (sponsored_until)
  WHERE status = 'active' AND is_sponsored = true;

-- Sellers may update their listing details, but cannot self-award paid placement.
CREATE OR REPLACE FUNCTION public.guard_listing_sponsorship_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF (
    NEW.is_sponsored IS DISTINCT FROM OLD.is_sponsored
    OR NEW.sponsored_until IS DISTINCT FROM OLD.sponsored_until
  ) AND NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'ONLY_ADMINS_CAN_CHANGE_SPONSORED_PLACEMENT' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS guard_listing_sponsorship_fields ON public.listings;
CREATE TRIGGER guard_listing_sponsorship_fields
  BEFORE UPDATE ON public.listings
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_listing_sponsorship_fields();

-- Admins can start or end a fixed-duration sponsored placement without
-- exposing a client-side update path for paid placement fields.
CREATE OR REPLACE FUNCTION public.admin_set_listing_sponsorship(
  p_listing_id uuid,
  p_duration_days integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_duration_days IS NULL OR p_duration_days < 0 OR p_duration_days > 30 THEN
    RAISE EXCEPTION 'DURATION_MUST_BE_BETWEEN_0_AND_30_DAYS' USING ERRCODE = '22023';
  END IF;

  UPDATE public.listings
  SET is_sponsored = p_duration_days > 0,
      sponsored_until = CASE
        WHEN p_duration_days > 0 THEN now() + make_interval(days => p_duration_days)
        ELSE NULL
      END
  WHERE id = p_listing_id
    AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ACTIVE_LISTING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_set_listing_sponsorship(uuid, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_listing_sponsorship(uuid, integer) TO authenticated;

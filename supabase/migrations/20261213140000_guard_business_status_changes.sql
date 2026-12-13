-- Business owners may edit their profile, but suspension and termination
-- are moderation controls and must remain administrator-only.
CREATE OR REPLACE FUNCTION public.guard_business_verification_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
BEGIN
  IF COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.verification_status IS DISTINCT FROM 'unverified'::public.verification_status
       OR NEW.badge_type IS DISTINCT FROM 'none'::public.badge_type THEN
      RAISE EXCEPTION 'business verification and badge fields can only be set by an administrator'
        USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.badge_type IS DISTINCT FROM OLD.badge_type THEN
      RAISE EXCEPTION 'business verification and badge fields can only be changed by an administrator'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'business status can only be changed by an administrator'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

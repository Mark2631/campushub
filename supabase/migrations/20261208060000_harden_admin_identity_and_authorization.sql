BEGIN;

-- Bind administrator membership to an immutable Auth user ID, not a mutable
-- or potentially unverified JWT email claim.
ALTER TABLE public.admins
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

UPDATE public.admins AS a
SET user_id = u.id
FROM auth.users AS u
WHERE lower(trim(u.email)) = lower(trim(a.email))
  AND a.user_id IS NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.admins WHERE user_id IS NULL) THEN
    RAISE EXCEPTION 'Cannot migrate administrator membership: at least one admin email has no matching Auth user. Resolve those rows before retrying.';
  END IF;
  IF EXISTS (
    SELECT user_id
    FROM public.admins
    GROUP BY user_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Cannot migrate administrator membership: duplicate Auth user mappings exist.';
  END IF;
END
$$;

ALTER TABLE public.admins
  ALTER COLUMN user_id SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS admins_user_id_key
  ON public.admins(user_id);

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.admins AS a
    JOIN auth.users AS u ON u.id = a.user_id
    WHERE a.user_id = (SELECT auth.uid())
      AND u.email_confirmed_at IS NOT NULL
  );
$function$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(target_user_id uuid, new_role text)
RETURNS public.profiles
LANGUAGE plpgsql
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  target_profile public.profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an administrator can change user roles'
      USING ERRCODE = '42501';
  END IF;

  IF new_role IS NULL OR new_role NOT IN ('user', 'admin') THEN
    RAISE EXCEPTION 'Role must be user or admin'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO target_profile
  FROM public.profiles
  WHERE id = target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target profile not found'
      USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.profiles
  SET role = new_role,
      badge_type = CASE WHEN new_role = 'admin' THEN 'admin'::public.badge_type ELSE badge_type END,
      updated_at = now()
  WHERE id = target_user_id
  RETURNING * INTO target_profile;

  IF new_role = 'admin' THEN
    IF target_profile.email IS NULL OR btrim(target_profile.email) = '' THEN
      RAISE EXCEPTION 'An administrator must have an email address'
        USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.admins (email, user_id)
    VALUES (lower(btrim(target_profile.email)), target_profile.id)
    ON CONFLICT (email) DO UPDATE
      SET user_id = EXCLUDED.user_id;
  ELSE
    DELETE FROM public.admins
    WHERE user_id = target_user_id;
  END IF;

  RETURN target_profile;
END;
$function$;

-- Admins may see their own membership row; only current admins may manage
-- the administrator roster.
DROP POLICY IF EXISTS "Admins can read admins" ON public.admins;
CREATE POLICY "Admins can read admins"
ON public.admins
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

-- Replace email-claim authorization with the single user-ID-backed guard.
DROP POLICY IF EXISTS "Admins can view complaints" ON public.complaints;
CREATE POLICY "Admins can view complaints"
ON public.complaints
FOR SELECT
TO authenticated
USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can update complaints" ON public.complaints;
CREATE POLICY "Admins can update complaints"
ON public.complaints
FOR UPDATE
TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can view all reports" ON public.reports;
CREATE POLICY "Admins can view all reports"
ON public.reports
FOR SELECT
TO authenticated
USING ((SELECT public.is_admin()));

DROP POLICY IF EXISTS "Admins can update reports" ON public.reports;
CREATE POLICY "Admins can update reports"
ON public.reports
FOR UPDATE
TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK ((SELECT public.is_admin()));

-- Remove legacy profile.role='admin' as an alternate authorization path.
DROP POLICY IF EXISTS "Admins can review communities" ON public.communities;
CREATE POLICY "Admins can review communities"
ON public.communities
FOR UPDATE
TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK (
  status IN ('pending', 'active', 'rejected', 'archived')
  AND (SELECT public.is_admin())
);

DROP POLICY IF EXISTS "Admins can create active communities" ON public.communities;
CREATE POLICY "Admins can create active communities"
ON public.communities
FOR INSERT
TO authenticated
WITH CHECK (
  status = 'active'
  AND created_by = (SELECT auth.uid())
  AND approved_by = (SELECT auth.uid())
  AND approved_at IS NOT NULL
  AND rejection_reason IS NULL
  AND (SELECT public.is_admin())
);

COMMIT;

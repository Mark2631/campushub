BEGIN;
CREATE OR REPLACE FUNCTION public.admin_set_user_role(target_user_id uuid, new_role text)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  target_profile public.profiles;
  target_auth_user auth.users;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an administrator can change user roles' USING ERRCODE = '42501';
  END IF;
  IF new_role IS NULL OR new_role NOT IN ('user', 'admin') THEN
    RAISE EXCEPTION 'Role must be user or admin' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO target_auth_user FROM auth.users WHERE id = target_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target Auth user not found' USING ERRCODE = 'P0002';
  END IF;
  IF new_role = 'admin' AND (target_auth_user.email IS NULL OR target_auth_user.email_confirmed_at IS NULL) THEN
    RAISE EXCEPTION 'The account must have a confirmed email before it can become an administrator' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO target_profile FROM public.profiles WHERE id = target_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target profile not found' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.profiles
  SET email = target_auth_user.email,
      role = new_role,
      badge_type = CASE
        WHEN new_role = 'admin' THEN 'admin'::public.badge_type
        WHEN badge_type = 'admin'::public.badge_type THEN 'none'::public.badge_type
        ELSE badge_type
      END,
      verification_status = CASE WHEN new_role = 'admin' THEN 'verified'::public.verification_status ELSE verification_status END,
      email_verified = CASE WHEN new_role = 'admin' THEN true ELSE email_verified END,
      updated_at = now()
  WHERE id = target_user_id
  RETURNING * INTO target_profile;
  IF new_role = 'admin' THEN
    DELETE FROM public.admins WHERE user_id = target_user_id AND lower(email) <> lower(target_auth_user.email);
    INSERT INTO public.admins (email, user_id)
    VALUES (lower(btrim(target_auth_user.email)), target_user_id)
    ON CONFLICT (email) DO UPDATE SET user_id = EXCLUDED.user_id;
  ELSE
    DELETE FROM public.admins WHERE user_id = target_user_id;
  END IF;
  RETURN target_profile;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_set_user_role(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, text) TO authenticated;
COMMIT;

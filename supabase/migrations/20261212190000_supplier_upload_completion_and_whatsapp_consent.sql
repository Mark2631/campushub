BEGIN;

-- Do not notify administrators until every private supplier photo has finished uploading.
ALTER TABLE public.supplier_submissions
  ADD COLUMN IF NOT EXISTS media_ready boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS whatsapp_opt_in boolean NOT NULL DEFAULT false;

-- Existing submissions predate the completion handshake and are already in the review queue.
UPDATE public.supplier_submissions
SET media_ready = true
WHERE media_ready = false;

ALTER TABLE public.supplier_submissions
  ALTER COLUMN media_ready SET DEFAULT true;

CREATE OR REPLACE FUNCTION public.finalize_supplier_submission(p_submission_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_supplier_id uuid;
  v_status text;
  v_media_ready boolean;
  v_media_paths text[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATION_REQUIRED' USING ERRCODE = '42501';
  END IF;

  SELECT supplier_id, status, media_ready, media_paths
  INTO v_supplier_id, v_status, v_media_ready, v_media_paths
  FROM public.supplier_submissions
  WHERE id = p_submission_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'SUPPLIER_SUBMISSION_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;
  IF v_supplier_id <> auth.uid() THEN
    RAISE EXCEPTION 'SUPPLIER_SUBMISSION_OWNER_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF v_status <> 'submitted' OR v_media_ready THEN
    RAISE EXCEPTION 'SUPPLIER_SUBMISSION_CANNOT_BE_FINALIZED' USING ERRCODE = '22023';
  END IF;
  IF cardinality(v_media_paths) NOT BETWEEN 1 AND 6
     OR EXISTS (
       SELECT 1
       FROM unnest(v_media_paths) AS media(path)
       LEFT JOIN storage.objects stored_file
         ON stored_file.bucket_id = 'supplier-submissions'
        AND stored_file.name = media.path
       WHERE stored_file.id IS NULL
     ) THEN
    RAISE EXCEPTION 'SUPPLIER_PHOTOS_NOT_READY' USING ERRCODE = '22023';
  END IF;

  UPDATE public.supplier_submissions
  SET media_ready = true,
      updated_at = now()
  WHERE id = p_submission_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.finalize_supplier_submission(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.finalize_supplier_submission(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION private.notify_supplier_submission_intake()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.media_ready IS NOT TRUE THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications(user_id, type, title, body, read)
  SELECT a.user_id, 'admin_supplier_submission', 'New supplier submission',
         'Submission reference: CT-SUP-' || left(NEW.id::text, 8), false
  FROM public.admins a
  JOIN auth.users u ON u.id = a.user_id
  WHERE u.email_confirmed_at IS NOT NULL;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.notify_supplier_submission_intake() FROM PUBLIC, anon, authenticated;

-- Admin intake notification now fires only after the supplier has uploaded every photo.
DROP TRIGGER IF EXISTS notify_supplier_submission_intake ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_intake
  AFTER INSERT ON public.supplier_submissions
  FOR EACH ROW
  EXECUTE FUNCTION private.notify_supplier_submission_intake();

DROP TRIGGER IF EXISTS notify_supplier_submission_intake_complete ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_intake_complete
  AFTER UPDATE OF media_ready ON public.supplier_submissions
  FOR EACH ROW
  WHEN (OLD.media_ready IS DISTINCT FROM NEW.media_ready AND NEW.media_ready = true)
  EXECUTE FUNCTION private.notify_supplier_submission_intake();

-- Notify suppliers in-app when the review actually progresses, not only on final decisions.
CREATE OR REPLACE FUNCTION private.notify_supplier_submission_decision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_title text;
  v_body text;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status
     OR NEW.status NOT IN ('reviewing','approved','rejected') THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'reviewing' THEN
    v_title := 'Your CampusTrader item is being reviewed';
    v_body := 'Your submission CT-SUP-' || left(NEW.id::text, 8) || ' is now being reviewed by the CampusTrader team.';
  ELSIF NEW.status = 'approved' THEN
    v_title := 'Your item is now live on CampusTrader';
    v_body := 'Your submission CT-SUP-' || left(NEW.id::text, 8) || ' has been published. Listing reference: ' || COALESCE(NEW.published_listing_id::text, 'pending') || '.';
  ELSE
    v_title := 'Update on your CampusTrader submission';
    v_body := 'Your submission CT-SUP-' || left(NEW.id::text, 8) || ' was not approved. Reason: ' || COALESCE(NULLIF(btrim(NEW.rejection_reason), ''), 'Please contact CampusTrader for details.');
  END IF;

  INSERT INTO public.notifications(user_id, type, title, body, read)
  VALUES (NEW.supplier_id, 'supplier_submission_decision', v_title, v_body, false);
  RETURN NEW;
END;
$function$;

COMMIT;

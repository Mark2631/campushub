BEGIN;

CREATE OR REPLACE FUNCTION private.enforce_supplier_submission_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  recent_count integer;
BEGIN
  IF auth.uid() IS NULL OR NEW.supplier_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.supplier_id::text, 0));

  SELECT count(*)::integer
  INTO recent_count
  FROM public.supplier_submissions
  WHERE supplier_id = NEW.supplier_id
    AND created_at >= now() - interval '24 hours';

  IF recent_count >= 5 THEN
    RAISE EXCEPTION 'SUPPLIER_SUBMISSION_RATE_LIMITED'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.enforce_supplier_submission_rate_limit() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_supplier_submission_rate_limit ON public.supplier_submissions;
CREATE TRIGGER enforce_supplier_submission_rate_limit
BEFORE INSERT ON public.supplier_submissions
FOR EACH ROW EXECUTE FUNCTION private.enforce_supplier_submission_rate_limit();

CREATE OR REPLACE FUNCTION private.enforce_whatsapp_order_enquiry_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  recent_count integer;
BEGIN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text, 1));

  SELECT count(*)::integer
  INTO recent_count
  FROM public.whatsapp_order_enquiries
  WHERE user_id = NEW.user_id
    AND created_at >= now() - interval '1 hour';

  IF recent_count >= 20 THEN
    RAISE EXCEPTION 'ORDER_ENQUIRY_RATE_LIMITED'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.enforce_whatsapp_order_enquiry_rate_limit() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_whatsapp_order_enquiry_rate_limit ON public.whatsapp_order_enquiries;
CREATE TRIGGER enforce_whatsapp_order_enquiry_rate_limit
BEFORE INSERT ON public.whatsapp_order_enquiries
FOR EACH ROW EXECUTE FUNCTION private.enforce_whatsapp_order_enquiry_rate_limit();

COMMIT;

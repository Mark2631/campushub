-- Only tell suppliers that an item is live after the public listing exists.
-- Rejections are still notified when the status first changes to rejected.
CREATE OR REPLACE FUNCTION private.notify_supplier_submission_decision()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_title text;
  v_body text;
BEGIN
  IF NEW.status = 'rejected' THEN
    IF OLD.status IS NOT DISTINCT FROM NEW.status THEN
      RETURN NEW;
    END IF;

    v_title := 'Update on your CampusTrader submission';
    v_body := 'Your submission CT-SUP-' || left(NEW.id::text, 8)
      || ' was not approved. Reason: '
      || COALESCE(NULLIF(btrim(NEW.rejection_reason), ''), 'Please contact CampusTrader for details.');

  ELSIF NEW.status = 'approved' THEN
    -- Approval is not publication. The publish RPC creates the listing and
    -- changes published_listing_id from NULL to the new public listing ID.
    IF NEW.published_listing_id IS NULL OR OLD.published_listing_id IS NOT NULL THEN
      RETURN NEW;
    END IF;

    v_title := 'Your item is now live on CampusTrader';
    v_body := 'Your submission CT-SUP-' || left(NEW.id::text, 8)
      || ' has been published. Listing reference: ' || NEW.published_listing_id::text || '.';
  ELSE
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications(user_id, type, title, body, read)
  VALUES (NEW.supplier_id, 'supplier_submission_decision', v_title, v_body, false);

  RETURN NEW;
END;
$function$;

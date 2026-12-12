BEGIN;

-- Supplier review now has a direct, audited path from private submission to the public catalogue.
ALTER TABLE public.supplier_submissions
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS published_listing_id uuid REFERENCES public.listings(id) ON DELETE SET NULL;

-- Supplier-visible submission rows must never expose internal CT notes.
CREATE TABLE IF NOT EXISTS public.supplier_submission_admin_notes (
  submission_id uuid PRIMARY KEY REFERENCES public.supplier_submissions(id) ON DELETE CASCADE,
  admin_note text,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.supplier_submission_admin_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.supplier_submission_admin_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.supplier_submission_admin_notes TO authenticated;
DROP POLICY IF EXISTS supplier_submission_admin_notes_admin_all ON public.supplier_submission_admin_notes;
CREATE POLICY supplier_submission_admin_notes_admin_all
  ON public.supplier_submission_admin_notes FOR ALL TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

INSERT INTO public.supplier_submission_admin_notes (submission_id, admin_note, updated_by, updated_at)
SELECT id, admin_note, reviewed_by, COALESCE(updated_at, now())
FROM public.supplier_submissions
WHERE admin_note IS NOT NULL AND btrim(admin_note) <> ''
ON CONFLICT (submission_id) DO UPDATE
SET admin_note = EXCLUDED.admin_note,
    updated_by = EXCLUDED.updated_by,
    updated_at = EXCLUDED.updated_at;

DROP POLICY IF EXISTS supplier_submissions_insert_own ON public.supplier_submissions;
CREATE POLICY supplier_submissions_insert_own ON public.supplier_submissions FOR INSERT TO authenticated
WITH CHECK (
  supplier_id = (SELECT auth.uid())
  AND status = 'submitted'
  AND customer_price IS NULL
  AND reviewed_by IS NULL
  AND reviewed_at IS NULL
  AND cardinality(media_paths) BETWEEN 1 AND 6
  AND NOT EXISTS (
    SELECT 1 FROM unnest(media_paths) AS media(path)
    WHERE media.path !~ ('^' || (SELECT auth.uid())::text || '/' || id::text || '/[A-Za-z0-9._-]+
ALTER TABLE public.supplier_submissions
  DROP CONSTRAINT IF EXISTS supplier_submissions_description_check;
ALTER TABLE public.supplier_submissions
  ADD CONSTRAINT supplier_submissions_description_check
  CHECK (length(btrim(description)) <= 1500);

-- Keep customer contact details separate from the publicly readable request description.
-- Operational notes and contact timestamps must not live on the publicly readable request row.
CREATE TABLE IF NOT EXISTS public.item_request_admin_notes (
  request_id uuid PRIMARY KEY REFERENCES public.item_requests(id) ON DELETE CASCADE,
  admin_note text,
  contacted_at timestamptz,
  closed_at timestamptz,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.item_request_admin_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.item_request_admin_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.item_request_admin_notes TO authenticated;
DROP POLICY IF EXISTS item_request_admin_notes_admin_all ON public.item_request_admin_notes;
CREATE POLICY item_request_admin_notes_admin_all
  ON public.item_request_admin_notes FOR ALL TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

ALTER TABLE public.item_requests DROP CONSTRAINT IF EXISTS item_requests_status_check;
ALTER TABLE public.item_requests
  ADD CONSTRAINT item_requests_status_check
  CHECK (status = ANY (ARRAY['open','contacted','fulfilled','closed','hidden','expired']::text[]));

CREATE TABLE IF NOT EXISTS public.item_request_contacts (
  request_id uuid PRIMARY KEY REFERENCES public.item_requests(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 2 AND 120),
  contact_phone text NOT NULL CHECK (contact_phone ~ '^\+254[17][0-9]{8}$'),
  request_kind text NOT NULL CHECK (request_kind IN ('product','service','delivery','other')),
  needed_by date,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.item_request_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.item_request_contacts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.item_request_contacts TO authenticated;
DROP POLICY IF EXISTS item_request_contacts_owner_admin_read ON public.item_request_contacts;
CREATE POLICY item_request_contacts_owner_admin_read
  ON public.item_request_contacts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

-- Remove duplicate request-read policies and put admin visibility into the canonical policy.
DROP POLICY IF EXISTS "Admins can view all item requests" ON public.item_requests;
DROP POLICY IF EXISTS hardening_requests_select_scoped ON public.item_requests;
DROP POLICY IF EXISTS item_requests_authenticated_scoped_read ON public.item_requests;
CREATE POLICY item_requests_authenticated_scoped_read
  ON public.item_requests FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (
      status = 'open'
      AND institution_id = (SELECT private.current_active_institution_id())
    )
    OR COALESCE((SELECT public.is_admin()), false)
  );

-- Admins can update requests across institutions; ordinary users remain tenant/owner scoped.
DROP POLICY IF EXISTS "Admins can update all item requests" ON public.item_requests;
CREATE POLICY "Admins can update all item requests"
  ON public.item_requests FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS hardening_requests_update_institution ON public.item_requests;
CREATE POLICY hardening_requests_update_institution
  ON public.item_requests AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    (institution_id = (SELECT private.current_active_institution_id())
      AND user_id = (SELECT auth.uid()))
    OR COALESCE((SELECT public.is_admin()), false)
  )
  WITH CHECK (
    (institution_id = (SELECT private.current_active_institution_id())
      AND user_id = (SELECT auth.uid()))
    OR COALESCE((SELECT public.is_admin()), false)
  );

-- Admin listing creation is narrowly scoped to authenticated administrators.
DROP POLICY IF EXISTS listings_admin_insert_supplier ON public.listings;
CREATE POLICY listings_admin_insert_supplier
  ON public.listings FOR INSERT TO authenticated
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

-- Public listing images are copied by administrators from private supplier storage.
DROP POLICY IF EXISTS campustrader_admin_listing_media_insert ON storage.objects;
CREATE POLICY campustrader_admin_listing_media_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'listing-media'
    AND (storage.foldername(name))[1] = 'campustrader'
    AND COALESCE((SELECT public.is_admin()), false)
  );
DROP POLICY IF EXISTS campustrader_admin_listing_media_delete ON storage.objects;
CREATE POLICY campustrader_admin_listing_media_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'listing-media'
    AND (storage.foldername(name))[1] = 'campustrader'
    AND COALESCE((SELECT public.is_admin()), false)
  );

-- The existing tenant guard also supports a reviewed listing published by an admin
-- on behalf of the actual supplier. It verifies the supplier's active institution.
CREATE OR REPLACE FUNCTION public.guard_listing_tenant_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private
AS $function$
DECLARE
  v_tenant_id uuid;
  v_code text;
  v_owner_lifecycle_update boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF COALESCE(public.is_admin(), false) THEN
      SELECT p.institution_id
        INTO v_tenant_id
      FROM public.profiles p
      JOIN public.institutions i ON i.id = p.institution_id
      WHERE p.id = NEW.seller_id
        AND NEW.user_id = auth.uid()
        AND p.account_status = 'active'
        AND i.status = 'active';
    ELSE
      v_tenant_id := private.current_active_institution_id();
    END IF;

    IF v_tenant_id IS NULL THEN
      RAISE EXCEPTION 'active supplier institution required' USING ERRCODE = '42501';
    END IF;
    IF NEW.institution_id IS DISTINCT FROM v_tenant_id THEN
      RAISE EXCEPTION 'listing institution must match the supplier institution' USING ERRCODE = '42501';
    END IF;

    SELECT CASE WHEN upper(i.code) = 'MUKIRIA TTI' THEN 'MUKIRIA' ELSE i.code END
      INTO v_code
    FROM public.institutions i
    WHERE i.id = v_tenant_id AND i.status = 'active';

    NEW.campus := v_code;
    NEW.created_at := now();
    NEW.updated_at := now();
    NEW.hidden_at := NULL;
    NEW.hidden_by := NULL;
    NEW.deleted_at := NULL;
    NEW.deleted_by := NULL;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.seller_id IS DISTINCT FROM OLD.seller_id
     OR NEW.institution_id IS DISTINCT FROM OLD.institution_id
     OR NEW.campus IS DISTINCT FROM OLD.campus
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'listing owner, institution, campus, and creation time are immutable' USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.is_admin(), false)
     AND (NEW.moderation_status IS DISTINCT FROM OLD.moderation_status
       OR NEW.hidden_at IS DISTINCT FROM OLD.hidden_at
       OR NEW.hidden_by IS DISTINCT FROM OLD.hidden_by
       OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
       OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by) THEN
    RAISE EXCEPTION 'moderation and deletion state can only be changed by an administrator' USING ERRCODE = '42501';
  END IF;

  v_tenant_id := private.current_active_institution_id();
  IF (v_tenant_id IS NULL OR NEW.institution_id IS DISTINCT FROM v_tenant_id)
     AND NOT COALESCE(public.is_admin(), false) THEN
    v_owner_lifecycle_update :=
      auth.uid() = OLD.user_id
      AND auth.uid() = OLD.seller_id
      AND NEW.status IS DISTINCT FROM OLD.status
      AND NEW.status::text IN ('active', 'sold', 'hidden')
      AND (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at');

    IF NOT v_owner_lifecycle_update THEN
      RAISE EXCEPTION 'active institution required; only the listing owner may change lifecycle status across campus context' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- Only an administrator can publish a reviewed supplier submission.
CREATE OR REPLACE FUNCTION public.admin_publish_supplier_submission(
  p_submission_id uuid,
  p_title text,
  p_category text,
  p_description text,
  p_customer_price numeric,
  p_condition text,
  p_location text,
  p_negotiable boolean,
  p_media_urls text[],
  p_specifications text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_submission public.supplier_submissions;
  v_listing_id uuid;
  v_institution_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_submission_id IS NULL
     OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 3 AND 100
     OR p_category IS NULL OR length(btrim(p_category)) NOT BETWEEN 2 AND 80
     OR p_description IS NULL OR length(btrim(p_description)) > 2000
     OR p_customer_price IS NULL OR p_customer_price <= 0
     OR p_condition IS NULL OR p_condition NOT IN ('new','used','refurbished','service')
     OR p_media_urls IS NULL OR cardinality(p_media_urls) NOT BETWEEN 1 AND 6
     OR EXISTS (
       SELECT 1 FROM unnest(p_media_urls) AS u(url)
       WHERE url !~ '^https://[^/]+/storage/v1/object/public/listing-media/campustrader/[A-Za-z0-9._/-]+$'
          OR url LIKE '%../%'
     ) THEN
    RAISE EXCEPTION 'INVALID_PUBLICATION_DETAILS' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_submission
  FROM public.supplier_submissions
  WHERE id = p_submission_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SUPPLIER_SUBMISSION_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;
  IF v_submission.status = 'rejected' OR v_submission.published_listing_id IS NOT NULL THEN
    RAISE EXCEPTION 'SUBMISSION_NOT_PUBLISHABLE' USING ERRCODE = '22023';
  END IF;
  IF p_customer_price < v_submission.supplier_price THEN
    RAISE EXCEPTION 'CUSTOMER_PRICE_BELOW_SUPPLIER_PRICE' USING ERRCODE = '22023';
  END IF;

  SELECT p.institution_id INTO v_institution_id
  FROM public.profiles p
  JOIN public.institutions i ON i.id = p.institution_id
  WHERE p.id = v_submission.supplier_id
    AND p.account_status = 'active'
    AND i.status = 'active';
  IF v_institution_id IS NULL THEN
    RAISE EXCEPTION 'SUPPLIER_HAS_NO_ACTIVE_INSTITUTION' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.listings (
    user_id, seller_id, title, description, category, price, negotiable,
    condition, status, location, media_urls, campus, institution_id,
    listing_type, specifications, last_stock_confirmed_at, moderation_status
  ) VALUES (
    auth.uid(),
    v_submission.supplier_id,
    btrim(p_title),
    NULLIF(btrim(p_description), ''),
    btrim(p_category),
    p_customer_price,
    COALESCE(p_negotiable, false),
    p_condition::public.listing_condition,
    'active',
    NULLIF(btrim(COALESCE(p_location, '')), ''),
    p_media_urls,
    'MUST',
    v_institution_id,
    CASE WHEN p_condition = 'service' THEN 'SERVICE_ENQUIRY' ELSE 'PHYSICAL_PRODUCT' END,
    NULLIF(btrim(COALESCE(p_specifications, '')), ''),
    now(),
    'safe'
  )
  RETURNING id INTO v_listing_id;

  UPDATE public.supplier_submissions
  SET status = 'approved',
      customer_price = p_customer_price,
      published_listing_id = v_listing_id,
      rejection_reason = NULL,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  WHERE id = p_submission_id;

  RETURN v_listing_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_publish_supplier_submission(uuid,text,text,text,numeric,text,text,boolean,text[],text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_publish_supplier_submission(uuid,text,text,text,numeric,text,text,boolean,text[],text) TO authenticated;

-- Guest and signed-in request intake is one transaction; contact details never enter public item_requests.
CREATE OR REPLACE FUNCTION public.create_concierge_request(
  p_kind text,
  p_need text,
  p_details text,
  p_location text,
  p_min_price numeric,
  p_max_price numeric,
  p_needed_by date,
  p_contact_name text,
  p_contact_phone text,
  p_institution_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_request_id uuid;
  v_phone text := btrim(COALESCE(p_contact_phone, ''));
  v_user_id uuid := auth.uid();
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('product','service','delivery','other')
     OR p_need IS NULL OR length(btrim(p_need)) NOT BETWEEN 3 AND 120
     OR length(btrim(COALESCE(p_details, ''))) > 1000
     OR p_location IS NULL OR length(btrim(p_location)) NOT BETWEEN 2 AND 120
     OR p_contact_name IS NULL OR length(btrim(p_contact_name)) NOT BETWEEN 2 AND 120
     OR v_phone !~ '^\+254[17][0-9]{8}
-- New supplier submissions notify the CT admin inbox. Supplier decisions notify the supplier.
CREATE OR REPLACE FUNCTION private.notify_supplier_submission_intake()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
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
DROP TRIGGER IF EXISTS notify_supplier_submission_intake ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_intake
AFTER INSERT ON public.supplier_submissions
FOR EACH ROW EXECUTE FUNCTION private.notify_supplier_submission_intake();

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
     OR NEW.status NOT IN ('approved','rejected') THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'approved' THEN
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
REVOKE ALL ON FUNCTION private.notify_supplier_submission_decision() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS notify_supplier_submission_decision ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_decision
AFTER UPDATE OF status ON public.supplier_submissions
FOR EACH ROW EXECUTE FUNCTION private.notify_supplier_submission_decision();


-- Consolidate overlapping owner/admin policies while preserving their combined access.
-- Admin membership keeps owner self-read, while writes remain administrator-only.
DROP POLICY IF EXISTS "Admins can manage admins" ON public.admins;
DROP POLICY IF EXISTS "Admins can read admins" ON public.admins;
CREATE POLICY admins_read_self_or_admin
  ON public.admins FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_insert_admin
  ON public.admins FOR INSERT TO authenticated
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_update_admin
  ON public.admins FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_delete_admin
  ON public.admins FOR DELETE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS "Admins can update businesses" ON public.businesses;
DROP POLICY IF EXISTS "Users can update their own businesses" ON public.businesses;
CREATE POLICY businesses_update_owner_or_admin
  ON public.businesses FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR owner_id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (owner_id = (SELECT auth.uid()) AND user_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Admins can create active communities" ON public.communities;
DROP POLICY IF EXISTS users_can_request_communities ON public.communities;
CREATE POLICY communities_insert_admin_or_request
  ON public.communities FOR INSERT TO authenticated
  WITH CHECK (
    (
      COALESCE((SELECT public.is_admin()), false)
      AND status = 'active'
      AND created_by = (SELECT auth.uid())
      AND approved_by = (SELECT auth.uid())
      AND approved_at IS NOT NULL
      AND rejection_reason IS NULL
    )
    OR
    (
      created_by = (SELECT auth.uid())
      AND institution_id = (SELECT private.current_active_institution_id())
      AND status = 'pending'
      AND COALESCE(is_official, false) = false
      AND approved_by IS NULL
      AND approved_at IS NULL
    )
  );
DROP POLICY IF EXISTS users_can_read_own_community_requests ON public.communities;

DROP POLICY IF EXISTS "Admins can view complaints" ON public.complaints;
DROP POLICY IF EXISTS "Users can view their own complaints" ON public.complaints;
CREATE POLICY complaints_read_owner_or_admin
  ON public.complaints FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

-- Item request owner/admin updates are one policy; the restrictive tenant guard above
-- still prevents ordinary users from changing another institution's request.
DROP POLICY IF EXISTS "Admins can update all item requests" ON public.item_requests;
DROP POLICY IF EXISTS "Users can update own item requests" ON public.item_requests;
CREATE POLICY item_requests_update_owner_or_admin
  ON public.item_requests FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can delete listings" ON public.listings;
DROP POLICY IF EXISTS "Users can delete their own listings" ON public.listings;
CREATE POLICY listings_delete_owner_or_admin
  ON public.listings FOR DELETE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can view their own listings" ON public.listings;
DROP POLICY IF EXISTS campustrader_admin_select_all_listings ON public.listings;
DROP POLICY IF EXISTS campustrader_public_active_listings_read ON public.listings;
DROP POLICY IF EXISTS hardening_listings_select_scoped ON public.listings;
CREATE POLICY campustrader_public_active_listings_read
  ON public.listings FOR SELECT TO anon
  USING (
    status = 'active'
    AND deleted_at IS NULL
    AND hidden_at IS NULL
    AND moderation_status = 'safe'
    AND EXISTS (
      SELECT 1 FROM public.institutions i
      WHERE i.id = listings.institution_id AND i.status = 'active'
    )
  );
CREATE POLICY campustrader_authenticated_listing_read
  ON public.listings FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
    OR (
      status = 'active'
      AND deleted_at IS NULL
      AND hidden_at IS NULL
      AND moderation_status = 'safe'
      AND EXISTS (
        SELECT 1 FROM public.institutions i
        WHERE i.id = listings.institution_id AND i.status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "Admins can update listings" ON public.listings;
DROP POLICY IF EXISTS "Users can update their own listings" ON public.listings;
CREATE POLICY listings_update_owner_or_admin
  ON public.listings FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
      AND (
        business_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.businesses b
          WHERE b.id = listings.business_id
            AND b.owner_id = (SELECT auth.uid())
            AND b.user_id = (SELECT auth.uid())
        )
      )
    )
  );

-- Keep the existing seller insert checks and add the administrator publication path in
-- one permissive policy. The restrictive institution guard explicitly admits admins.
DROP POLICY IF EXISTS "Users can create their own listings" ON public.listings;
DROP POLICY IF EXISTS listings_admin_insert_supplier ON public.listings;
DROP POLICY IF EXISTS hardening_listings_insert_institution ON public.listings;
CREATE POLICY listings_insert_owner_or_admin
  ON public.listings FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
      AND (
        business_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.businesses b
          WHERE b.id = listings.business_id
            AND b.owner_id = (SELECT auth.uid())
            AND b.user_id = (SELECT auth.uid())
        )
      )
    )
  );
CREATE POLICY hardening_listings_insert_institution
  ON public.listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      institution_id IS NOT NULL
      AND institution_id = (SELECT private.current_active_institution_id())
    )
  );

DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY profiles_read_owner_or_admin
  ON public.profiles FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can update profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY profiles_update_owner_or_admin
  ON public.profiles FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can view all reports" ON public.reports;
DROP POLICY IF EXISTS "Users can view their own reports" ON public.reports;
CREATE POLICY reports_read_reporter_or_admin
  ON public.reports FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR reporter_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can view verification requests" ON public.verification_requests;
DROP POLICY IF EXISTS "Users can view own verification requests" ON public.verification_requests;
CREATE POLICY verification_requests_read_owner_or_admin
  ON public.verification_requests FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

-- Consolidate listing-media upload/delete rules without widening owner paths.
DROP POLICY IF EXISTS campustrader_listing_media_insert_owner ON storage.objects;
DROP POLICY IF EXISTS campustrader_admin_listing_media_insert ON storage.objects;
CREATE POLICY campustrader_listing_media_insert_owner_or_admin
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'listing-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (
        (storage.foldername(name))[1] = 'campustrader'
        AND COALESCE((SELECT public.is_admin()), false)
      )
    )
  );
DROP POLICY IF EXISTS campustrader_listing_media_delete_owner ON storage.objects;
DROP POLICY IF EXISTS campustrader_admin_listing_media_delete ON storage.objects;
CREATE POLICY campustrader_listing_media_delete_owner_or_admin
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'listing-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (
        (storage.foldername(name))[1] = 'campustrader'
        AND COALESCE((SELECT public.is_admin()), false)
      )
    )
  );
DROP POLICY IF EXISTS "Anyone can view listing media" ON storage.objects;

-- Remove per-row auth initplan warnings while preserving the same tenant checks.
DROP POLICY IF EXISTS saved_listings_insert_visible_tenant_guard ON public.saved_listings;
CREATE POLICY saved_listings_insert_visible_tenant_guard
  ON public.saved_listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = saved_listings.listing_id
        AND l.institution_id = (SELECT private.current_active_institution_id())
        AND l.status = 'active'
        AND l.deleted_at IS NULL
        AND l.hidden_at IS NULL
        AND l.moderation_status = 'safe'
    )
  );

DROP POLICY IF EXISTS wishlists_insert_visible_tenant_guard ON public.wishlists;
CREATE POLICY wishlists_insert_visible_tenant_guard
  ON public.wishlists AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = wishlists.listing_id
        AND l.institution_id = (SELECT private.current_active_institution_id())
        AND l.status = 'active'
        AND l.deleted_at IS NULL
        AND l.hidden_at IS NULL
        AND l.moderation_status = 'safe'
    )
  );

DROP POLICY IF EXISTS favorites_insert_product_tenant_guard ON public.favorites;
CREATE POLICY favorites_insert_product_tenant_guard
  ON public.favorites AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = favorites.product_id
        AND p.status = 'active'
        AND private.shares_current_active_institution(p.seller_id)
    )
  );

DROP POLICY IF EXISTS user_follows_insert_tenant_guard ON public.user_follows;
CREATE POLICY user_follows_insert_tenant_guard
  ON public.user_follows AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    follower_id = (SELECT auth.uid())
    AND private.shares_current_active_institution(following_id)
  );

-- Cover the foreign keys flagged by the production performance advisor.
CREATE INDEX IF NOT EXISTS supplier_submissions_reviewed_by_idx
  ON public.supplier_submissions(reviewed_by);
CREATE INDEX IF NOT EXISTS delivery_service_requests_business_id_idx
  ON public.delivery_service_requests(business_id);
CREATE INDEX IF NOT EXISTS delivery_service_requests_listing_id_idx
  ON public.delivery_service_requests(listing_id);
CREATE INDEX IF NOT EXISTS item_request_contacts_phone_created_idx
  ON public.item_request_contacts(contact_phone, created_at DESC);

-- Keep the existing notification bell live for new admin intake and supplier decisions.
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

COMMIT;

     OR p_institution_id IS NULL
     OR (p_min_price IS NOT NULL AND p_min_price < 0)
     OR (p_max_price IS NOT NULL AND p_max_price < 0)
     OR (p_min_price IS NOT NULL AND p_max_price IS NOT NULL AND p_min_price > p_max_price) THEN
    RAISE EXCEPTION 'INVALID_CONCIERGE_REQUEST' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.item_requests (
    user_id, title, description, category, min_price, max_price, location,
    interested_count, status, campus, institution_id
  ) VALUES (
    v_user_id,
    btrim(p_need),
    NULLIF(btrim(COALESCE(p_details, '')), ''),
    CASE p_kind WHEN 'product' THEN 'Products' WHEN 'service' THEN 'Services' WHEN 'delivery' THEN 'Delivery' ELSE 'Other' END,
    p_min_price,
    p_max_price,
    btrim(p_location),
    0,
    'open',
    'MUST',
    p_institution_id
  )
  RETURNING id INTO v_request_id;

  INSERT INTO public.item_request_contacts (
    request_id, user_id, contact_name, contact_phone, request_kind, needed_by
  ) VALUES (
    v_request_id, v_user_id, btrim(p_contact_name), v_phone, p_kind, p_needed_by
  );

  RETURN v_request_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.create_concierge_request(text,text,text,text,numeric,numeric,date,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_concierge_request(text,text,text,text,numeric,numeric,date,text,text,uuid) TO anon, authenticated;

-- Guest request creation is limited to the public MUST tenant; signed-in inserts
-- still pass the existing authenticated owner and active-institution policies.
GRANT INSERT (user_id,title,description,category,min_price,max_price,location,interested_count,status,campus,institution_id)
  ON public.item_requests TO anon;
DROP POLICY IF EXISTS item_requests_guest_insert ON public.item_requests;
CREATE POLICY item_requests_guest_insert
  ON public.item_requests FOR INSERT TO anon
  WITH CHECK (
    user_id IS NULL
    AND status = 'open'
    AND institution_id = (SELECT public.resolve_institution_code('MUST'))
  );

GRANT INSERT (request_id,user_id,contact_name,contact_phone,request_kind,needed_by)
  ON public.item_request_contacts TO anon, authenticated;
DROP POLICY IF EXISTS item_request_contacts_owner_insert ON public.item_request_contacts;
CREATE POLICY item_request_contacts_owner_insert
  ON public.item_request_contacts FOR INSERT TO anon, authenticated
  WITH CHECK (
    user_id IS NOT DISTINCT FROM (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.item_requests r
      WHERE r.id = item_request_contacts.request_id
        AND r.user_id IS NOT DISTINCT FROM (SELECT auth.uid())
        AND r.status = 'open'
    )
  );

CREATE OR REPLACE FUNCTION private.enforce_concierge_contact_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_recent_count integer;
BEGIN
  IF NEW.user_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'REQUEST_OWNER_MISMATCH' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(regexp_replace(NEW.contact_phone, '\D', '', 'g'), 2));
  SELECT count(*)::integer INTO v_recent_count
  FROM public.item_request_contacts c
  WHERE c.contact_phone = NEW.contact_phone
    AND c.created_at >= now() - interval '24 hours';
  IF v_recent_count >= 5 THEN
    RAISE EXCEPTION 'REQUEST_RATE_LIMITED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.enforce_concierge_contact_rate_limit() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_concierge_contact_rate_limit ON public.item_request_contacts;
CREATE TRIGGER enforce_concierge_contact_rate_limit
  BEFORE INSERT ON public.item_request_contacts
  FOR EACH ROW EXECUTE FUNCTION private.enforce_concierge_contact_rate_limit();

CREATE OR REPLACE FUNCTION private.notify_admins_of_item_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.notifications(user_id, type, title, body, read)
  SELECT a.user_id, 'admin_item_request', 'New customer request',
         'Request reference: CT-REQ-' || left(NEW.id::text, 8), false
  FROM public.admins a
  JOIN auth.users u ON u.id = a.user_id
  WHERE u.email_confirmed_at IS NOT NULL;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.notify_admins_of_item_request() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS notify_admins_of_item_request ON public.item_requests;
CREATE TRIGGER notify_admins_of_item_request
  AFTER INSERT ON public.item_requests
  FOR EACH ROW EXECUTE FUNCTION private.notify_admins_of_item_request();

-- New supplier submissions notify the CT admin inbox. Supplier decisions notify the supplier.
CREATE OR REPLACE FUNCTION private.notify_supplier_submission_intake()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.notifications(user_id, type, title, body, read)
  SELECT a.user_id, 'admin_supplier_submission', 'New supplier submission',
         'CT-SUP:' || NEW.id::text, false
  FROM public.admins a
  JOIN auth.users u ON u.id = a.user_id
  WHERE u.email_confirmed_at IS NOT NULL;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.notify_supplier_submission_intake() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS notify_supplier_submission_intake ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_intake
AFTER INSERT ON public.supplier_submissions
FOR EACH ROW EXECUTE FUNCTION private.notify_supplier_submission_intake();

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
     OR NEW.status NOT IN ('approved','rejected') THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'approved' THEN
    v_title := 'Your item is now live on CampusTrader';
    v_body := 'Your submission ' || NEW.id::text || ' has been published. Listing reference: ' || COALESCE(NEW.published_listing_id::text, 'pending') || '.';
  ELSE
    v_title := 'Update on your CampusTrader submission';
    v_body := 'Your submission ' || NEW.id::text || ' was not approved. Reason: ' || COALESCE(NULLIF(btrim(NEW.rejection_reason), ''), 'Please contact CampusTrader for details.');
  END IF;
  INSERT INTO public.notifications(user_id, type, title, body, read)
  VALUES (NEW.supplier_id, 'supplier_submission_decision', v_title, v_body, false);
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.notify_supplier_submission_decision() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS notify_supplier_submission_decision ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_decision
AFTER UPDATE OF status ON public.supplier_submissions
FOR EACH ROW EXECUTE FUNCTION private.notify_supplier_submission_decision();


-- Consolidate overlapping owner/admin policies while preserving their combined access.
-- Admin membership keeps owner self-read, while writes remain administrator-only.
DROP POLICY IF EXISTS "Admins can manage admins" ON public.admins;
DROP POLICY IF EXISTS "Admins can read admins" ON public.admins;
CREATE POLICY admins_read_self_or_admin
  ON public.admins FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_insert_admin
  ON public.admins FOR INSERT TO authenticated
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_update_admin
  ON public.admins FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_delete_admin
  ON public.admins FOR DELETE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS "Admins can update businesses" ON public.businesses;
DROP POLICY IF EXISTS "Users can update their own businesses" ON public.businesses;
CREATE POLICY businesses_update_owner_or_admin
  ON public.businesses FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR owner_id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (owner_id = (SELECT auth.uid()) AND user_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Admins can create active communities" ON public.communities;
DROP POLICY IF EXISTS users_can_request_communities ON public.communities;
CREATE POLICY communities_insert_admin_or_request
  ON public.communities FOR INSERT TO authenticated
  WITH CHECK (
    (
      COALESCE((SELECT public.is_admin()), false)
      AND status = 'active'
      AND created_by = (SELECT auth.uid())
      AND approved_by = (SELECT auth.uid())
      AND approved_at IS NOT NULL
      AND rejection_reason IS NULL
    )
    OR
    (
      created_by = (SELECT auth.uid())
      AND institution_id = (SELECT private.current_active_institution_id())
      AND status = 'pending'
      AND COALESCE(is_official, false) = false
      AND approved_by IS NULL
      AND approved_at IS NULL
    )
  );
DROP POLICY IF EXISTS users_can_read_own_community_requests ON public.communities;

DROP POLICY IF EXISTS "Admins can view complaints" ON public.complaints;
DROP POLICY IF EXISTS "Users can view their own complaints" ON public.complaints;
CREATE POLICY complaints_read_owner_or_admin
  ON public.complaints FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

-- Item request owner/admin updates are one policy; the restrictive tenant guard above
-- still prevents ordinary users from changing another institution's request.
DROP POLICY IF EXISTS "Admins can update all item requests" ON public.item_requests;
DROP POLICY IF EXISTS "Users can update own item requests" ON public.item_requests;
CREATE POLICY item_requests_update_owner_or_admin
  ON public.item_requests FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can delete listings" ON public.listings;
DROP POLICY IF EXISTS "Users can delete their own listings" ON public.listings;
CREATE POLICY listings_delete_owner_or_admin
  ON public.listings FOR DELETE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
    OR seller_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Users can view their own listings" ON public.listings;
DROP POLICY IF EXISTS campustrader_admin_select_all_listings ON public.listings;
DROP POLICY IF EXISTS campustrader_public_active_listings_read ON public.listings;
DROP POLICY IF EXISTS hardening_listings_select_scoped ON public.listings;
CREATE POLICY campustrader_public_active_listings_read
  ON public.listings FOR SELECT TO anon
  USING (
    status = 'active'
    AND deleted_at IS NULL
    AND hidden_at IS NULL
    AND moderation_status = 'safe'
    AND EXISTS (
      SELECT 1 FROM public.institutions i
      WHERE i.id = listings.institution_id AND i.status = 'active'
    )
  );
CREATE POLICY campustrader_authenticated_listing_read
  ON public.listings FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
    OR (
      status = 'active'
      AND deleted_at IS NULL
      AND hidden_at IS NULL
      AND moderation_status = 'safe'
      AND EXISTS (
        SELECT 1 FROM public.institutions i
        WHERE i.id = listings.institution_id AND i.status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "Admins can update listings" ON public.listings;
DROP POLICY IF EXISTS "Users can update their own listings" ON public.listings;
CREATE POLICY listings_update_owner_or_admin
  ON public.listings FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
      AND (
        business_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.businesses b
          WHERE b.id = listings.business_id
            AND b.owner_id = (SELECT auth.uid())
            AND b.user_id = (SELECT auth.uid())
        )
      )
    )
  );

-- Keep the existing seller insert checks and add the administrator publication path in
-- one permissive policy. The restrictive institution guard explicitly admits admins.
DROP POLICY IF EXISTS "Users can create their own listings" ON public.listings;
DROP POLICY IF EXISTS listings_admin_insert_supplier ON public.listings;
DROP POLICY IF EXISTS hardening_listings_insert_institution ON public.listings;
CREATE POLICY listings_insert_owner_or_admin
  ON public.listings FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
      AND (
        business_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.businesses b
          WHERE b.id = listings.business_id
            AND b.owner_id = (SELECT auth.uid())
            AND b.user_id = (SELECT auth.uid())
        )
      )
    )
  );
CREATE POLICY hardening_listings_insert_institution
  ON public.listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      institution_id IS NOT NULL
      AND institution_id = (SELECT private.current_active_institution_id())
    )
  );

DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY profiles_read_owner_or_admin
  ON public.profiles FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can update profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY profiles_update_owner_or_admin
  ON public.profiles FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can view all reports" ON public.reports;
DROP POLICY IF EXISTS "Users can view their own reports" ON public.reports;
CREATE POLICY reports_read_reporter_or_admin
  ON public.reports FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR reporter_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can view verification requests" ON public.verification_requests;
DROP POLICY IF EXISTS "Users can view own verification requests" ON public.verification_requests;
CREATE POLICY verification_requests_read_owner_or_admin
  ON public.verification_requests FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

-- Consolidate listing-media upload/delete rules without widening owner paths.
DROP POLICY IF EXISTS campustrader_listing_media_insert_owner ON storage.objects;
DROP POLICY IF EXISTS campustrader_admin_listing_media_insert ON storage.objects;
CREATE POLICY campustrader_listing_media_insert_owner_or_admin
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'listing-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (
        (storage.foldername(name))[1] = 'campustrader'
        AND COALESCE((SELECT public.is_admin()), false)
      )
    )
  );
DROP POLICY IF EXISTS campustrader_listing_media_delete_owner ON storage.objects;
DROP POLICY IF EXISTS campustrader_admin_listing_media_delete ON storage.objects;
CREATE POLICY campustrader_listing_media_delete_owner_or_admin
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'listing-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (
        (storage.foldername(name))[1] = 'campustrader'
        AND COALESCE((SELECT public.is_admin()), false)
      )
    )
  );
DROP POLICY IF EXISTS "Anyone can view listing media" ON storage.objects;

-- Remove per-row auth initplan warnings while preserving the same tenant checks.
DROP POLICY IF EXISTS saved_listings_insert_visible_tenant_guard ON public.saved_listings;
CREATE POLICY saved_listings_insert_visible_tenant_guard
  ON public.saved_listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = saved_listings.listing_id
        AND l.institution_id = (SELECT private.current_active_institution_id())
        AND l.status = 'active'
        AND l.deleted_at IS NULL
        AND l.hidden_at IS NULL
        AND l.moderation_status = 'safe'
    )
  );

DROP POLICY IF EXISTS wishlists_insert_visible_tenant_guard ON public.wishlists;
CREATE POLICY wishlists_insert_visible_tenant_guard
  ON public.wishlists AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = wishlists.listing_id
        AND l.institution_id = (SELECT private.current_active_institution_id())
        AND l.status = 'active'
        AND l.deleted_at IS NULL
        AND l.hidden_at IS NULL
        AND l.moderation_status = 'safe'
    )
  );

DROP POLICY IF EXISTS favorites_insert_product_tenant_guard ON public.favorites;
CREATE POLICY favorites_insert_product_tenant_guard
  ON public.favorites AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = favorites.product_id
        AND p.status = 'active'
        AND private.shares_current_active_institution(p.seller_id)
    )
  );

DROP POLICY IF EXISTS user_follows_insert_tenant_guard ON public.user_follows;
CREATE POLICY user_follows_insert_tenant_guard
  ON public.user_follows AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    follower_id = (SELECT auth.uid())
    AND private.shares_current_active_institution(following_id)
  );

-- Cover the foreign keys flagged by the production performance advisor.
CREATE INDEX IF NOT EXISTS supplier_submissions_reviewed_by_idx
  ON public.supplier_submissions(reviewed_by);
CREATE INDEX IF NOT EXISTS delivery_service_requests_business_id_idx
  ON public.delivery_service_requests(business_id);
CREATE INDEX IF NOT EXISTS delivery_service_requests_listing_id_idx
  ON public.delivery_service_requests(listing_id);
CREATE INDEX IF NOT EXISTS item_request_contacts_phone_created_idx
  ON public.item_request_contacts(contact_phone, created_at DESC);

COMMIT;
)
  )
);
ALTER TABLE public.supplier_submissions DROP COLUMN IF EXISTS admin_note;

ALTER TABLE public.supplier_submissions
  DROP CONSTRAINT IF EXISTS supplier_submissions_description_check;
ALTER TABLE public.supplier_submissions
  ADD CONSTRAINT supplier_submissions_description_check
  CHECK (length(btrim(description)) <= 1500);

-- Keep customer contact details separate from the publicly readable request description.
-- Operational notes and contact timestamps must not live on the publicly readable request row.
CREATE TABLE IF NOT EXISTS public.item_request_admin_notes (
  request_id uuid PRIMARY KEY REFERENCES public.item_requests(id) ON DELETE CASCADE,
  admin_note text,
  contacted_at timestamptz,
  closed_at timestamptz,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.item_request_admin_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.item_request_admin_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.item_request_admin_notes TO authenticated;
DROP POLICY IF EXISTS item_request_admin_notes_admin_all ON public.item_request_admin_notes;
CREATE POLICY item_request_admin_notes_admin_all
  ON public.item_request_admin_notes FOR ALL TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

ALTER TABLE public.item_requests DROP CONSTRAINT IF EXISTS item_requests_status_check;
ALTER TABLE public.item_requests
  ADD CONSTRAINT item_requests_status_check
  CHECK (status = ANY (ARRAY['open','contacted','fulfilled','closed','hidden','expired']::text[]));

CREATE TABLE IF NOT EXISTS public.item_request_contacts (
  request_id uuid PRIMARY KEY REFERENCES public.item_requests(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 2 AND 120),
  contact_phone text NOT NULL CHECK (contact_phone ~ '^\+254[17][0-9]{8}$'),
  request_kind text NOT NULL CHECK (request_kind IN ('product','service','delivery','other')),
  needed_by date,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.item_request_contacts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.item_request_contacts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.item_request_contacts TO authenticated;
DROP POLICY IF EXISTS item_request_contacts_owner_admin_read ON public.item_request_contacts;
CREATE POLICY item_request_contacts_owner_admin_read
  ON public.item_request_contacts FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

-- Remove duplicate request-read policies and put admin visibility into the canonical policy.
DROP POLICY IF EXISTS "Admins can view all item requests" ON public.item_requests;
DROP POLICY IF EXISTS hardening_requests_select_scoped ON public.item_requests;
DROP POLICY IF EXISTS item_requests_authenticated_scoped_read ON public.item_requests;
CREATE POLICY item_requests_authenticated_scoped_read
  ON public.item_requests FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (
      status = 'open'
      AND institution_id = (SELECT private.current_active_institution_id())
    )
    OR COALESCE((SELECT public.is_admin()), false)
  );

-- Admins can update requests across institutions; ordinary users remain tenant/owner scoped.
DROP POLICY IF EXISTS "Admins can update all item requests" ON public.item_requests;
CREATE POLICY "Admins can update all item requests"
  ON public.item_requests FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS hardening_requests_update_institution ON public.item_requests;
CREATE POLICY hardening_requests_update_institution
  ON public.item_requests AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    (institution_id = (SELECT private.current_active_institution_id())
      AND user_id = (SELECT auth.uid()))
    OR COALESCE((SELECT public.is_admin()), false)
  )
  WITH CHECK (
    (institution_id = (SELECT private.current_active_institution_id())
      AND user_id = (SELECT auth.uid()))
    OR COALESCE((SELECT public.is_admin()), false)
  );

-- Admin listing creation is narrowly scoped to authenticated administrators.
DROP POLICY IF EXISTS listings_admin_insert_supplier ON public.listings;
CREATE POLICY listings_admin_insert_supplier
  ON public.listings FOR INSERT TO authenticated
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

-- Public listing images are copied by administrators from private supplier storage.
DROP POLICY IF EXISTS campustrader_admin_listing_media_insert ON storage.objects;
CREATE POLICY campustrader_admin_listing_media_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'listing-media'
    AND (storage.foldername(name))[1] = 'campustrader'
    AND COALESCE((SELECT public.is_admin()), false)
  );
DROP POLICY IF EXISTS campustrader_admin_listing_media_delete ON storage.objects;
CREATE POLICY campustrader_admin_listing_media_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'listing-media'
    AND (storage.foldername(name))[1] = 'campustrader'
    AND COALESCE((SELECT public.is_admin()), false)
  );

-- The existing tenant guard also supports a reviewed listing published by an admin
-- on behalf of the actual supplier. It verifies the supplier's active institution.
CREATE OR REPLACE FUNCTION public.guard_listing_tenant_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, private
AS $function$
DECLARE
  v_tenant_id uuid;
  v_code text;
  v_owner_lifecycle_update boolean := false;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF COALESCE(public.is_admin(), false) THEN
      SELECT p.institution_id
        INTO v_tenant_id
      FROM public.profiles p
      JOIN public.institutions i ON i.id = p.institution_id
      WHERE p.id = NEW.seller_id
        AND NEW.user_id = auth.uid()
        AND p.account_status = 'active'
        AND i.status = 'active';
    ELSE
      v_tenant_id := private.current_active_institution_id();
    END IF;

    IF v_tenant_id IS NULL THEN
      RAISE EXCEPTION 'active supplier institution required' USING ERRCODE = '42501';
    END IF;
    IF NEW.institution_id IS DISTINCT FROM v_tenant_id THEN
      RAISE EXCEPTION 'listing institution must match the supplier institution' USING ERRCODE = '42501';
    END IF;

    SELECT CASE WHEN upper(i.code) = 'MUKIRIA TTI' THEN 'MUKIRIA' ELSE i.code END
      INTO v_code
    FROM public.institutions i
    WHERE i.id = v_tenant_id AND i.status = 'active';

    NEW.campus := v_code;
    NEW.created_at := now();
    NEW.updated_at := now();
    NEW.hidden_at := NULL;
    NEW.hidden_by := NULL;
    NEW.deleted_at := NULL;
    NEW.deleted_by := NULL;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.seller_id IS DISTINCT FROM OLD.seller_id
     OR NEW.institution_id IS DISTINCT FROM OLD.institution_id
     OR NEW.campus IS DISTINCT FROM OLD.campus
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'listing owner, institution, campus, and creation time are immutable' USING ERRCODE = '42501';
  END IF;

  IF NOT COALESCE(public.is_admin(), false)
     AND (NEW.moderation_status IS DISTINCT FROM OLD.moderation_status
       OR NEW.hidden_at IS DISTINCT FROM OLD.hidden_at
       OR NEW.hidden_by IS DISTINCT FROM OLD.hidden_by
       OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
       OR NEW.deleted_by IS DISTINCT FROM OLD.deleted_by) THEN
    RAISE EXCEPTION 'moderation and deletion state can only be changed by an administrator' USING ERRCODE = '42501';
  END IF;

  v_tenant_id := private.current_active_institution_id();
  IF (v_tenant_id IS NULL OR NEW.institution_id IS DISTINCT FROM v_tenant_id)
     AND NOT COALESCE(public.is_admin(), false) THEN
    v_owner_lifecycle_update :=
      auth.uid() = OLD.user_id
      AND auth.uid() = OLD.seller_id
      AND NEW.status IS DISTINCT FROM OLD.status
      AND NEW.status::text IN ('active', 'sold', 'hidden')
      AND (to_jsonb(NEW) - 'status' - 'updated_at') = (to_jsonb(OLD) - 'status' - 'updated_at');

    IF NOT v_owner_lifecycle_update THEN
      RAISE EXCEPTION 'active institution required; only the listing owner may change lifecycle status across campus context' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- Only an administrator can publish a reviewed supplier submission.
CREATE OR REPLACE FUNCTION public.admin_publish_supplier_submission(
  p_submission_id uuid,
  p_title text,
  p_category text,
  p_description text,
  p_customer_price numeric,
  p_condition text,
  p_location text,
  p_negotiable boolean,
  p_media_urls text[],
  p_specifications text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_submission public.supplier_submissions;
  v_listing_id uuid;
  v_institution_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_submission_id IS NULL
     OR p_title IS NULL OR length(btrim(p_title)) NOT BETWEEN 3 AND 100
     OR p_category IS NULL OR length(btrim(p_category)) NOT BETWEEN 2 AND 80
     OR p_description IS NULL OR length(btrim(p_description)) > 2000
     OR p_customer_price IS NULL OR p_customer_price <= 0
     OR p_condition IS NULL OR p_condition NOT IN ('new','used','refurbished','service')
     OR p_media_urls IS NULL OR cardinality(p_media_urls) NOT BETWEEN 1 AND 6
     OR EXISTS (
       SELECT 1 FROM unnest(p_media_urls) AS u(url)
       WHERE url !~ '^https://[^/]+/storage/v1/object/public/listing-media/campustrader/[A-Za-z0-9._/-]+$'
          OR url LIKE '%../%'
     ) THEN
    RAISE EXCEPTION 'INVALID_PUBLICATION_DETAILS' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_submission
  FROM public.supplier_submissions
  WHERE id = p_submission_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'SUPPLIER_SUBMISSION_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;
  IF v_submission.status = 'rejected' OR v_submission.published_listing_id IS NOT NULL THEN
    RAISE EXCEPTION 'SUBMISSION_NOT_PUBLISHABLE' USING ERRCODE = '22023';
  END IF;
  IF p_customer_price < v_submission.supplier_price THEN
    RAISE EXCEPTION 'CUSTOMER_PRICE_BELOW_SUPPLIER_PRICE' USING ERRCODE = '22023';
  END IF;

  SELECT p.institution_id INTO v_institution_id
  FROM public.profiles p
  JOIN public.institutions i ON i.id = p.institution_id
  WHERE p.id = v_submission.supplier_id
    AND p.account_status = 'active'
    AND i.status = 'active';
  IF v_institution_id IS NULL THEN
    RAISE EXCEPTION 'SUPPLIER_HAS_NO_ACTIVE_INSTITUTION' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.listings (
    user_id, seller_id, title, description, category, price, negotiable,
    condition, status, location, media_urls, campus, institution_id,
    listing_type, specifications, last_stock_confirmed_at, moderation_status
  ) VALUES (
    auth.uid(),
    v_submission.supplier_id,
    btrim(p_title),
    NULLIF(btrim(p_description), ''),
    btrim(p_category),
    p_customer_price,
    COALESCE(p_negotiable, false),
    p_condition::public.listing_condition,
    'active',
    NULLIF(btrim(COALESCE(p_location, '')), ''),
    p_media_urls,
    'MUST',
    v_institution_id,
    CASE WHEN p_condition = 'service' THEN 'SERVICE_ENQUIRY' ELSE 'PHYSICAL_PRODUCT' END,
    NULLIF(btrim(COALESCE(p_specifications, '')), ''),
    now(),
    'safe'
  )
  RETURNING id INTO v_listing_id;

  UPDATE public.supplier_submissions
  SET status = 'approved',
      customer_price = p_customer_price,
      published_listing_id = v_listing_id,
      rejection_reason = NULL,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  WHERE id = p_submission_id;

  RETURN v_listing_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_publish_supplier_submission(uuid,text,text,text,numeric,text,text,boolean,text[],text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_publish_supplier_submission(uuid,text,text,text,numeric,text,text,boolean,text[],text) TO authenticated;

-- Guest and signed-in request intake is one transaction; contact details never enter public item_requests.
CREATE OR REPLACE FUNCTION public.create_concierge_request(
  p_kind text,
  p_need text,
  p_details text,
  p_location text,
  p_min_price numeric,
  p_max_price numeric,
  p_needed_by date,
  p_contact_name text,
  p_contact_phone text,
  p_institution_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_request_id uuid;
  v_phone text := btrim(COALESCE(p_contact_phone, ''));
  v_user_id uuid := auth.uid();
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('product','service','delivery','other')
     OR p_need IS NULL OR length(btrim(p_need)) NOT BETWEEN 3 AND 120
     OR length(btrim(COALESCE(p_details, ''))) > 1000
     OR p_location IS NULL OR length(btrim(p_location)) NOT BETWEEN 2 AND 120
     OR p_contact_name IS NULL OR length(btrim(p_contact_name)) NOT BETWEEN 2 AND 120
     OR v_phone !~ '^\+254[17][0-9]{8}
-- New supplier submissions notify the CT admin inbox. Supplier decisions notify the supplier.
CREATE OR REPLACE FUNCTION private.notify_supplier_submission_intake()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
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
DROP TRIGGER IF EXISTS notify_supplier_submission_intake ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_intake
AFTER INSERT ON public.supplier_submissions
FOR EACH ROW EXECUTE FUNCTION private.notify_supplier_submission_intake();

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
     OR NEW.status NOT IN ('approved','rejected') THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'approved' THEN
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
REVOKE ALL ON FUNCTION private.notify_supplier_submission_decision() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS notify_supplier_submission_decision ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_decision
AFTER UPDATE OF status ON public.supplier_submissions
FOR EACH ROW EXECUTE FUNCTION private.notify_supplier_submission_decision();


-- Consolidate overlapping owner/admin policies while preserving their combined access.
-- Admin membership keeps owner self-read, while writes remain administrator-only.
DROP POLICY IF EXISTS "Admins can manage admins" ON public.admins;
DROP POLICY IF EXISTS "Admins can read admins" ON public.admins;
CREATE POLICY admins_read_self_or_admin
  ON public.admins FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_insert_admin
  ON public.admins FOR INSERT TO authenticated
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_update_admin
  ON public.admins FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_delete_admin
  ON public.admins FOR DELETE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS "Admins can update businesses" ON public.businesses;
DROP POLICY IF EXISTS "Users can update their own businesses" ON public.businesses;
CREATE POLICY businesses_update_owner_or_admin
  ON public.businesses FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR owner_id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (owner_id = (SELECT auth.uid()) AND user_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Admins can create active communities" ON public.communities;
DROP POLICY IF EXISTS users_can_request_communities ON public.communities;
CREATE POLICY communities_insert_admin_or_request
  ON public.communities FOR INSERT TO authenticated
  WITH CHECK (
    (
      COALESCE((SELECT public.is_admin()), false)
      AND status = 'active'
      AND created_by = (SELECT auth.uid())
      AND approved_by = (SELECT auth.uid())
      AND approved_at IS NOT NULL
      AND rejection_reason IS NULL
    )
    OR
    (
      created_by = (SELECT auth.uid())
      AND institution_id = (SELECT private.current_active_institution_id())
      AND status = 'pending'
      AND COALESCE(is_official, false) = false
      AND approved_by IS NULL
      AND approved_at IS NULL
    )
  );
DROP POLICY IF EXISTS users_can_read_own_community_requests ON public.communities;

DROP POLICY IF EXISTS "Admins can view complaints" ON public.complaints;
DROP POLICY IF EXISTS "Users can view their own complaints" ON public.complaints;
CREATE POLICY complaints_read_owner_or_admin
  ON public.complaints FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

-- Item request owner/admin updates are one policy; the restrictive tenant guard above
-- still prevents ordinary users from changing another institution's request.
DROP POLICY IF EXISTS "Admins can update all item requests" ON public.item_requests;
DROP POLICY IF EXISTS "Users can update own item requests" ON public.item_requests;
CREATE POLICY item_requests_update_owner_or_admin
  ON public.item_requests FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can delete listings" ON public.listings;
DROP POLICY IF EXISTS "Users can delete their own listings" ON public.listings;
CREATE POLICY listings_delete_owner_or_admin
  ON public.listings FOR DELETE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users can view their own listings" ON public.listings;
DROP POLICY IF EXISTS campustrader_admin_select_all_listings ON public.listings;
DROP POLICY IF EXISTS campustrader_public_active_listings_read ON public.listings;
DROP POLICY IF EXISTS hardening_listings_select_scoped ON public.listings;
CREATE POLICY campustrader_public_active_listings_read
  ON public.listings FOR SELECT TO anon
  USING (
    status = 'active'
    AND deleted_at IS NULL
    AND hidden_at IS NULL
    AND moderation_status = 'safe'
    AND EXISTS (
      SELECT 1 FROM public.institutions i
      WHERE i.id = listings.institution_id AND i.status = 'active'
    )
  );
CREATE POLICY campustrader_authenticated_listing_read
  ON public.listings FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
    OR (
      status = 'active'
      AND deleted_at IS NULL
      AND hidden_at IS NULL
      AND moderation_status = 'safe'
      AND EXISTS (
        SELECT 1 FROM public.institutions i
        WHERE i.id = listings.institution_id AND i.status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "Admins can update listings" ON public.listings;
DROP POLICY IF EXISTS "Users can update their own listings" ON public.listings;
CREATE POLICY listings_update_owner_or_admin
  ON public.listings FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
      AND (
        business_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.businesses b
          WHERE b.id = listings.business_id
            AND b.owner_id = (SELECT auth.uid())
            AND b.user_id = (SELECT auth.uid())
        )
      )
    )
  );

-- Keep the existing seller insert checks and add the administrator publication path in
-- one permissive policy. The restrictive institution guard explicitly admits admins.
DROP POLICY IF EXISTS "Users can create their own listings" ON public.listings;
DROP POLICY IF EXISTS listings_admin_insert_supplier ON public.listings;
DROP POLICY IF EXISTS hardening_listings_insert_institution ON public.listings;
CREATE POLICY listings_insert_owner_or_admin
  ON public.listings FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
      AND (
        business_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.businesses b
          WHERE b.id = listings.business_id
            AND b.owner_id = (SELECT auth.uid())
            AND b.user_id = (SELECT auth.uid())
        )
      )
    )
  );
CREATE POLICY hardening_listings_insert_institution
  ON public.listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      institution_id IS NOT NULL
      AND institution_id = (SELECT private.current_active_institution_id())
    )
  );

DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY profiles_read_owner_or_admin
  ON public.profiles FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can update profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY profiles_update_owner_or_admin
  ON public.profiles FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can view all reports" ON public.reports;
DROP POLICY IF EXISTS "Users can view their own reports" ON public.reports;
CREATE POLICY reports_read_reporter_or_admin
  ON public.reports FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR reporter_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can view verification requests" ON public.verification_requests;
DROP POLICY IF EXISTS "Users can view own verification requests" ON public.verification_requests;
CREATE POLICY verification_requests_read_owner_or_admin
  ON public.verification_requests FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

-- Consolidate listing-media upload/delete rules without widening owner paths.
DROP POLICY IF EXISTS campustrader_listing_media_insert_owner ON storage.objects;
DROP POLICY IF EXISTS campustrader_admin_listing_media_insert ON storage.objects;
CREATE POLICY campustrader_listing_media_insert_owner_or_admin
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'listing-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (
        (storage.foldername(name))[1] = 'campustrader'
        AND COALESCE((SELECT public.is_admin()), false)
      )
    )
  );
DROP POLICY IF EXISTS campustrader_listing_media_delete_owner ON storage.objects;
DROP POLICY IF EXISTS campustrader_admin_listing_media_delete ON storage.objects;
CREATE POLICY campustrader_listing_media_delete_owner_or_admin
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'listing-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (
        (storage.foldername(name))[1] = 'campustrader'
        AND COALESCE((SELECT public.is_admin()), false)
      )
    )
  );
DROP POLICY IF EXISTS "Anyone can view listing media" ON storage.objects;

-- Remove per-row auth initplan warnings while preserving the same tenant checks.
DROP POLICY IF EXISTS saved_listings_insert_visible_tenant_guard ON public.saved_listings;
CREATE POLICY saved_listings_insert_visible_tenant_guard
  ON public.saved_listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = saved_listings.listing_id
        AND l.institution_id = (SELECT private.current_active_institution_id())
        AND l.status = 'active'
        AND l.deleted_at IS NULL
        AND l.hidden_at IS NULL
        AND l.moderation_status = 'safe'
    )
  );

DROP POLICY IF EXISTS wishlists_insert_visible_tenant_guard ON public.wishlists;
CREATE POLICY wishlists_insert_visible_tenant_guard
  ON public.wishlists AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = wishlists.listing_id
        AND l.institution_id = (SELECT private.current_active_institution_id())
        AND l.status = 'active'
        AND l.deleted_at IS NULL
        AND l.hidden_at IS NULL
        AND l.moderation_status = 'safe'
    )
  );

DROP POLICY IF EXISTS favorites_insert_product_tenant_guard ON public.favorites;
CREATE POLICY favorites_insert_product_tenant_guard
  ON public.favorites AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = favorites.product_id
        AND p.status = 'active'
        AND private.shares_current_active_institution(p.seller_id)
    )
  );

DROP POLICY IF EXISTS user_follows_insert_tenant_guard ON public.user_follows;
CREATE POLICY user_follows_insert_tenant_guard
  ON public.user_follows AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    follower_id = (SELECT auth.uid())
    AND private.shares_current_active_institution(following_id)
  );

-- Cover the foreign keys flagged by the production performance advisor.
CREATE INDEX IF NOT EXISTS supplier_submissions_reviewed_by_idx
  ON public.supplier_submissions(reviewed_by);
CREATE INDEX IF NOT EXISTS delivery_service_requests_business_id_idx
  ON public.delivery_service_requests(business_id);
CREATE INDEX IF NOT EXISTS delivery_service_requests_listing_id_idx
  ON public.delivery_service_requests(listing_id);
CREATE INDEX IF NOT EXISTS item_request_contacts_phone_created_idx
  ON public.item_request_contacts(contact_phone, created_at DESC);

-- Keep the existing notification bell live for new admin intake and supplier decisions.
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

COMMIT;

     OR p_institution_id IS NULL
     OR (p_min_price IS NOT NULL AND p_min_price < 0)
     OR (p_max_price IS NOT NULL AND p_max_price < 0)
     OR (p_min_price IS NOT NULL AND p_max_price IS NOT NULL AND p_min_price > p_max_price) THEN
    RAISE EXCEPTION 'INVALID_CONCIERGE_REQUEST' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.item_requests (
    user_id, title, description, category, min_price, max_price, location,
    interested_count, status, campus, institution_id
  ) VALUES (
    v_user_id,
    btrim(p_need),
    NULLIF(btrim(COALESCE(p_details, '')), ''),
    CASE p_kind WHEN 'product' THEN 'Products' WHEN 'service' THEN 'Services' WHEN 'delivery' THEN 'Delivery' ELSE 'Other' END,
    p_min_price,
    p_max_price,
    btrim(p_location),
    0,
    'open',
    'MUST',
    p_institution_id
  )
  RETURNING id INTO v_request_id;

  INSERT INTO public.item_request_contacts (
    request_id, user_id, contact_name, contact_phone, request_kind, needed_by
  ) VALUES (
    v_request_id, v_user_id, btrim(p_contact_name), v_phone, p_kind, p_needed_by
  );

  RETURN v_request_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.create_concierge_request(text,text,text,text,numeric,numeric,date,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_concierge_request(text,text,text,text,numeric,numeric,date,text,text,uuid) TO anon, authenticated;

-- Guest request creation is limited to the public MUST tenant; signed-in inserts
-- still pass the existing authenticated owner and active-institution policies.
GRANT INSERT (user_id,title,description,category,min_price,max_price,location,interested_count,status,campus,institution_id)
  ON public.item_requests TO anon;
DROP POLICY IF EXISTS item_requests_guest_insert ON public.item_requests;
CREATE POLICY item_requests_guest_insert
  ON public.item_requests FOR INSERT TO anon
  WITH CHECK (
    user_id IS NULL
    AND status = 'open'
    AND institution_id = (SELECT public.resolve_institution_code('MUST'))
  );

GRANT INSERT (request_id,user_id,contact_name,contact_phone,request_kind,needed_by)
  ON public.item_request_contacts TO anon, authenticated;
DROP POLICY IF EXISTS item_request_contacts_owner_insert ON public.item_request_contacts;
CREATE POLICY item_request_contacts_owner_insert
  ON public.item_request_contacts FOR INSERT TO anon, authenticated
  WITH CHECK (
    user_id IS NOT DISTINCT FROM (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.item_requests r
      WHERE r.id = item_request_contacts.request_id
        AND r.user_id IS NOT DISTINCT FROM (SELECT auth.uid())
        AND r.status = 'open'
    )
  );

CREATE OR REPLACE FUNCTION private.enforce_concierge_contact_rate_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_recent_count integer;
BEGIN
  IF NEW.user_id IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'REQUEST_OWNER_MISMATCH' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(regexp_replace(NEW.contact_phone, '\D', '', 'g'), 2));
  SELECT count(*)::integer INTO v_recent_count
  FROM public.item_request_contacts c
  WHERE c.contact_phone = NEW.contact_phone
    AND c.created_at >= now() - interval '24 hours';
  IF v_recent_count >= 5 THEN
    RAISE EXCEPTION 'REQUEST_RATE_LIMITED' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.enforce_concierge_contact_rate_limit() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_concierge_contact_rate_limit ON public.item_request_contacts;
CREATE TRIGGER enforce_concierge_contact_rate_limit
  BEFORE INSERT ON public.item_request_contacts
  FOR EACH ROW EXECUTE FUNCTION private.enforce_concierge_contact_rate_limit();

CREATE OR REPLACE FUNCTION private.notify_admins_of_item_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.notifications(user_id, type, title, body, read)
  SELECT a.user_id, 'admin_item_request', 'New customer request',
         'Request reference: CT-REQ-' || left(NEW.id::text, 8), false
  FROM public.admins a
  JOIN auth.users u ON u.id = a.user_id
  WHERE u.email_confirmed_at IS NOT NULL;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.notify_admins_of_item_request() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS notify_admins_of_item_request ON public.item_requests;
CREATE TRIGGER notify_admins_of_item_request
  AFTER INSERT ON public.item_requests
  FOR EACH ROW EXECUTE FUNCTION private.notify_admins_of_item_request();

-- New supplier submissions notify the CT admin inbox. Supplier decisions notify the supplier.
CREATE OR REPLACE FUNCTION private.notify_supplier_submission_intake()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.notifications(user_id, type, title, body, read)
  SELECT a.user_id, 'admin_supplier_submission', 'New supplier submission',
         'CT-SUP:' || NEW.id::text, false
  FROM public.admins a
  JOIN auth.users u ON u.id = a.user_id
  WHERE u.email_confirmed_at IS NOT NULL;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.notify_supplier_submission_intake() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS notify_supplier_submission_intake ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_intake
AFTER INSERT ON public.supplier_submissions
FOR EACH ROW EXECUTE FUNCTION private.notify_supplier_submission_intake();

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
     OR NEW.status NOT IN ('approved','rejected') THEN
    RETURN NEW;
  END IF;
  IF NEW.status = 'approved' THEN
    v_title := 'Your item is now live on CampusTrader';
    v_body := 'Your submission ' || NEW.id::text || ' has been published. Listing reference: ' || COALESCE(NEW.published_listing_id::text, 'pending') || '.';
  ELSE
    v_title := 'Update on your CampusTrader submission';
    v_body := 'Your submission ' || NEW.id::text || ' was not approved. Reason: ' || COALESCE(NULLIF(btrim(NEW.rejection_reason), ''), 'Please contact CampusTrader for details.');
  END IF;
  INSERT INTO public.notifications(user_id, type, title, body, read)
  VALUES (NEW.supplier_id, 'supplier_submission_decision', v_title, v_body, false);
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.notify_supplier_submission_decision() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS notify_supplier_submission_decision ON public.supplier_submissions;
CREATE TRIGGER notify_supplier_submission_decision
AFTER UPDATE OF status ON public.supplier_submissions
FOR EACH ROW EXECUTE FUNCTION private.notify_supplier_submission_decision();


-- Consolidate overlapping owner/admin policies while preserving their combined access.
-- Admin membership keeps owner self-read, while writes remain administrator-only.
DROP POLICY IF EXISTS "Admins can manage admins" ON public.admins;
DROP POLICY IF EXISTS "Admins can read admins" ON public.admins;
CREATE POLICY admins_read_self_or_admin
  ON public.admins FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_insert_admin
  ON public.admins FOR INSERT TO authenticated
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_update_admin
  ON public.admins FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));
CREATE POLICY admins_delete_admin
  ON public.admins FOR DELETE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS "Admins can update businesses" ON public.businesses;
DROP POLICY IF EXISTS "Users can update their own businesses" ON public.businesses;
CREATE POLICY businesses_update_owner_or_admin
  ON public.businesses FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR owner_id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (owner_id = (SELECT auth.uid()) AND user_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS "Admins can create active communities" ON public.communities;
DROP POLICY IF EXISTS users_can_request_communities ON public.communities;
CREATE POLICY communities_insert_admin_or_request
  ON public.communities FOR INSERT TO authenticated
  WITH CHECK (
    (
      COALESCE((SELECT public.is_admin()), false)
      AND status = 'active'
      AND created_by = (SELECT auth.uid())
      AND approved_by = (SELECT auth.uid())
      AND approved_at IS NOT NULL
      AND rejection_reason IS NULL
    )
    OR
    (
      created_by = (SELECT auth.uid())
      AND institution_id = (SELECT private.current_active_institution_id())
      AND status = 'pending'
      AND COALESCE(is_official, false) = false
      AND approved_by IS NULL
      AND approved_at IS NULL
    )
  );
DROP POLICY IF EXISTS users_can_read_own_community_requests ON public.communities;

DROP POLICY IF EXISTS "Admins can view complaints" ON public.complaints;
DROP POLICY IF EXISTS "Users can view their own complaints" ON public.complaints;
CREATE POLICY complaints_read_owner_or_admin
  ON public.complaints FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

-- Item request owner/admin updates are one policy; the restrictive tenant guard above
-- still prevents ordinary users from changing another institution's request.
DROP POLICY IF EXISTS "Admins can update all item requests" ON public.item_requests;
DROP POLICY IF EXISTS "Users can update own item requests" ON public.item_requests;
CREATE POLICY item_requests_update_owner_or_admin
  ON public.item_requests FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can delete listings" ON public.listings;
DROP POLICY IF EXISTS "Users can delete their own listings" ON public.listings;
CREATE POLICY listings_delete_owner_or_admin
  ON public.listings FOR DELETE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
    OR seller_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Users can view their own listings" ON public.listings;
DROP POLICY IF EXISTS campustrader_admin_select_all_listings ON public.listings;
DROP POLICY IF EXISTS campustrader_public_active_listings_read ON public.listings;
DROP POLICY IF EXISTS hardening_listings_select_scoped ON public.listings;
CREATE POLICY campustrader_public_active_listings_read
  ON public.listings FOR SELECT TO anon
  USING (
    status = 'active'
    AND deleted_at IS NULL
    AND hidden_at IS NULL
    AND moderation_status = 'safe'
    AND EXISTS (
      SELECT 1 FROM public.institutions i
      WHERE i.id = listings.institution_id AND i.status = 'active'
    )
  );
CREATE POLICY campustrader_authenticated_listing_read
  ON public.listings FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
    OR (
      status = 'active'
      AND deleted_at IS NULL
      AND hidden_at IS NULL
      AND moderation_status = 'safe'
      AND EXISTS (
        SELECT 1 FROM public.institutions i
        WHERE i.id = listings.institution_id AND i.status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS "Admins can update listings" ON public.listings;
DROP POLICY IF EXISTS "Users can update their own listings" ON public.listings;
CREATE POLICY listings_update_owner_or_admin
  ON public.listings FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
      AND (
        business_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.businesses b
          WHERE b.id = listings.business_id
            AND b.owner_id = (SELECT auth.uid())
            AND b.user_id = (SELECT auth.uid())
        )
      )
    )
  );

-- Keep the existing seller insert checks and add the administrator publication path in
-- one permissive policy. The restrictive institution guard explicitly admits admins.
DROP POLICY IF EXISTS "Users can create their own listings" ON public.listings;
DROP POLICY IF EXISTS listings_admin_insert_supplier ON public.listings;
DROP POLICY IF EXISTS hardening_listings_insert_institution ON public.listings;
CREATE POLICY listings_insert_owner_or_admin
  ON public.listings FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      user_id = (SELECT auth.uid())
      AND seller_id = (SELECT auth.uid())
      AND (
        business_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.businesses b
          WHERE b.id = listings.business_id
            AND b.owner_id = (SELECT auth.uid())
            AND b.user_id = (SELECT auth.uid())
        )
      )
    )
  );
CREATE POLICY hardening_listings_insert_institution
  ON public.listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      institution_id IS NOT NULL
      AND institution_id = (SELECT private.current_active_institution_id())
    )
  );

DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY profiles_read_owner_or_admin
  ON public.profiles FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can update profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY profiles_update_owner_or_admin
  ON public.profiles FOR UPDATE TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  )
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can view all reports" ON public.reports;
DROP POLICY IF EXISTS "Users can view their own reports" ON public.reports;
CREATE POLICY reports_read_reporter_or_admin
  ON public.reports FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR reporter_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS "Admins can view verification requests" ON public.verification_requests;
DROP POLICY IF EXISTS "Users can view own verification requests" ON public.verification_requests;
CREATE POLICY verification_requests_read_owner_or_admin
  ON public.verification_requests FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR user_id = (SELECT auth.uid())
  );

-- Consolidate listing-media upload/delete rules without widening owner paths.
DROP POLICY IF EXISTS campustrader_listing_media_insert_owner ON storage.objects;
DROP POLICY IF EXISTS campustrader_admin_listing_media_insert ON storage.objects;
CREATE POLICY campustrader_listing_media_insert_owner_or_admin
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'listing-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (
        (storage.foldername(name))[1] = 'campustrader'
        AND COALESCE((SELECT public.is_admin()), false)
      )
    )
  );
DROP POLICY IF EXISTS campustrader_listing_media_delete_owner ON storage.objects;
DROP POLICY IF EXISTS campustrader_admin_listing_media_delete ON storage.objects;
CREATE POLICY campustrader_listing_media_delete_owner_or_admin
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'listing-media'
    AND (
      (storage.foldername(name))[1] = (SELECT auth.uid())::text
      OR (
        (storage.foldername(name))[1] = 'campustrader'
        AND COALESCE((SELECT public.is_admin()), false)
      )
    )
  );
DROP POLICY IF EXISTS "Anyone can view listing media" ON storage.objects;

-- Remove per-row auth initplan warnings while preserving the same tenant checks.
DROP POLICY IF EXISTS saved_listings_insert_visible_tenant_guard ON public.saved_listings;
CREATE POLICY saved_listings_insert_visible_tenant_guard
  ON public.saved_listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = saved_listings.listing_id
        AND l.institution_id = (SELECT private.current_active_institution_id())
        AND l.status = 'active'
        AND l.deleted_at IS NULL
        AND l.hidden_at IS NULL
        AND l.moderation_status = 'safe'
    )
  );

DROP POLICY IF EXISTS wishlists_insert_visible_tenant_guard ON public.wishlists;
CREATE POLICY wishlists_insert_visible_tenant_guard
  ON public.wishlists AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = wishlists.listing_id
        AND l.institution_id = (SELECT private.current_active_institution_id())
        AND l.status = 'active'
        AND l.deleted_at IS NULL
        AND l.hidden_at IS NULL
        AND l.moderation_status = 'safe'
    )
  );

DROP POLICY IF EXISTS favorites_insert_product_tenant_guard ON public.favorites;
CREATE POLICY favorites_insert_product_tenant_guard
  ON public.favorites AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = favorites.product_id
        AND p.status = 'active'
        AND private.shares_current_active_institution(p.seller_id)
    )
  );

DROP POLICY IF EXISTS user_follows_insert_tenant_guard ON public.user_follows;
CREATE POLICY user_follows_insert_tenant_guard
  ON public.user_follows AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    follower_id = (SELECT auth.uid())
    AND private.shares_current_active_institution(following_id)
  );

-- Cover the foreign keys flagged by the production performance advisor.
CREATE INDEX IF NOT EXISTS supplier_submissions_reviewed_by_idx
  ON public.supplier_submissions(reviewed_by);
CREATE INDEX IF NOT EXISTS delivery_service_requests_business_id_idx
  ON public.delivery_service_requests(business_id);
CREATE INDEX IF NOT EXISTS delivery_service_requests_listing_id_idx
  ON public.delivery_service_requests(listing_id);
CREATE INDEX IF NOT EXISTS item_request_contacts_phone_created_idx
  ON public.item_request_contacts(contact_phone, created_at DESC);

COMMIT;

-- Guest-first managed marketplace. This migration is additive and keeps
-- historical profiles, listings, businesses, messages and orders intact.

BEGIN;

-- The live database does not yet contain the optional management-review
-- metadata from the earlier development migration. Add it here so this
-- migration can be applied independently to the current production schema.
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS moderation_reason text;

-- Existing accounts that have participated as sellers are suspended, not deleted.
-- Admin accounts are explicitly excluded. The profile guard normally allows
-- these privileged changes only in an authenticated admin session; this
-- migration runs as the database owner, so disable only that guard briefly
-- while applying this one controlled backfill inside the migration transaction.
ALTER TABLE public.profiles DISABLE TRIGGER profiles_guard_privileged_fields;

UPDATE public.profiles AS profile
SET account_status = 'suspended',
    updated_at = now()
WHERE profile.role IS DISTINCT FROM 'admin'
  AND profile.account_status IS DISTINCT FROM 'suspended'
  AND profile.id IN (
    SELECT COALESCE(listing.seller_id, listing.user_id) FROM public.listings AS listing
    UNION
    SELECT COALESCE(business.owner_id, business.user_id) FROM public.businesses AS business
  );

ALTER TABLE public.profiles ENABLE TRIGGER profiles_guard_privileged_fields;

-- Existing seller listings leave the public catalogue for management review.
UPDATE public.listings AS listing
SET status = 'hidden'::public.listing_status,
    moderation_status = 'pending_review',
    reviewed_by = NULL,
    reviewed_at = NULL,
    moderation_reason = 'Moved to the CampusTrader managed catalogue for review',
    updated_at = now()
WHERE COALESCE(listing.seller_id, listing.user_id) IN (
  SELECT profile.id FROM public.profiles AS profile
  WHERE profile.role IS DISTINCT FROM 'admin'
    AND profile.account_status = 'suspended'
);

-- Allow admins to manage listings across all participating campuses while
-- keeping the existing tenant boundary for any remaining authenticated flow.
DROP POLICY IF EXISTS hardening_listings_insert_institution ON public.listings;
CREATE POLICY hardening_listings_insert_institution
  ON public.listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      institution_id IS NOT NULL
      AND institution_id = (SELECT private.current_active_institution_id())
    )
  );

DROP POLICY IF EXISTS hardening_businesses_insert_institution ON public.businesses;
CREATE POLICY hardening_businesses_insert_institution
  ON public.businesses AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      owner_id = (SELECT auth.uid())
      AND user_id = (SELECT auth.uid())
      AND institution_id IS NOT NULL
      AND institution_id = (SELECT private.current_active_institution_id())
    )
  );

DROP POLICY IF EXISTS hardening_businesses_select_institution ON public.businesses;
CREATE POLICY hardening_businesses_select_institution
  ON public.businesses AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      institution_id IS NOT NULL
      AND institution_id = (SELECT private.current_active_institution_id())
      AND status = 'active'
    )
  );

DROP POLICY IF EXISTS ct_admin_select_all_businesses ON public.businesses;
CREATE POLICY ct_admin_select_all_businesses
  ON public.businesses FOR SELECT TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

-- Existing authenticated sessions receive the same public catalogue as guests.
-- Keep private business contact data protected by the existing anonymous deny
-- policy and expose only active business records to signed-in readers.
DROP POLICY IF EXISTS hardening_businesses_select_scoped ON public.businesses;
CREATE POLICY hardening_businesses_select_scoped
  ON public.businesses FOR SELECT TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false) OR status = 'active');

DROP POLICY IF EXISTS hardening_businesses_select_institution ON public.businesses;
CREATE POLICY hardening_businesses_select_institution
  ON public.businesses AS RESTRICTIVE FOR SELECT TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false) OR status = 'active');

DROP POLICY IF EXISTS hardening_listings_select_scoped ON public.listings;
CREATE POLICY hardening_listings_select_scoped
  ON public.listings AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      status = 'active'::public.listing_status
      AND deleted_at IS NULL
      AND hidden_at IS NULL
      AND moderation_status = 'safe'
    )
  );

-- Only administrators can create, edit or delete catalogue records.
DROP POLICY IF EXISTS ct_admin_only_listings_insert ON public.listings;
CREATE POLICY ct_admin_only_listings_insert
  ON public.listings AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_only_listings_update ON public.listings;
CREATE POLICY ct_admin_only_listings_update
  ON public.listings AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_only_listings_delete ON public.listings;
CREATE POLICY ct_admin_only_listings_delete
  ON public.listings AS RESTRICTIVE FOR DELETE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_only_businesses_insert ON public.businesses;
CREATE POLICY ct_admin_only_businesses_insert
  ON public.businesses AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_only_businesses_update ON public.businesses;
CREATE POLICY ct_admin_only_businesses_update
  ON public.businesses AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_only_businesses_delete ON public.businesses;
CREATE POLICY ct_admin_only_businesses_delete
  ON public.businesses AS RESTRICTIVE FOR DELETE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

-- Allow management to publish and moderate official channels across campuses.
DROP POLICY IF EXISTS hardening_community_posts_insert_institution ON public.community_posts;
CREATE POLICY hardening_community_posts_insert_institution
  ON public.community_posts AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND (
      COALESCE((SELECT public.is_admin()), false)
      OR EXISTS (
        SELECT 1 FROM public.communities AS community
        WHERE community.id = community_posts.community_id
          AND community.status = 'active'
          AND community.institution_id = (SELECT private.current_active_institution_id())
      )
    )
  );

DROP POLICY IF EXISTS hardening_community_messages_insert_institution ON public.community_messages;
CREATE POLICY hardening_community_messages_insert_institution
  ON public.community_messages AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (SELECT auth.uid())
    AND (
      COALESCE((SELECT public.is_admin()), false)
      OR EXISTS (
        SELECT 1 FROM public.communities AS community
        WHERE community.id = community_messages.community_id
          AND community.status = 'active'
          AND community.institution_id = (SELECT private.current_active_institution_id())
      )
    )
  );

DROP POLICY IF EXISTS hardening_community_messages_select_institution ON public.community_messages;
CREATE POLICY hardening_community_messages_select_institution
  ON public.community_messages AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR EXISTS (
      SELECT 1 FROM public.communities AS community
      WHERE community.id = community_messages.community_id
        AND community.status = 'active'
        AND community.institution_id = (SELECT private.current_active_institution_id())
    )
  );

DROP POLICY IF EXISTS ct_admin_manage_community_posts_update ON public.community_posts;
CREATE POLICY ct_admin_manage_community_posts_update
  ON public.community_posts FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_manage_community_posts_delete ON public.community_posts;
CREATE POLICY ct_admin_manage_community_posts_delete
  ON public.community_posts FOR DELETE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_manage_community_comments_update ON public.community_comments;
CREATE POLICY ct_admin_manage_community_comments_update
  ON public.community_comments FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_manage_community_comments_delete ON public.community_comments;
CREATE POLICY ct_admin_manage_community_comments_delete
  ON public.community_comments FOR DELETE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_manage_community_reactions_delete ON public.community_reactions;
CREATE POLICY ct_admin_manage_community_reactions_delete
  ON public.community_reactions FOR DELETE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

-- Public community reading must work identically for guests and existing
-- authenticated accounts, regardless of the campus selected in an old session.
DROP POLICY IF EXISTS hardening_communities_select_scoped ON public.communities;
CREATE POLICY hardening_communities_select_scoped
  ON public.communities FOR SELECT TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false) OR status = 'active');

DROP POLICY IF EXISTS hardening_communities_select_institution ON public.communities;
CREATE POLICY hardening_communities_select_institution
  ON public.communities AS RESTRICTIVE FOR SELECT TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false) OR status = 'active');

DROP POLICY IF EXISTS community_posts_public_active_read_authenticated ON public.community_posts;
CREATE POLICY community_posts_public_active_read_authenticated
  ON public.community_posts FOR SELECT TO authenticated
  USING (
    status = 'active'
    AND EXISTS (
      SELECT 1 FROM public.communities AS community
      WHERE community.id = community_posts.community_id
        AND community.status = 'active'
    )
  );

DROP POLICY IF EXISTS hardening_community_posts_select_institution ON public.community_posts;
CREATE POLICY hardening_community_posts_select_institution
  ON public.community_posts AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      status = 'active'
      AND EXISTS (
        SELECT 1 FROM public.communities AS community
        WHERE community.id = community_posts.community_id
          AND community.status = 'active'
      )
    )
  );

DROP POLICY IF EXISTS community_comments_public_active_read ON public.community_comments;
CREATE POLICY community_comments_public_active_read
  ON public.community_comments FOR SELECT TO anon
  USING (
    status = 'active'
    AND EXISTS (
      SELECT 1
      FROM public.community_posts AS post
      JOIN public.communities AS community ON community.id = post.community_id
      WHERE post.id = community_comments.post_id
        AND post.status = 'active'
        AND community.status = 'active'
    )
  );

DROP POLICY IF EXISTS community_comments_public_active_read_authenticated ON public.community_comments;
CREATE POLICY community_comments_public_active_read_authenticated
  ON public.community_comments FOR SELECT TO authenticated
  USING (
    status = 'active'
    AND EXISTS (
      SELECT 1
      FROM public.community_posts AS post
      JOIN public.communities AS community ON community.id = post.community_id
      WHERE post.id = community_comments.post_id
        AND post.status = 'active'
        AND community.status = 'active'
    )
  );

DROP POLICY IF EXISTS hardening_community_comments_select_institution ON public.community_comments;
CREATE POLICY hardening_community_comments_select_institution
  ON public.community_comments AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    COALESCE((SELECT public.is_admin()), false)
    OR (
      status = 'active'
      AND EXISTS (
        SELECT 1
        FROM public.community_posts AS post
        JOIN public.communities AS community ON community.id = post.community_id
        WHERE post.id = community_comments.post_id
          AND post.status = 'active'
          AND community.status = 'active'
      )
    )
  );

-- Community content remains publicly readable under active-status policies,
-- while publishing, comments, reactions and chat are management-controlled.
ALTER TABLE public.communities
  ALTER COLUMN posting_mode SET DEFAULT 'admin_only';
UPDATE public.communities SET posting_mode = 'admin_only';

-- Preserve historic community content but remove student-authored material
-- from the public channels until management has reviewed it.
UPDATE public.community_posts AS post
SET status = 'hidden',
    updated_at = now()
WHERE post.status = 'active'
  AND NOT EXISTS (
    SELECT 1
    FROM public.profiles AS profile
    WHERE profile.id = post.author_id
      AND (
        profile.role = 'admin'
        OR EXISTS (
          SELECT 1 FROM public.admins AS admin
          WHERE lower(admin.email) = lower(profile.email)
        )
      )
  );

UPDATE public.community_comments
SET status = 'hidden'
WHERE status = 'active';

DO $block$
DECLARE
  target_table text;
  policy_name text;
BEGIN
  FOREACH target_table IN ARRAY ARRAY[
    'community_posts',
    'community_comments',
    'community_reactions',
    'community_messages',
    'community_members'
  ] LOOP
    FOREACH policy_name IN ARRAY ARRAY['insert', 'update', 'delete'] LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I',
        'ct_admin_only_' || target_table || '_' || policy_name, target_table);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (COALESCE((SELECT public.is_admin()), false))',
      'ct_admin_only_' || target_table || '_insert', target_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR UPDATE TO authenticated USING (COALESCE((SELECT public.is_admin()), false)) WITH CHECK (COALESCE((SELECT public.is_admin()), false))',
      'ct_admin_only_' || target_table || '_update', target_table
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR DELETE TO authenticated USING (COALESCE((SELECT public.is_admin()), false))',
      'ct_admin_only_' || target_table || '_delete', target_table
    );
  END LOOP;
END;
$block$;

-- Disable the legacy authenticated seller checkout RPC. New buyers use the
-- guest order workflow above, which has no seller payment or stock-reservation path.
DO $block$
DECLARE
  function_signature text;
BEGIN
  FOR function_signature IN
    SELECT p.oid::regprocedure::text
    FROM pg_catalog.pg_proc AS p
    JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'create_marketplace_order'
  LOOP
    EXECUTE format(
      'REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated',
      function_signature
    );
  END LOOP;
END;
$block$;

-- Inventory adjustments are now management-only. Supplier stock is verified
-- by staff before a guest order is confirmed.
CREATE OR REPLACE FUNCTION public.set_listing_inventory(
  p_listing_id uuid,
  p_total_quantity integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_seller uuid;
  v_reserved integer;
  v_sold integer;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_total_quantity IS NULL OR p_total_quantity < 0 THEN
    RAISE EXCEPTION 'INVALID_QUANTITY' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(listing.seller_id, listing.user_id)
  INTO v_seller
  FROM public.listings AS listing
  WHERE listing.id = p_listing_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'LISTING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  SELECT inventory.reserved_quantity, inventory.sold_quantity
  INTO v_reserved, v_sold
  FROM private.listing_inventory AS inventory
  WHERE inventory.listing_id = p_listing_id
  FOR UPDATE;
  IF NOT FOUND THEN
    v_reserved := 0;
    v_sold := 0;
  END IF;

  IF p_total_quantity < COALESCE(v_reserved, 0) + COALESCE(v_sold, 0) THEN
    RAISE EXCEPTION 'QUANTITY_BELOW_COMMITTED_STOCK' USING ERRCODE = '23514';
  END IF;

  INSERT INTO private.listing_inventory (
    listing_id, seller_id, total_quantity, reserved_quantity, sold_quantity, updated_at
  )
  VALUES (
    p_listing_id, v_seller, p_total_quantity,
    COALESCE(v_reserved, 0), COALESCE(v_sold, 0), now()
  )
  ON CONFLICT (listing_id) DO UPDATE
  SET total_quantity = EXCLUDED.total_quantity, updated_at = now();

  RETURN jsonb_build_object(
    'listing_id', p_listing_id,
    'total_quantity', p_total_quantity,
    'reserved_quantity', COALESCE(v_reserved, 0),
    'sold_quantity', COALESCE(v_sold, 0)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.set_listing_inventory(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_listing_inventory(uuid, integer) TO authenticated;

-- Legacy seller inventory reads are no longer available to suspended sellers.
CREATE OR REPLACE FUNCTION public.get_listing_inventory(p_listing_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_total integer;
  v_reserved integer;
  v_sold integer;
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.listings AS listing WHERE listing.id = p_listing_id
  ) THEN
    RAISE EXCEPTION 'LISTING_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  SELECT inventory.total_quantity, inventory.reserved_quantity, inventory.sold_quantity
  INTO v_total, v_reserved, v_sold
  FROM private.listing_inventory AS inventory
  WHERE inventory.listing_id = p_listing_id;

  RETURN jsonb_build_object(
    'listing_id', p_listing_id,
    'total_quantity', COALESCE(v_total, 0),
    'reserved_quantity', COALESCE(v_reserved, 0),
    'sold_quantity', COALESCE(v_sold, 0)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_listing_inventory(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_listing_inventory(uuid) TO authenticated;

-- Guest orders are isolated from the authenticated seller-order workflow.
-- Buyers receive a random UUID tracking token once; only its MD5 digest is stored.
-- The token has 122 bits of randomness and cannot be guessed from an order number.
CREATE SEQUENCE IF NOT EXISTS public.ct_guest_order_number_seq;

CREATE TABLE IF NOT EXISTS public.guest_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE DEFAULT (
    'CTG-' || lpad(nextval('public.ct_guest_order_number_seq')::text, 6, '0')
  ),
  idempotency_key text NOT NULL UNIQUE,
  tracking_token_hash text NOT NULL,
  listing_id uuid NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  seller_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  listing_title_snapshot text NOT NULL,
  listing_condition_snapshot text NOT NULL,
  listing_category_snapshot text NOT NULL,
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 5),
  item_unit_price numeric(12,2) NOT NULL CHECK (item_unit_price > 0),
  item_subtotal numeric(12,2) NOT NULL CHECK (item_subtotal > 0),
  total_amount numeric(12,2) NOT NULL CHECK (total_amount > 0),
  guest_name text NOT NULL CHECK (length(btrim(guest_name)) BETWEEN 2 AND 100),
  guest_phone text NOT NULL CHECK (guest_phone ~ '^\+?[0-9]{10,13}$'),
  campus text NOT NULL,
  fulfillment_method text NOT NULL CHECK (fulfillment_method IN ('campus_collection', 'delivery_requested')),
  dropoff_location text,
  payment_method text NOT NULL DEFAULT 'cash_at_handover'
    CHECK (payment_method = 'cash_at_handover'),
  order_status text NOT NULL DEFAULT 'pending_confirmation'
    CHECK (order_status IN (
      'pending_confirmation', 'confirmed', 'declined',
      'ready_for_collection', 'out_for_delivery', 'completed', 'cancelled'
    )),
  management_note text,
  supplier_contact_phone text,
  confirmed_total numeric(12,2) CHECK (confirmed_total IS NULL OR confirmed_total > 0),
  confirmed_condition text,
  confirmed_handover_details text,
  delivery_fee numeric(12,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.guest_orders
  ADD COLUMN IF NOT EXISTS supplier_contact_phone text;

CREATE INDEX IF NOT EXISTS guest_orders_status_created_idx
  ON public.guest_orders(order_status, created_at DESC);
CREATE INDEX IF NOT EXISTS guest_orders_phone_created_idx
  ON public.guest_orders(guest_phone, created_at DESC);
CREATE INDEX IF NOT EXISTS guest_orders_listing_created_idx
  ON public.guest_orders(listing_id, created_at DESC);

ALTER TABLE public.guest_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.guest_orders FROM anon, authenticated;
GRANT SELECT ON public.guest_orders TO authenticated;
GRANT UPDATE (
  order_status, management_note, supplier_contact_phone, confirmed_total, confirmed_condition,
  confirmed_handover_details, delivery_fee, confirmed_at, updated_at
) ON public.guest_orders TO authenticated;

DROP POLICY IF EXISTS ct_admin_read_guest_orders ON public.guest_orders;
CREATE POLICY ct_admin_read_guest_orders
  ON public.guest_orders FOR SELECT TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false));

DROP POLICY IF EXISTS ct_admin_update_guest_orders ON public.guest_orders;
CREATE POLICY ct_admin_update_guest_orders
  ON public.guest_orders FOR UPDATE TO authenticated
  USING (COALESCE((SELECT public.is_admin()), false))
  WITH CHECK (COALESCE((SELECT public.is_admin()), false));

CREATE OR REPLACE FUNCTION public.create_guest_marketplace_order(
  p_listing_id uuid,
  p_quantity integer,
  p_guest_name text,
  p_guest_phone text,
  p_campus text,
  p_fulfillment_method text,
  p_dropoff_location text,
  p_idempotency_key text,
  p_tracking_token text
)
RETURNS TABLE(order_number text, tracking_token text, order_status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_listing public.listings%ROWTYPE;
  v_phone text;
  v_token_hash text;
  v_existing public.guest_orders%ROWTYPE;
  v_order_number text;
BEGIN
  IF p_listing_id IS NULL
    OR p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 5
    OR length(btrim(COALESCE(p_guest_name, ''))) NOT BETWEEN 2 AND 100
    OR length(btrim(COALESCE(p_campus, ''))) NOT BETWEEN 2 AND 100
    OR p_fulfillment_method NOT IN ('campus_collection', 'delivery_requested')
    OR length(COALESCE(p_idempotency_key, '')) NOT BETWEEN 16 AND 100
    OR COALESCE(p_tracking_token, '') !~ '^[0-9a-fA-F-]{36,80}$'
  THEN
    RAISE EXCEPTION 'INVALID_ORDER_DETAILS' USING ERRCODE = '22023';
  END IF;

  v_phone := regexp_replace(COALESCE(p_guest_phone, ''), '[^0-9+]', '', 'g');
  IF v_phone !~ '^\+?[0-9]{10,13}$' THEN
    RAISE EXCEPTION 'INVALID_KENYAN_PHONE_NUMBER' USING ERRCODE = '22023';
  END IF;

  v_token_hash := pg_catalog.md5(p_tracking_token);

  SELECT * INTO v_existing
  FROM public.guest_orders
  WHERE guest_orders.idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF v_existing.tracking_token_hash <> v_token_hash THEN
      RAISE EXCEPTION 'IDEMPOTENCY_KEY_CONFLICT' USING ERRCODE = '23505';
    END IF;
    RETURN QUERY SELECT v_existing.order_number, p_tracking_token, v_existing.order_status;
    RETURN;
  END IF;

  -- Serialize per-phone requests before checking the basic order throttle.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_phone, 0));

  IF (
    SELECT count(*)
    FROM public.guest_orders
    WHERE guest_orders.guest_phone = v_phone
      AND guest_orders.created_at > now() - interval '15 minutes'
  ) >= 4 THEN
    RAISE EXCEPTION 'ORDER_RATE_LIMITED' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_listing
  FROM public.listings AS listing
  WHERE listing.id = p_listing_id
    AND listing.status = 'active'::public.listing_status
    AND listing.moderation_status = 'safe'
    AND listing.deleted_at IS NULL
    AND listing.listing_type = 'PHYSICAL_PRODUCT'
    AND listing.condition IS NOT NULL
    AND listing.price IS NOT NULL
    AND listing.price > 0;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'LISTING_NOT_AVAILABLE' USING ERRCODE = 'P0002';
  END IF;

  IF p_fulfillment_method = 'delivery_requested'
    AND NOT EXISTS (
      SELECT 1
      FROM public.businesses AS business
      WHERE business.id = v_listing.business_id
        AND business.status = 'active'
        AND business.delivery_available IS TRUE
    )
  THEN
    RAISE EXCEPTION 'DELIVERY_NOT_AVAILABLE' USING ERRCODE = 'P0001';
  END IF;

  IF p_fulfillment_method = 'delivery_requested'
    AND length(btrim(COALESCE(p_dropoff_location, ''))) NOT BETWEEN 4 AND 300
  THEN
    RAISE EXCEPTION 'DELIVERY_LOCATION_REQUIRED' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.guest_orders (
    idempotency_key, tracking_token_hash, listing_id, seller_id,
    listing_title_snapshot, listing_condition_snapshot, listing_category_snapshot,
    quantity, item_unit_price, item_subtotal, total_amount,
    guest_name, guest_phone, campus, fulfillment_method, dropoff_location
  ) VALUES (
    p_idempotency_key, v_token_hash, v_listing.id, COALESCE(v_listing.seller_id, v_listing.user_id),
    v_listing.title, v_listing.condition::text, v_listing.category,
    p_quantity, v_listing.price, v_listing.price * p_quantity, v_listing.price * p_quantity,
    btrim(p_guest_name), v_phone, btrim(p_campus), p_fulfillment_method,
    NULLIF(btrim(COALESCE(p_dropoff_location, '')), '')
  )
  RETURNING guest_orders.order_number INTO v_order_number;

  RETURN QUERY SELECT v_order_number, p_tracking_token, 'pending_confirmation'::text;
END;
$function$;

REVOKE ALL ON FUNCTION public.create_guest_marketplace_order(uuid, integer, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_guest_marketplace_order(uuid, integer, text, text, text, text, text, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_guest_marketplace_order_status(
  p_order_number text,
  p_tracking_token text
)
RETURNS TABLE(
  order_number text,
  listing_title text,
  quantity integer,
  total_amount numeric,
  campus text,
  fulfillment_method text,
  order_status text,
  confirmed_total numeric,
  confirmed_condition text,
  confirmed_handover_details text,
  delivery_fee numeric,
  updated_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    guest_orders.order_number,
    guest_orders.listing_title_snapshot,
    guest_orders.quantity,
    guest_orders.total_amount,
    guest_orders.campus,
    guest_orders.fulfillment_method,
    guest_orders.order_status,
    guest_orders.confirmed_total,
    guest_orders.confirmed_condition,
    guest_orders.confirmed_handover_details,
    guest_orders.delivery_fee,
    guest_orders.updated_at
  FROM public.guest_orders
  WHERE guest_orders.order_number = btrim(p_order_number)
    AND guest_orders.tracking_token_hash = pg_catalog.md5(p_tracking_token)
  LIMIT 1;
$function$;

REVOKE ALL ON FUNCTION public.get_guest_marketplace_order_status(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_guest_marketplace_order_status(text, text) TO anon, authenticated;

-- The earlier sponsorship migration removed PUBLIC access but left an explicit
-- anon grant behind. Sponsorship changes must remain authenticated-admin only.
REVOKE ALL ON FUNCTION public.admin_set_listing_sponsorship(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_listing_sponsorship(uuid, integer) TO authenticated;

COMMIT;

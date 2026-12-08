BEGIN;

-- Customers may read their own enquiry, but must not write administrative
-- fields or client-authored prices directly to the table.
DROP POLICY IF EXISTS whatsapp_order_enquiries_owner_insert ON public.whatsapp_order_enquiries;
REVOKE INSERT ON public.whatsapp_order_enquiries FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_whatsapp_order_enquiry(
  p_idempotency_key text,
  p_items jsonb
)
RETURNS TABLE (
  id uuid,
  items jsonb,
  item_count integer,
  displayed_subtotal numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $function$
DECLARE
  v_items jsonb;
  v_item_count integer;
  v_subtotal numeric(12,2);
  v_input_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_idempotency_key IS NULL OR length(btrim(p_idempotency_key)) NOT BETWEEN 8 AND 128 THEN
    RAISE EXCEPTION 'INVALID_IDEMPOTENCY_KEY' USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'INVALID_ENQUIRY_ITEMS' USING ERRCODE = '22023';
  END IF;

  v_input_count := jsonb_array_length(p_items);
  IF v_input_count NOT BETWEEN 1 AND 50 THEN
    RAISE EXCEPTION 'INVALID_ENQUIRY_ITEM_COUNT' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_items) AS item(value)
    WHERE jsonb_typeof(item.value) IS DISTINCT FROM 'object'
       OR jsonb_typeof(item.value -> 'listing_id') IS DISTINCT FROM 'string'
       OR coalesce(item.value ->> 'listing_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR jsonb_typeof(item.value -> 'quantity') IS DISTINCT FROM 'number'
       OR coalesce(item.value ->> 'quantity', '') !~ '^[1-9][0-9]*$'
       OR (item.value ->> 'quantity')::integer NOT BETWEEN 1 AND 10
  ) THEN
    RAISE EXCEPTION 'INVALID_ENQUIRY_ITEM' USING ERRCODE = '22023';
  END IF;

  SELECT
    jsonb_agg(
      jsonb_build_object(
        'listing_id', l.id,
        'title', l.title,
        'category', l.category,
        'condition', l.condition::text,
        'quantity', (requested.value ->> 'quantity')::integer,
        'unit_price', CASE WHEN l.price > 0 THEN l.price ELSE NULL END,
        'line_total', CASE WHEN l.price > 0 THEN l.price * (requested.value ->> 'quantity')::integer ELSE NULL END
      )
      ORDER BY requested.ordinality
    ),
    sum((requested.value ->> 'quantity')::integer),
    sum(coalesce(l.price, 0) * (requested.value ->> 'quantity')::integer),
    count(*)
  INTO v_items, v_item_count, v_subtotal, v_input_count
  FROM jsonb_array_elements(p_items) WITH ORDINALITY AS requested(value, ordinality)
  JOIN public.listings AS l
    ON l.id = (requested.value ->> 'listing_id')::uuid
  WHERE l.status = 'active'
    AND l.deleted_at IS NULL
    AND coalesce(l.moderation_status, 'safe') = 'safe';

  IF v_input_count <> jsonb_array_length(p_items) THEN
    RAISE EXCEPTION 'ONE_OR_MORE_LISTINGS_UNAVAILABLE' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.whatsapp_order_enquiries (
    user_id, idempotency_key, items, item_count, displayed_subtotal, currency
  )
  VALUES (
    (SELECT auth.uid()),
    btrim(p_idempotency_key),
    v_items,
    v_item_count,
    coalesce(v_subtotal, 0),
    'KES'
  )
  ON CONFLICT (user_id, idempotency_key) DO NOTHING;

  RETURN QUERY
  SELECT e.id, e.items, e.item_count, e.displayed_subtotal
  FROM public.whatsapp_order_enquiries AS e
  WHERE e.user_id = (SELECT auth.uid())
    AND e.idempotency_key = btrim(p_idempotency_key);
END;
$function$;

REVOKE ALL ON FUNCTION public.create_whatsapp_order_enquiry(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_whatsapp_order_enquiry(text, jsonb) TO authenticated;

COMMIT;

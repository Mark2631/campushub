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
SET search_path TO ''
AS $function$
DECLARE
  v_request_id uuid;
  v_phone text := btrim(COALESCE(p_contact_phone, ''));
  v_user_id uuid := auth.uid();
  v_campus text;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('product','service','delivery','other')
     OR p_need IS NULL OR length(btrim(p_need)) NOT BETWEEN 3 AND 120
     OR length(btrim(COALESCE(p_details, ''))) > 1000
     OR p_location IS NULL OR length(btrim(p_location)) NOT BETWEEN 2 AND 120
     OR p_contact_name IS NULL OR length(btrim(p_contact_name)) NOT BETWEEN 2 AND 120
     OR v_phone !~ '^\+254[17][0-9]{8}$'
     OR p_institution_id IS NULL
     OR (p_min_price IS NOT NULL AND p_min_price < 0)
     OR (p_max_price IS NOT NULL AND p_max_price < 0)
     OR (p_min_price IS NOT NULL AND p_max_price IS NOT NULL AND p_min_price > p_max_price) THEN
    RAISE EXCEPTION 'INVALID_CONCIERGE_REQUEST' USING ERRCODE = '22023';
  END IF;

  SELECT CASE
    WHEN upper(i.code) = 'MUKIRIA TTI' THEN 'MUKIRIA'
    ELSE upper(i.code)
  END
  INTO v_campus
  FROM public.institutions AS i
  WHERE i.id = p_institution_id
    AND i.status = 'active';

  IF v_campus IS NULL THEN
    RAISE EXCEPTION 'INACTIVE_INSTITUTION' USING ERRCODE = '22023';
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
    v_campus,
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

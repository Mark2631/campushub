CREATE OR REPLACE FUNCTION private.create_guest_cod_order_with_rewards(p_customer_name text, p_customer_phone text, p_delivery_location text, p_customer_note text, p_items jsonb, p_referral_code text, p_reward_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order_id uuid;
  v_order_number text;
  v_item jsonb;
  v_listing public.listings%rowtype;
  v_inventory private.listing_inventory%rowtype;
  v_listing_id uuid;
  v_quantity integer;
  v_variant_label text;
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_line_total numeric(12,2);
  v_item_count integer := 0;
  v_headers jsonb;
  v_ip text;
  v_fingerprint text;
  v_recent_count integer;
  v_has_inventory boolean;
  v_share_code text;
  v_referrer_phone text;
  v_referral_code text;
  v_reward_id uuid;
  v_reward_amount numeric(12,2) := 0;
  v_referral_discount numeric(12,2) := 0;
  v_rows integer := 0;
  v_delivery_fee numeric(12,2) := 0;
  v_delivery_fee_pending boolean := false;
begin
  if p_customer_name is null or length(btrim(p_customer_name)) not between 2 and 100 then
    raise exception 'INVALID_CUSTOMER_NAME' using errcode = '22023';
  end if;
  if p_customer_phone is null or btrim(p_customer_phone) !~ '^(\+254|0)(7|1)[0-9]{8}$' then
    raise exception 'INVALID_CUSTOMER_PHONE' using errcode = '22023';
  end if;
  if p_delivery_location is null or length(btrim(p_delivery_location)) not between 5 and 300 then
    raise exception 'INVALID_DELIVERY_LOCATION' using errcode = '22023';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 10 then
    raise exception 'INVALID_ORDER_ITEMS' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) as item
    where coalesce(item->>'listing_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(item->>'quantity','') !~ '^[0-9]{1,2}$'
       or (item->>'quantity')::integer not between 1 and 10
       or length(coalesce(item->>'variant_label','')) > 120
  ) then
    raise exception 'INVALID_ORDER_ITEM_DETAILS' using errcode = '22023';
  end if;
  if (
    select count(distinct (item->>'listing_id')::uuid)
    from jsonb_array_elements(p_items) as item
  ) <> jsonb_array_length(p_items) then
    raise exception 'DUPLICATE_ORDER_ITEMS' using errcode = '22023';
  end if;

  v_headers := coalesce(nullif(pg_catalog.current_setting('request.headers', true), ''), '{}')::jsonb;
  v_ip := coalesce(nullif(v_headers->>'x-forwarded-for',''), nullif(v_headers->>'cf-connecting-ip',''), 'unknown');
  v_fingerprint := pg_catalog.md5(v_ip);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(v_fingerprint));
  delete from private.guest_cod_order_rate_limits
    where created_at < now() - interval '24 hours';
  select count(*) into v_recent_count
    from private.guest_cod_order_rate_limits
    where fingerprint = v_fingerprint and created_at > now() - interval '15 minutes';
  if v_recent_count >= 5 then
    raise exception 'ORDER_RATE_LIMITED' using errcode = '42501';
  end if;
  insert into private.guest_cod_order_rate_limits(fingerprint) values (v_fingerprint);

  insert into private.customer_referral_codes(customer_phone, referral_code)
  values (btrim(p_customer_phone), 'CT' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 8)))
  on conflict (customer_phone) do nothing;
  select referral_code into v_share_code from private.customer_referral_codes where customer_phone = btrim(p_customer_phone);

  v_referral_code := nullif(pg_catalog.upper(pg_catalog.regexp_replace(coalesce(p_referral_code,''), '[^A-Za-z0-9_-]', '', 'g')), '');
  if v_referral_code is not null then
    select customer_phone into v_referrer_phone from private.customer_referral_codes where referral_code = v_referral_code;
    if not found then raise exception 'INVALID_REFERRAL_CODE' using errcode = '22023'; end if;
    if v_referrer_phone = btrim(p_customer_phone) then raise exception 'SELF_REFERRAL_NOT_ALLOWED' using errcode = '22023'; end if;
  end if;

  if nullif(btrim(coalesce(p_reward_code,'')), '') is not null then
    select id, amount into v_reward_id, v_reward_amount from private.customer_rewards
    where reward_code = pg_catalog.upper(btrim(p_reward_code))
      and customer_phone = btrim(p_customer_phone) and status = 'available'
    for update;
    if not found then raise exception 'INVALID_OR_USED_REWARD_CODE' using errcode = '22023'; end if;
  end if;

  insert into private.guest_cod_orders (
    order_number, customer_name, customer_phone, delivery_location, customer_note,
    referral_code, share_code, referral_reward_status
  ) values (
    'CTG-' || pg_catalog.lpad(nextval('private.guest_cod_order_number_seq')::text, 5, '0'),
    btrim(p_customer_name), btrim(p_customer_phone), btrim(p_delivery_location),
    nullif(btrim(coalesce(p_customer_note,'')), ''), v_referral_code, v_share_code,
    case when v_referral_code is null then 'not_eligible' else 'pending' end
  )
  returning id, order_number into v_order_id, v_order_number;

  if v_referral_code is not null then
    insert into private.customer_referrals(referrer_phone, referred_phone, order_id, referral_code, status, reward_amount)
    values (v_referrer_phone, btrim(p_customer_phone), v_order_id, v_referral_code, 'pending', 100)
    on conflict (referred_phone) do nothing;
    get diagnostics v_rows = row_count;
    if v_rows > 0 then v_referral_discount := 50;
    else update private.guest_cod_orders set referral_reward_status = 'not_eligible' where id = v_order_id;
    end if;
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_listing_id := (v_item->>'listing_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    v_variant_label := nullif(btrim(coalesce(v_item->>'variant_label','')), '');

    select * into v_listing
      from public.listings
      where id = v_listing_id
        and status = 'active'
        and listing_type = 'PHYSICAL_PRODUCT'
        and deleted_at is null
      for update;
    if not found or v_listing.price is null or v_listing.price <= 0 then
      raise exception 'PRODUCT_UNAVAILABLE' using errcode = 'P0002';
    end if;
    if v_listing.delivery_fee is null then
      v_delivery_fee_pending := true;
    else
      v_delivery_fee := greatest(v_delivery_fee, v_listing.delivery_fee);
    end if;

    select * into v_inventory
      from private.listing_inventory
      where listing_id = v_listing_id
      for update;
    v_has_inventory := found;
    if v_has_inventory then
      if v_inventory.total_quantity - v_inventory.reserved_quantity - v_inventory.sold_quantity < v_quantity then
        raise exception 'INSUFFICIENT_STOCK' using errcode = '23514';
      end if;
      update private.listing_inventory
        set reserved_quantity = reserved_quantity + v_quantity, updated_at = now()
        where listing_id = v_listing_id;
    end if;

    v_line_total := round(v_listing.price * v_quantity, 2);
    v_subtotal := v_subtotal + round(coalesce(v_listing.compare_at_price, v_listing.price) * v_quantity, 2);
    v_discount := v_discount + round(greatest(0, coalesce(v_listing.compare_at_price, v_listing.price) - v_listing.price) * v_quantity, 2);

    insert into private.guest_cod_order_items (
      order_id, listing_id, title_snapshot, image_url, variant_label,
      unit_price, compare_at_price, quantity, line_total
    ) values (
      v_order_id, v_listing_id, v_listing.title, v_listing.media_urls[1], v_variant_label,
      v_listing.price, v_listing.compare_at_price, v_quantity, v_line_total
    );
    v_item_count := v_item_count + v_quantity;
  end loop;

  v_referral_discount := least(v_referral_discount, greatest(0, v_subtotal - v_discount));
  v_reward_amount := least(v_reward_amount, greatest(0, v_subtotal - v_discount - v_referral_discount));
  v_discount := v_discount + v_reward_amount + v_referral_discount;

  update private.guest_cod_orders
    set subtotal = v_subtotal,
        discount_total = v_discount,
        delivery_fee = v_delivery_fee,
        total_amount = greatest(0, v_subtotal - v_discount + v_delivery_fee),
        updated_at = now()
    where id = v_order_id;

  if v_reward_id is not null then
    update private.customer_rewards
      set amount = greatest(0, amount - v_reward_amount),
          status = case when amount - v_reward_amount <= 0 then 'redeemed' else 'available' end,
          redeemed_order_id = case when amount - v_reward_amount <= 0 then v_order_id else redeemed_order_id end,
          redeemed_at = case when amount - v_reward_amount <= 0 then now() else redeemed_at end
      where id = v_reward_id;
  end if;

  return pg_catalog.jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'discount_total', v_discount,
    'delivery_fee', v_delivery_fee,
    'total_amount', greatest(0, v_subtotal - v_discount + v_delivery_fee),
    'item_count', v_item_count,
    'delivery_fee_pending', v_delivery_fee_pending,
    'share_code', v_share_code,
    'referral_discount', v_referral_discount,
    'reward_discount', v_reward_amount
  );
end;
$function$
;

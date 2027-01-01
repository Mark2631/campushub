alter table private.guest_cod_orders add column if not exists share_code text;

create table if not exists private.customer_referral_codes (
  customer_phone text primary key,
  referral_code text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists private.customer_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_phone text not null,
  referred_phone text not null unique,
  order_id uuid not null unique references private.guest_cod_orders(id) on delete cascade,
  referral_code text not null,
  status text not null default 'pending' check (status in ('pending','earned','not_eligible')),
  reward_amount numeric(12,2) not null default 100 check (reward_amount > 0),
  reward_code text,
  created_at timestamptz not null default now(),
  earned_at timestamptz
);
create table if not exists private.customer_rewards (
  id uuid primary key default gen_random_uuid(),
  customer_phone text not null,
  reward_code text not null unique,
  amount numeric(12,2) not null check (amount > 0),
  status text not null default 'available' check (status in ('available','redeemed')),
  source_referral_id uuid not null unique references private.customer_referrals(id) on delete restrict,
  redeemed_order_id uuid references private.guest_cod_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);
create index if not exists customer_referrals_referrer_phone_idx on private.customer_referrals(referrer_phone, status);
create index if not exists customer_rewards_phone_status_idx on private.customer_rewards(customer_phone, status);
alter table private.customer_referral_codes enable row level security;
alter table private.customer_referrals enable row level security;
alter table private.customer_rewards enable row level security;
revoke all on private.customer_referral_codes, private.customer_referrals, private.customer_rewards from anon, authenticated;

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
    v_subtotal := v_subtotal + v_line_total;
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

  v_reward_amount := least(v_reward_amount, greatest(0, v_subtotal - v_discount - v_referral_discount));
  v_discount := v_discount + v_reward_amount + v_referral_discount;

  update private.guest_cod_orders
    set subtotal = v_subtotal,
        discount_total = v_discount,
        total_amount = greatest(0, v_subtotal - v_discount),
        updated_at = now()
    where id = v_order_id;

  if v_reward_id is not null then
    update private.customer_rewards set status = 'redeemed', redeemed_order_id = v_order_id, redeemed_at = now() where id = v_reward_id;
  end if;

  return pg_catalog.jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'discount_total', v_discount,
    'delivery_fee', 0,
    'total_amount', greatest(0, v_subtotal - v_discount),
    'item_count', v_item_count,
    'delivery_fee_pending', true,
    'share_code', v_share_code,
    'referral_discount', v_referral_discount,
    'reward_discount', v_reward_amount
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION private.admin_list_guest_cod_orders()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if auth.uid() is null or not coalesce(public.is_admin(), false) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', o.id,
        'order_number', o.order_number,
        'customer_name', o.customer_name,
        'customer_phone', o.customer_phone,
        'delivery_location', o.delivery_location,
        'customer_note', o.customer_note,
        'subtotal', o.subtotal,
        'discount_total', o.discount_total,
        'delivery_fee', o.delivery_fee,
        'total_amount', o.total_amount,
        'payment_method', o.payment_method,
        'status', o.status,
        'referral_code', o.referral_code,
        'referral_reward_status', o.referral_reward_status,
        'customer_share_code', o.share_code,
        'referrer_phone', (select r.referrer_phone from private.customer_referrals r where r.order_id = o.id),
        'referral_reward_code', (select r.reward_code from private.customer_referrals r where r.order_id = o.id),
        'admin_note', o.admin_note,
        'created_at', o.created_at,
        'items', (
          select coalesce(pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
              'listing_id', i.listing_id,
              'title', i.title_snapshot,
              'image_url', i.image_url,
              'variant_label', i.variant_label,
              'unit_price', i.unit_price,
              'compare_at_price', i.compare_at_price,
              'quantity', i.quantity,
              'line_total', i.line_total,
              'review_token', i.review_token
            ) order by i.created_at
          ), '[]'::jsonb)
          from private.guest_cod_order_items i where i.order_id = o.id
        )
      ) order by o.created_at desc
    )
    from private.guest_cod_orders o
  ), '[]'::jsonb);
end;
$function$
;

CREATE OR REPLACE FUNCTION private.admin_update_guest_cod_order(p_order_id uuid, p_status text, p_delivery_fee numeric, p_admin_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order private.guest_cod_orders%rowtype;
  v_item record;
  v_referral record;
  v_reward_code text;
begin
  if auth.uid() is null or not coalesce(public.is_admin(), false) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
  if p_status not in ('pending_confirmation','confirmed','preparing','out_for_delivery','completed','cancelled')
     or p_delivery_fee is null or p_delivery_fee < 0 then
    raise exception 'INVALID_ORDER_UPDATE' using errcode = '22023';
  end if;
  select * into v_order from private.guest_cod_orders where id = p_order_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002'; end if;
  if v_order.status in ('completed','cancelled') and p_status <> v_order.status then
    raise exception 'ORDER_ALREADY_FINAL' using errcode = '22023';
  end if;

  if p_status = 'completed' and v_order.status <> 'completed' then
    for v_item in select listing_id, quantity from private.guest_cod_order_items where order_id = p_order_id
    loop
      update private.listing_inventory
        set reserved_quantity = greatest(0, reserved_quantity - v_item.quantity),
            sold_quantity = sold_quantity + v_item.quantity,
            updated_at = now()
        where listing_id = v_item.listing_id;
    end loop;
    for v_referral in select id, referrer_phone, reward_amount from private.customer_referrals where order_id = p_order_id and status = 'pending' for update
    loop
      v_reward_code := 'CTCREDIT-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(pg_catalog.gen_random_uuid()::text, '-', ''), 1, 8));
      insert into private.customer_rewards(customer_phone, reward_code, amount, source_referral_id)
      values (v_referral.referrer_phone, v_reward_code, v_referral.reward_amount, v_referral.id)
      on conflict (source_referral_id) do nothing;
      update private.customer_referrals set status = 'earned', reward_code = v_reward_code, earned_at = now() where id = v_referral.id;
    end loop;
  elsif p_status = 'cancelled' and v_order.status <> 'cancelled' then
    for v_item in select listing_id, quantity from private.guest_cod_order_items where order_id = p_order_id
    loop
      update private.listing_inventory
        set reserved_quantity = greatest(0, reserved_quantity - v_item.quantity),
            updated_at = now()
        where listing_id = v_item.listing_id;
    end loop;
  end if;

  if p_status = 'cancelled' then update private.customer_referrals set status = 'not_eligible' where order_id = p_order_id and status = 'pending'; end if;

  update private.guest_cod_orders
    set status = p_status,
        delivery_fee = p_delivery_fee,
        total_amount = greatest(0, subtotal - discount_total + p_delivery_fee),
        admin_note = nullif(btrim(coalesce(p_admin_note,'')), ''),
        referral_reward_status = case
          when p_status = 'completed' and exists (select 1 from private.customer_referrals r where r.order_id = p_order_id and r.status = 'earned') then 'earned'
          when p_status = 'cancelled' then 'not_eligible'
          else referral_reward_status
        end,
        updated_at = now()
    where id = p_order_id;

  return pg_catalog.jsonb_build_object(
    'id', p_order_id,
    'order_number', v_order.order_number,
    'status', p_status,
    'delivery_fee', p_delivery_fee,
    'total_amount', greatest(0, v_order.subtotal - v_order.discount_total + p_delivery_fee)
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.create_guest_cod_order_with_rewards(p_customer_name text, p_customer_phone text, p_delivery_location text, p_customer_note text, p_items jsonb, p_referral_code text, p_reward_code text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select private.create_guest_cod_order_with_rewards(
    p_customer_name, p_customer_phone, p_delivery_location, p_customer_note,
    p_items, p_referral_code, p_reward_code
  );
$function$
;

grant execute on function private.create_guest_cod_order_with_rewards(text,text,text,text,jsonb,text,text) to anon, authenticated;
grant execute on function private.admin_list_guest_cod_orders() to authenticated;
grant execute on function private.admin_update_guest_cod_order(uuid,text,numeric,text) to authenticated;
revoke all on function public.create_guest_cod_order_with_rewards(text,text,text,text,jsonb,text,text) from public;
grant execute on function public.create_guest_cod_order_with_rewards(text,text,text,text,jsonb,text,text) to anon, authenticated;

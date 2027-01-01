alter table public.listings
  add column if not exists compare_at_price numeric(12,2),
  add column if not exists product_variants jsonb not null default '[]'::jsonb,
  add column if not exists similar_listing_ids uuid[] not null default '{}'::uuid[];

alter table public.listings
  drop constraint if exists listings_compare_at_price_check;
alter table public.listings
  add constraint listings_compare_at_price_check
  check (compare_at_price is null or (compare_at_price > 0 and price is not null and compare_at_price >= price));

alter table public.listings
  drop constraint if exists listings_product_variants_array_check;
alter table public.listings
  add constraint listings_product_variants_array_check
  check (jsonb_typeof(product_variants) = 'array' and jsonb_array_length(product_variants) <= 12);

create index if not exists listings_similar_listing_ids_gin_idx
  on public.listings using gin (similar_listing_ids);

create sequence if not exists private.guest_cod_order_number_seq;

create table if not exists private.guest_cod_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  customer_name text not null,
  customer_phone text not null,
  delivery_location text not null,
  customer_note text,
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  discount_total numeric(12,2) not null default 0 check (discount_total >= 0),
  delivery_fee numeric(12,2) not null default 0 check (delivery_fee >= 0),
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  payment_method text not null default 'cash_on_delivery' check (payment_method = 'cash_on_delivery'),
  status text not null default 'pending_confirmation'
    check (status in ('pending_confirmation','confirmed','preparing','out_for_delivery','completed','cancelled')),
  referral_code text,
  referral_reward_status text not null default 'pending'
    check (referral_reward_status in ('pending','earned','not_eligible')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists private.guest_cod_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references private.guest_cod_orders(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete restrict,
  title_snapshot text not null,
  image_url text,
  variant_label text,
  unit_price numeric(12,2) not null check (unit_price > 0),
  compare_at_price numeric(12,2),
  quantity integer not null check (quantity between 1 and 10),
  line_total numeric(12,2) not null check (line_total > 0),
  created_at timestamptz not null default now()
);

create index if not exists guest_cod_orders_created_at_idx
  on private.guest_cod_orders (created_at desc);
create index if not exists guest_cod_orders_status_idx
  on private.guest_cod_orders (status, created_at desc);
create index if not exists guest_cod_order_items_order_id_idx
  on private.guest_cod_order_items (order_id);

create table if not exists private.guest_cod_order_rate_limits (
  fingerprint text not null,
  created_at timestamptz not null default now()
);
create index if not exists guest_cod_order_rate_limits_lookup_idx
  on private.guest_cod_order_rate_limits (fingerprint, created_at desc);

alter table private.guest_cod_orders enable row level security;
alter table private.guest_cod_order_items enable row level security;
alter table private.guest_cod_order_rate_limits enable row level security;
revoke all on private.guest_cod_orders, private.guest_cod_order_items, private.guest_cod_order_rate_limits from anon, authenticated;

create or replace function private.create_guest_cod_order(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_location text,
  p_customer_note text,
  p_items jsonb,
  p_referral_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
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

  insert into private.guest_cod_orders (
    order_number, customer_name, customer_phone, delivery_location, customer_note,
    referral_code
  ) values (
    'CTG-' || pg_catalog.lpad(nextval('private.guest_cod_order_number_seq')::text, 5, '0'),
    btrim(p_customer_name), btrim(p_customer_phone), btrim(p_delivery_location),
    nullif(btrim(coalesce(p_customer_note,'')), ''),
    nullif(pg_catalog.upper(pg_catalog.regexp_replace(coalesce(p_referral_code,''), '[^A-Za-z0-9_-]', '', 'g')), '')
  )
  returning id, order_number into v_order_id, v_order_number;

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

  update private.guest_cod_orders
    set subtotal = v_subtotal,
        discount_total = v_discount,
        total_amount = greatest(0, v_subtotal - v_discount),
        updated_at = now()
    where id = v_order_id;

  return pg_catalog.jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'subtotal', v_subtotal,
    'discount_total', v_discount,
    'delivery_fee', 0,
    'total_amount', greatest(0, v_subtotal - v_discount),
    'item_count', v_item_count,
    'delivery_fee_pending', true
  );
end;
$function$;

create or replace function private.admin_list_managed_listings()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not coalesce(public.is_admin(), false) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
  return coalesce((
    select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(l) order by l.updated_at desc)
    from public.listings l
    where l.deleted_at is null
  ), '[]'::jsonb);
end;
$function$;

create or replace function private.admin_create_managed_listing(
  p_title text,
  p_description text,
  p_category text,
  p_price numeric,
  p_compare_at_price numeric,
  p_condition text,
  p_location text,
  p_media_urls text[],
  p_video_url text,
  p_product_variants jsonb,
  p_similar_listing_ids uuid[],
  p_total_stock integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_institution_id uuid;
  v_campus text;
  v_listing_id uuid;
begin
  if auth.uid() is null or not coalesce(public.is_admin(), false) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
  if p_title is null or length(btrim(p_title)) not between 3 and 120
     or p_description is null or length(btrim(p_description)) not between 12 and 3000
     or p_category is null or length(btrim(p_category)) not between 2 and 80
     or p_price is null or p_price <= 0
     or (p_compare_at_price is not null and p_compare_at_price < p_price)
     or p_condition not in ('new','used','refurbished')
     or p_media_urls is null or cardinality(p_media_urls) > 8
     or (p_video_url is not null and p_video_url !~ '^https://')
     or p_product_variants is null or jsonb_typeof(p_product_variants) <> 'array'
     or jsonb_array_length(p_product_variants) > 12
     or coalesce(cardinality(p_similar_listing_ids),0) > 12 then
    raise exception 'INVALID_PRODUCT_DETAILS' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_media_urls) u(url) where url !~ '^https://') then
    raise exception 'INVALID_PRODUCT_MEDIA' using errcode = '22023';
  end if;
  select institution_id, campus into v_institution_id, v_campus
    from public.profiles where id = auth.uid();
  if v_institution_id is null then
    raise exception 'ADMIN_INSTITUTION_REQUIRED' using errcode = '22023';
  end if;

  insert into public.listings (
    user_id, seller_id, title, description, category, price, compare_at_price,
    negotiable, condition, status, location, media_urls, video_url, campus,
    institution_id, listing_type, product_variants, similar_listing_ids,
    last_stock_confirmed_at, moderation_status
  ) values (
    auth.uid(), auth.uid(), btrim(p_title), btrim(p_description), btrim(p_category),
    p_price, p_compare_at_price, false, p_condition::public.listing_condition,
    'active', nullif(btrim(coalesce(p_location,'')), ''), coalesce(p_media_urls, '{}'),
    nullif(btrim(coalesce(p_video_url,'')), ''), coalesce(v_campus,'MUST'),
    v_institution_id, 'PHYSICAL_PRODUCT', p_product_variants,
    coalesce(p_similar_listing_ids, '{}'), now(), 'safe'
  ) returning id into v_listing_id;

  if p_total_stock is not null then
    perform public.set_listing_inventory(v_listing_id, p_total_stock);
  end if;
  return v_listing_id;
end;
$function$;

create or replace function private.admin_update_managed_listing(
  p_listing_id uuid,
  p_title text,
  p_description text,
  p_category text,
  p_price numeric,
  p_compare_at_price numeric,
  p_condition text,
  p_location text,
  p_media_urls text[],
  p_video_url text,
  p_product_variants jsonb,
  p_similar_listing_ids uuid[],
  p_total_stock integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_listing public.listings%rowtype;
begin
  if auth.uid() is null or not coalesce(public.is_admin(), false) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
  if p_listing_id is null or p_title is null or length(btrim(p_title)) not between 3 and 120
     or p_description is null or length(btrim(p_description)) not between 12 and 3000
     or p_category is null or length(btrim(p_category)) not between 2 and 80
     or p_price is null or p_price <= 0
     or (p_compare_at_price is not null and p_compare_at_price < p_price)
     or p_condition not in ('new','used','refurbished')
     or p_media_urls is null or cardinality(p_media_urls) > 8
     or (p_video_url is not null and p_video_url !~ '^https://')
     or p_product_variants is null or jsonb_typeof(p_product_variants) <> 'array'
     or jsonb_array_length(p_product_variants) > 12
     or coalesce(cardinality(p_similar_listing_ids),0) > 12
     or (p_total_stock is not null and p_total_stock < 0) then
    raise exception 'INVALID_PRODUCT_DETAILS' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_media_urls) u(url) where url !~ '^https://') then
    raise exception 'INVALID_PRODUCT_MEDIA' using errcode = '22023';
  end if;
  if p_listing_id = any(coalesce(p_similar_listing_ids,'{}')) then
    raise exception 'PRODUCT_CANNOT_RECOMMEND_ITSELF' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_similar_listing_ids,'{}')) as sid
    left join public.listings l on l.id = sid and l.status = 'active' and l.deleted_at is null
    where l.id is null
  ) then
    raise exception 'SIMILAR_PRODUCT_NOT_FOUND' using errcode = '22023';
  end if;

  update public.listings
    set title = btrim(p_title),
        description = btrim(p_description),
        category = btrim(p_category),
        price = p_price,
        compare_at_price = p_compare_at_price,
        condition = p_condition::public.listing_condition,
        location = nullif(btrim(coalesce(p_location,'')), ''),
        media_urls = coalesce(p_media_urls,'{}'),
        video_url = nullif(btrim(coalesce(p_video_url,'')), ''),
        product_variants = p_product_variants,
        similar_listing_ids = coalesce(p_similar_listing_ids,'{}'),
        updated_at = now(),
        last_stock_confirmed_at = case when p_total_stock is not null then now() else last_stock_confirmed_at end
    where id = p_listing_id and deleted_at is null
    returning * into v_listing;
  if not found then
    raise exception 'PRODUCT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_total_stock is not null then
    perform public.set_listing_inventory(p_listing_id, p_total_stock);
  end if;
  return pg_catalog.to_jsonb(v_listing);
end;
$function$;

create or replace function private.admin_list_guest_cod_orders()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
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
              'line_total', i.line_total
            ) order by i.created_at
          ), '[]'::jsonb)
          from private.guest_cod_order_items i where i.order_id = o.id
        )
      ) order by o.created_at desc
    )
    from private.guest_cod_orders o
  ), '[]'::jsonb);
end;
$function$;

create or replace function private.admin_update_guest_cod_order(
  p_order_id uuid,
  p_status text,
  p_delivery_fee numeric,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order private.guest_cod_orders%rowtype;
  v_item record;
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
  elsif p_status = 'cancelled' and v_order.status <> 'cancelled' then
    for v_item in select listing_id, quantity from private.guest_cod_order_items where order_id = p_order_id
    loop
      update private.listing_inventory
        set reserved_quantity = greatest(0, reserved_quantity - v_item.quantity),
            updated_at = now()
        where listing_id = v_item.listing_id;
    end loop;
  end if;

  update private.guest_cod_orders
    set status = p_status,
        delivery_fee = p_delivery_fee,
        total_amount = greatest(0, subtotal - discount_total + p_delivery_fee),
        admin_note = nullif(btrim(coalesce(p_admin_note,'')), ''),
        referral_reward_status = case
          when p_status = 'completed' and referral_code is not null then 'earned'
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
$function$;

create or replace function public.create_guest_cod_order(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_location text,
  p_customer_note text,
  p_items jsonb,
  p_referral_code text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.create_guest_cod_order(
    p_customer_name, p_customer_phone, p_delivery_location, p_customer_note, p_items, p_referral_code
  );
$function$;

create or replace function public.admin_list_managed_listings()
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.admin_list_managed_listings();
$function$;

create or replace function public.admin_create_managed_listing(
  p_title text, p_description text, p_category text, p_price numeric,
  p_compare_at_price numeric, p_condition text, p_location text,
  p_media_urls text[], p_video_url text, p_product_variants jsonb,
  p_similar_listing_ids uuid[], p_total_stock integer default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $function$
  select private.admin_create_managed_listing(
    p_title, p_description, p_category, p_price, p_compare_at_price, p_condition,
    p_location, p_media_urls, p_video_url, p_product_variants, p_similar_listing_ids, p_total_stock
  );
$function$;

create or replace function public.admin_update_managed_listing(
  p_listing_id uuid, p_title text, p_description text, p_category text,
  p_price numeric, p_compare_at_price numeric, p_condition text, p_location text,
  p_media_urls text[], p_video_url text, p_product_variants jsonb,
  p_similar_listing_ids uuid[], p_total_stock integer default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.admin_update_managed_listing(
    p_listing_id, p_title, p_description, p_category, p_price, p_compare_at_price,
    p_condition, p_location, p_media_urls, p_video_url, p_product_variants,
    p_similar_listing_ids, p_total_stock
  );
$function$;

create or replace function public.admin_list_guest_cod_orders()
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.admin_list_guest_cod_orders();
$function$;

create or replace function public.admin_update_guest_cod_order(
  p_order_id uuid, p_status text, p_delivery_fee numeric, p_admin_note text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select private.admin_update_guest_cod_order(p_order_id, p_status, p_delivery_fee, p_admin_note);
$function$;

grant usage on schema private to anon, authenticated;
grant execute on function private.create_guest_cod_order(text,text,text,text,jsonb,text) to anon, authenticated;
grant execute on function private.admin_list_managed_listings() to authenticated;
grant execute on function private.admin_create_managed_listing(text,text,text,numeric,numeric,text,text,text[],text,jsonb,uuid[],integer) to authenticated;
grant execute on function private.admin_update_managed_listing(uuid,text,text,text,numeric,numeric,text,text,text[],text,jsonb,uuid[],integer) to authenticated;
grant execute on function private.admin_list_guest_cod_orders() to authenticated;
grant execute on function private.admin_update_guest_cod_order(uuid,text,numeric,text) to authenticated;

revoke all on function public.create_guest_cod_order(text,text,text,text,jsonb,text) from public;
revoke all on function public.admin_list_managed_listings() from public, anon;
revoke all on function public.admin_create_managed_listing(text,text,text,numeric,numeric,text,text,text[],text,jsonb,uuid[],integer) from public, anon;
revoke all on function public.admin_update_managed_listing(uuid,text,text,text,numeric,numeric,text,text,text[],text,jsonb,uuid[],integer) from public, anon;
revoke all on function public.admin_list_guest_cod_orders() from public, anon;
revoke all on function public.admin_update_guest_cod_order(uuid,text,numeric,text) from public, anon;

grant execute on function public.create_guest_cod_order(text,text,text,text,jsonb,text) to anon, authenticated;
grant execute on function public.admin_list_managed_listings() to authenticated;
grant execute on function public.admin_create_managed_listing(text,text,text,numeric,numeric,text,text,text[],text,jsonb,uuid[],integer) to authenticated;
grant execute on function public.admin_update_managed_listing(uuid,text,text,text,numeric,numeric,text,text,text[],text,jsonb,uuid[],integer) to authenticated;
grant execute on function public.admin_list_guest_cod_orders() to authenticated;
grant execute on function public.admin_update_guest_cod_order(uuid,text,numeric,text) to authenticated;

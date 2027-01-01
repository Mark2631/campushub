alter table private.guest_cod_order_items
  add column if not exists review_token uuid not null default gen_random_uuid();

create unique index if not exists guest_cod_order_items_review_token_uidx
  on private.guest_cod_order_items(review_token);

create table if not exists private.guest_product_reviews (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null unique references private.guest_cod_order_items(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete restrict,
  rating integer not null check (rating between 1 and 5),
  comment text not null check (length(btrim(comment)) between 8 and 800),
  created_at timestamptz not null default now()
);
create index if not exists guest_product_reviews_listing_created_idx
  on private.guest_product_reviews(listing_id, created_at desc);
alter table private.guest_product_reviews enable row level security;
revoke all on private.guest_product_reviews from anon, authenticated;

CREATE OR REPLACE FUNCTION private.get_verified_product_reviews(p_listing_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    (
      select pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'rating', r.rating,
          'comment', r.comment,
          'created_at', r.created_at,
          'verified_purchase', true
        ) order by r.created_at desc
      )
      from (
        select rating, comment, created_at
        from private.guest_product_reviews
        where listing_id = p_listing_id
        order by created_at desc
        limit 20
      ) r
    ),
    '[]'::jsonb
  );
$function$
;
CREATE OR REPLACE FUNCTION private.get_verified_review_request(p_review_token uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_result jsonb;
begin
  select pg_catalog.jsonb_build_object(
    'title', i.title_snapshot,
    'reviewed', exists(select 1 from private.guest_product_reviews r where r.order_item_id = i.id)
  )
  into v_result
  from private.guest_cod_order_items i
  join private.guest_cod_orders o on o.id = i.order_id
  where i.review_token = p_review_token
    and o.status = 'completed';

  if v_result is null then
    raise exception 'REVIEW_LINK_INVALID_OR_ORDER_NOT_COMPLETED' using errcode = 'P0002';
  end if;
  return v_result;
end;
$function$
;
CREATE OR REPLACE FUNCTION private.submit_verified_product_review(p_review_token uuid, p_rating integer, p_comment text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_item private.guest_cod_order_items%rowtype;
  v_review_id uuid;
begin
  if p_review_token is null or p_rating not between 1 and 5
     or p_comment is null or length(btrim(p_comment)) not between 8 and 800 then
    raise exception 'INVALID_REVIEW_DETAILS' using errcode = '22023';
  end if;

  select i.* into v_item
  from private.guest_cod_order_items i
  join private.guest_cod_orders o on o.id = i.order_id
  where i.review_token = p_review_token
    and o.status = 'completed'
  for update of i;

  if not found then
    raise exception 'REVIEW_LINK_INVALID_OR_ORDER_NOT_COMPLETED' using errcode = 'P0002';
  end if;

  insert into private.guest_product_reviews(order_item_id, listing_id, rating, comment)
  values (v_item.id, v_item.listing_id, p_rating, btrim(p_comment))
  returning id into v_review_id;

  return pg_catalog.jsonb_build_object('id', v_review_id, 'verified_purchase', true);
exception
  when unique_violation then
    raise exception 'REVIEW_ALREADY_SUBMITTED' using errcode = '23505';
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
CREATE OR REPLACE FUNCTION public.get_verified_product_reviews(p_listing_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select private.get_verified_product_reviews(p_listing_id);
$function$
;
CREATE OR REPLACE FUNCTION public.get_verified_review_request(p_review_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select private.get_verified_review_request(p_review_token);
$function$
;
CREATE OR REPLACE FUNCTION public.submit_verified_product_review(p_review_token uuid, p_rating integer, p_comment text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select private.submit_verified_product_review(p_review_token, p_rating, p_comment);
$function$
;

grant execute on function private.get_verified_product_reviews(uuid) to anon, authenticated;
grant execute on function private.get_verified_review_request(uuid) to anon, authenticated;
grant execute on function private.submit_verified_product_review(uuid,integer,text) to anon, authenticated;
grant execute on function private.admin_list_guest_cod_orders() to authenticated;
revoke all on function public.get_verified_product_reviews(uuid) from public;
revoke all on function public.get_verified_review_request(uuid) from public;
revoke all on function public.submit_verified_product_review(uuid,integer,text) from public;
grant execute on function public.get_verified_product_reviews(uuid) to anon, authenticated;
grant execute on function public.get_verified_review_request(uuid) to anon, authenticated;
grant execute on function public.submit_verified_product_review(uuid,integer,text) to anon, authenticated;

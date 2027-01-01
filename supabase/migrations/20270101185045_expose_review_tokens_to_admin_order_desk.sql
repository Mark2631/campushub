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

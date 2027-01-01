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
  if p_review_token is null or p_rating is null or p_rating not between 1 and 5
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

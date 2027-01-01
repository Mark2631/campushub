CREATE OR REPLACE FUNCTION private.admin_update_listing_commerce_details(p_listing_id uuid, p_delivery_fee numeric, p_estimated_delivery text, p_return_policy text, p_specifications text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_listing public.listings%rowtype;
begin
  if auth.uid() is null or not coalesce(public.is_admin(), false) then
    raise exception 'ADMIN_REQUIRED' using errcode = '42501';
  end if;
  if p_listing_id is null
     or (p_delivery_fee is not null and p_delivery_fee < 0)
     or length(coalesce(p_estimated_delivery,'')) > 120
     or length(coalesce(p_return_policy,'')) > 800
     or length(coalesce(p_specifications,'')) > 2500 then
    raise exception 'INVALID_COMMERCE_DETAILS' using errcode = '22023';
  end if;
  update public.listings
    set delivery_fee = p_delivery_fee,
        estimated_delivery = nullif(btrim(coalesce(p_estimated_delivery,'')), ''),
        return_policy = nullif(btrim(coalesce(p_return_policy,'')), ''),
        specifications = nullif(btrim(coalesce(p_specifications,'')), ''),
        updated_at = now()
    where id = p_listing_id and deleted_at is null
    returning * into v_listing;
  if not found then raise exception 'PRODUCT_NOT_FOUND' using errcode = 'P0002'; end if;
  return pg_catalog.jsonb_build_object(
    'id', v_listing.id,
    'delivery_fee', v_listing.delivery_fee,
    'estimated_delivery', v_listing.estimated_delivery,
    'return_policy', v_listing.return_policy,
    'specifications', v_listing.specifications
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_update_listing_commerce_details(p_listing_id uuid, p_delivery_fee numeric, p_estimated_delivery text, p_return_policy text, p_specifications text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select private.admin_update_listing_commerce_details(
    p_listing_id, p_delivery_fee, p_estimated_delivery, p_return_policy, p_specifications
  );
$function$
;

grant execute on function private.admin_update_listing_commerce_details(uuid,numeric,text,text,text) to authenticated;
revoke all on function public.admin_update_listing_commerce_details(uuid,numeric,text,text,text) from public, anon;
grant execute on function public.admin_update_listing_commerce_details(uuid,numeric,text,text,text) to authenticated;

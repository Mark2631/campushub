CREATE OR REPLACE FUNCTION private.admin_list_managed_listings()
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
      pg_catalog.to_jsonb(l) || pg_catalog.jsonb_build_object(
        'stock_total', i.total_quantity,
        'stock_reserved', coalesce(i.reserved_quantity, 0),
        'stock_sold', coalesce(i.sold_quantity, 0)
      )
      order by l.updated_at desc
    )
    from public.listings l
    left join private.listing_inventory i on i.listing_id = l.id
    where l.deleted_at is null
  ), '[]'::jsonb);
end;
$function$
;

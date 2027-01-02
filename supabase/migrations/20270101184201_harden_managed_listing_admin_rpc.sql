CREATE OR REPLACE FUNCTION private.admin_create_managed_listing(p_title text, p_description text, p_category text, p_price numeric, p_compare_at_price numeric, p_condition text, p_location text, p_media_urls text[], p_video_url text, p_product_variants jsonb, p_similar_listing_ids uuid[], p_total_stock integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
     or p_condition is null or p_condition not in ('new','used','refurbished')
     or p_media_urls is null or cardinality(p_media_urls) > 8
     or (p_video_url is not null and btrim(p_video_url) <> '' and p_video_url !~ '^https://')
     or p_product_variants is null or jsonb_typeof(p_product_variants) <> 'array'
     or jsonb_array_length(p_product_variants) > 12
     or coalesce(cardinality(p_similar_listing_ids),0) > 12
     or (p_total_stock is not null and p_total_stock < 0) then
    raise exception 'INVALID_PRODUCT_DETAILS' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_media_urls) as media(url) where media.url is null or media.url !~ '^https://') then
    raise exception 'INVALID_PRODUCT_MEDIA' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(coalesce(p_similar_listing_ids,'{}'::uuid[])) as s(similar_id)
    left join public.listings l on l.id=s.similar_id and l.status='active' and l.deleted_at is null
    where l.id is null
  ) then
    raise exception 'SIMILAR_PRODUCT_NOT_FOUND' using errcode = '22023';
  end if;

  select coalesce(p.institution_id, must_institution.id), coalesce(p.campus, 'MUST')
    into v_institution_id, v_campus
    from public.profiles p
    left join lateral (
      select i.id from public.institutions i
      where lower(i.short_name) = 'must' or lower(coalesce(i.code,'')) = 'must'
      order by case when i.status = 'active' then 0 else 1 end
      limit 1
    ) as must_institution on true
    where p.id = auth.uid();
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
    nullif(btrim(coalesce(p_video_url,'')), ''), v_campus,
    v_institution_id, 'PHYSICAL_PRODUCT', p_product_variants,
    coalesce(p_similar_listing_ids, '{}'), now(), 'safe'
  ) returning id into v_listing_id;

  if p_total_stock is not null then
    perform public.set_listing_inventory(v_listing_id, p_total_stock);
  end if;
  return v_listing_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION private.admin_update_managed_listing(p_listing_id uuid, p_title text, p_description text, p_category text, p_price numeric, p_compare_at_price numeric, p_condition text, p_location text, p_media_urls text[], p_video_url text, p_product_variants jsonb, p_similar_listing_ids uuid[], p_total_stock integer DEFAULT NULL::integer)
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
     or p_title is null or length(btrim(p_title)) not between 3 and 120
     or p_description is null or length(btrim(p_description)) not between 12 and 3000
     or p_category is null or length(btrim(p_category)) not between 2 and 80
     or p_price is null or p_price <= 0
     or (p_compare_at_price is not null and p_compare_at_price < p_price)
     or p_condition is null or p_condition not in ('new','used','refurbished')
     or p_media_urls is null or cardinality(p_media_urls) > 8
     or (p_video_url is not null and btrim(p_video_url) <> '' and p_video_url !~ '^https://')
     or p_product_variants is null or jsonb_typeof(p_product_variants) <> 'array'
     or jsonb_array_length(p_product_variants) > 12
     or coalesce(cardinality(p_similar_listing_ids),0) > 12
     or (p_total_stock is not null and p_total_stock < 0) then
    raise exception 'INVALID_PRODUCT_DETAILS' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(p_media_urls) as media(url) where media.url is null or media.url !~ '^https://') then
    raise exception 'INVALID_PRODUCT_MEDIA' using errcode = '22023';
  end if;
  if p_listing_id = any(coalesce(p_similar_listing_ids,'{}'::uuid[])) then
    raise exception 'PRODUCT_CANNOT_RECOMMEND_ITSELF' using errcode = '22023';
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_similar_listing_ids,'{}'::uuid[])) as s(similar_id)
    left join public.listings l on l.id = s.similar_id and l.status = 'active' and l.deleted_at is null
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
$function$
;

grant execute on function private.admin_create_managed_listing(text,text,text,numeric,numeric,text,text,text[],text,jsonb,uuid[],integer) to authenticated;
grant execute on function private.admin_update_managed_listing(uuid,text,text,text,numeric,numeric,text,text,text[],text,jsonb,uuid[],integer) to authenticated;

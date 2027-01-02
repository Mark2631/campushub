-- Keep inventory as the source of truth for public product availability.
-- Products with configured inventory are public only while at least one unit
-- is neither reserved nor sold. Unconfigured listings retain legacy visibility.

create or replace function private.listing_has_available_stock(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select not exists (
    select 1
    from private.listing_inventory as inventory
    where inventory.listing_id = p_listing_id
      and inventory.total_quantity - inventory.reserved_quantity - inventory.sold_quantity <= 0
  );
$function$;

revoke all on function private.listing_has_available_stock(uuid) from public;
grant execute on function private.listing_has_available_stock(uuid) to anon, authenticated;

-- Public anonymous reads: hide exhausted products at the database boundary,
-- covering homepage, search, category pages, similar products and direct URLs.
drop policy if exists campustrader_public_active_listings_read on public.listings;
create policy campustrader_public_active_listings_read
on public.listings
for select
to anon
using (
  status = 'active'::public.listing_status
  and deleted_at is null
  and hidden_at is null
  and moderation_status = 'safe'
  and exists (
    select 1
    from public.institutions as institution
    where institution.id = listings.institution_id
      and institution.status = 'active'
  )
  and private.listing_has_available_stock(id)
);

-- Authenticated users retain admin and own-listing access. Other authenticated
-- visitors receive the same stock-aware public visibility as anonymous users.
drop policy if exists campustrader_authenticated_listing_read on public.listings;
create policy campustrader_authenticated_listing_read
on public.listings
for select
to authenticated
using (
  coalesce((select public.is_admin()), false)
  or (user_id = (select auth.uid()) and seller_id = (select auth.uid()))
  or (
    status = 'active'::public.listing_status
    and deleted_at is null
    and hidden_at is null
    and moderation_status = 'safe'
    and exists (
      select 1
      from public.institutions as institution
      where institution.id = listings.institution_id
        and institution.status = 'active'
    )
    and private.listing_has_available_stock(id)
  )
);

comment on function private.listing_has_available_stock(uuid) is
  'Returns true for listings without managed inventory, or with at least one unreserved unsold unit. Used by public listing RLS policies.';

-- The old enquiry RPC is no longer used by the cart. Keep its historical rows
-- and admin read workflow, but close the unused authenticated write endpoint.
revoke all on function public.create_whatsapp_order_enquiry(text, jsonb) from anon, authenticated;

alter table private.guest_cod_order_rate_limits
  add column if not exists id bigint generated always as identity;

do $block$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'private.guest_cod_order_rate_limits'::regclass
      and contype = 'p'
  ) then
    alter table private.guest_cod_order_rate_limits
      add constraint guest_cod_order_rate_limits_pkey primary key (id);
  end if;
end;
$block$;

create index if not exists guest_cod_order_items_listing_id_idx
  on private.guest_cod_order_items (listing_id);
create or replace function public.get_campustrader_whatsapp()
returns text
language sql
stable
security invoker
set search_path = ''
as $function$
  select '254753092312'::text;
$function$;

revoke all on function public.get_campustrader_whatsapp() from public;
grant execute on function public.get_campustrader_whatsapp() to anon, authenticated;

create index if not exists customer_rewards_redeemed_order_id_idx
  on private.customer_rewards(redeemed_order_id);
alter table private.guest_cod_orders add column if not exists share_code text;

create table if not exists private.customer_referral_codes (
  customer_phone text primary key,
  referral_code text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists private.customer_referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_phone text not null,
  referred_phone text not null unique,
  order_id uuid not null unique references private.guest_cod_orders(id) on delete cascade,
  referral_code text not null,
  status text not null default 'pending' check (status in ('pending','earned','not_eligible')),
  reward_amount numeric(12,2) not null default 100 check (reward_amount > 0),
  reward_code text,
  created_at timestamptz not null default now(),
  earned_at timestamptz
);
create table if not exists private.customer_rewards (
  id uuid primary key default gen_random_uuid(),
  customer_phone text not null,
  reward_code text not null unique,
  amount numeric(12,2) not null check (amount > 0),
  status text not null default 'available' check (status in ('available','redeemed')),
  source_referral_id uuid not null unique references private.customer_referrals(id) on delete restrict,
  redeemed_order_id uuid references private.guest_cod_orders(id) on delete set null,
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);
create index if not exists customer_referrals_referrer_phone_idx on private.customer_referrals(referrer_phone, status);
create index if not exists customer_rewards_phone_status_idx on private.customer_rewards(customer_phone, status);
alter table private.customer_referral_codes enable row level security;
alter table private.customer_referrals enable row level security;
alter table private.customer_rewards enable row level security;
revoke all on private.customer_referral_codes, private.customer_referrals, private.customer_rewards from anon, authenticated;

undefined;

CREATE OR REPLACE FUNCTION public.create_guest_cod_order_with_rewards(p_customer_name text, p_customer_phone text, p_delivery_location text, p_customer_note text, p_items jsonb, p_referral_code text, p_reward_code text)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
  select private.create_guest_cod_order_with_rewards(
    p_customer_name, p_customer_phone, p_delivery_location, p_customer_note,
    p_items, p_referral_code, p_reward_code
  );
$function$
;

grant execute on function private.create_guest_cod_order_with_rewards(text,text,text,text,jsonb,text,text) to anon, authenticated;
grant execute on function private.admin_list_guest_cod_orders() to authenticated;
grant execute on function private.admin_update_guest_cod_order(uuid,text,numeric,text) to authenticated;
revoke all on function public.create_guest_cod_order_with_rewards(text,text,text,text,jsonb,text,text) from public;
grant execute on function public.create_guest_cod_order_with_rewards(text,text,text,text,jsonb,text,text) to anon, authenticated;

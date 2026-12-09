BEGIN;
-- Retire admin-only payment, escrow and rider RPCs that are not part of the
-- enquiry-led release. Active moderation, admin-role and notification RPCs
-- remain available and retain their explicit is_admin() checks.
REVOKE ALL ON FUNCTION public.admin_assign_delivery_rider(uuid,uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_configure_manual_payments(text,text,text,text,boolean,numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_record_manual_payout(uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_record_manual_refund(uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_release_protected_order(uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_resolve_order_dispute(uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_set_rider_profile(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_update_checkout_config(numeric,integer,integer,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_update_manual_delivery(uuid,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_upsert_delivery_zone(text,text,numeric,uuid,boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_verify_manual_payment(uuid,uuid,boolean,numeric,text) FROM PUBLIC, anon, authenticated;
COMMIT;

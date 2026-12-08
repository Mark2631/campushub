BEGIN;
-- Checkout, payment, seller-order and rider RPCs are not part of the current
-- enquiry-only managed marketplace release. Preserve their definitions for
-- historical reference, but remove client execution privileges.
REVOKE ALL ON FUNCTION public.create_marketplace_order(uuid,integer,text,text,text,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_marketplace_order(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.buyer_confirm_order_receipt(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_manual_payment_instructions(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_order_fulfillment_details(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.open_order_dispute(uuid,text,text,text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.request_order_payment(uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_manual_payment_reference(uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.seller_accept_marketplace_order(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.seller_confirm_pickup_handover(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.seller_decline_marketplace_order(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.seller_issue_delivery_handoff_code(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rider_advance_delivery(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rider_confirm_delivery_pickup(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rider_report_delivery_problem(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rider_set_availability(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_checkout_config() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_listing_inventory(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_listing_inventory(uuid,integer) FROM PUBLIC, anon, authenticated;
COMMIT;

-- Manual rider assignment details for CampusTrader-coordinated delivery.
-- Rider details are visible only to the requester and administrators under the
-- existing delivery_service_requests RLS policies. No automated dispatch/payment.
ALTER TABLE public.delivery_service_requests
  ADD COLUMN IF NOT EXISTS assigned_rider_name text,
  ADD COLUMN IF NOT EXISTS assigned_rider_phone text,
  ADD COLUMN IF NOT EXISTS rider_availability text NOT NULL DEFAULT 'not_assigned';

DO $$
BEGIN
  ALTER TABLE public.delivery_service_requests
    ADD CONSTRAINT delivery_service_requests_rider_availability_check
    CHECK (rider_availability IN ('not_assigned', 'available', 'assigned', 'unavailable'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

COMMENT ON COLUMN public.delivery_service_requests.assigned_rider_name IS
  'Rider manually assigned by CampusTrader staff to this delivery request.';
COMMENT ON COLUMN public.delivery_service_requests.assigned_rider_phone IS
  'Contact number for the rider manually assigned to this request; visible only to the requester and administrators.';
COMMENT ON COLUMN public.delivery_service_requests.rider_availability IS
  'Manually maintained availability for the rider on this request; not a live dispatch signal.';

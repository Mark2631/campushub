-- Allow guest concierge requests for any institution currently enabled in the app.
-- The policy validates the target institution against the active institutions
-- table instead of hard-coding MUST, while keeping anonymous rows ownerless
-- and open until CampusTrader follows up.
DROP POLICY IF EXISTS item_requests_guest_insert ON public.item_requests;

CREATE POLICY item_requests_guest_insert
ON public.item_requests
FOR INSERT
TO anon
WITH CHECK (
  user_id IS NULL
  AND status = 'open'
  AND EXISTS (
    SELECT 1
    FROM public.institutions AS i
    WHERE i.id = item_requests.institution_id
      AND i.status = 'active'
  )
);

-- Public business cards should only be visible for institutions currently
-- enabled on CampusTrader.
DROP POLICY IF EXISTS public_businesses_anon_read ON public.businesses;

CREATE POLICY public_businesses_anon_read
ON public.businesses
FOR SELECT
TO anon
USING (
  COALESCE(status, 'active') = 'active'
  AND EXISTS (
    SELECT 1
    FROM public.institutions AS i
    WHERE i.id = businesses.institution_id
      AND i.status = 'active'
  )
);

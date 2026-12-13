-- Prevent business owners from moving their business record outside
-- their own institution through the otherwise permissive owner update policy.
DROP POLICY IF EXISTS hardening_businesses_update_institution ON public.businesses;

CREATE POLICY hardening_businesses_update_institution
ON public.businesses
AS RESTRICTIVE
FOR UPDATE
TO authenticated
USING (
  COALESCE(public.is_admin(), false)
  OR (
    owner_id = (SELECT auth.uid())
    AND user_id = (SELECT auth.uid())
    AND institution_id = (SELECT private.current_active_institution_id())
  )
)
WITH CHECK (
  COALESCE(public.is_admin(), false)
  OR (
    owner_id = (SELECT auth.uid())
    AND user_id = (SELECT auth.uid())
    AND institution_id = (SELECT private.current_active_institution_id())
  )
);

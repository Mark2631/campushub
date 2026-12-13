-- Let signed-in users permanently remove only their own notification rows.
-- This is separate from the institution-scoped ALL policy so users can clear
-- their personal notification inbox even if their active institution changes.
DROP POLICY IF EXISTS notifications_delete_own ON public.notifications;

CREATE POLICY notifications_delete_own
ON public.notifications
FOR DELETE
TO authenticated
USING (user_id = (SELECT auth.uid()));

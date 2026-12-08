DROP POLICY IF EXISTS whatsapp_order_enquiries_owner_select ON public.whatsapp_order_enquiries;
DROP POLICY IF EXISTS whatsapp_order_enquiries_admin_select ON public.whatsapp_order_enquiries;
CREATE POLICY whatsapp_order_enquiries_select_scoped
ON public.whatsapp_order_enquiries FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id OR (SELECT public.is_admin()));

-- Admin moderation requires SELECT visibility for sold and hidden rows.
-- Public visibility remains restricted to safe, active listings.
CREATE POLICY "campustrader_admin_select_all_listings"
ON public.listings FOR SELECT TO authenticated
USING ((SELECT public.is_admin()));

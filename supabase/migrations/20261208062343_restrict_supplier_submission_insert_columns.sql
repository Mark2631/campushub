BEGIN;
REVOKE ALL ON TABLE public.supplier_submissions FROM PUBLIC, anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON TABLE public.supplier_submissions TO authenticated;
GRANT INSERT (
  id, supplier_id, contact_name, contact_phone, title, category,
  supplier_price, negotiable, condition, description, item_location, media_paths
) ON public.supplier_submissions TO authenticated;
COMMIT;

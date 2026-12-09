REVOKE EXECUTE ON FUNCTION public.create_marketplace_order(uuid, integer, text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_marketplace_order(uuid, integer, text, text, text, text, text, text, text) TO authenticated;

-- The sponsorship control is an administrator-only action.
-- Keep authenticated access for the admin dashboard; the function body also enforces is_admin().
REVOKE EXECUTE ON FUNCTION public.admin_set_listing_sponsorship(uuid, integer) FROM anon;

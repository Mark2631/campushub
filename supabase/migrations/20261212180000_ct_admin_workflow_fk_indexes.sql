BEGIN;

CREATE INDEX IF NOT EXISTS item_request_admin_notes_updated_by_idx
  ON public.item_request_admin_notes(updated_by)
  WHERE updated_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS item_request_contacts_user_id_idx
  ON public.item_request_contacts(user_id)
  WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS supplier_submission_admin_notes_updated_by_idx
  ON public.supplier_submission_admin_notes(updated_by)
  WHERE updated_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS supplier_submissions_published_listing_id_idx
  ON public.supplier_submissions(published_listing_id)
  WHERE published_listing_id IS NOT NULL;

COMMIT;

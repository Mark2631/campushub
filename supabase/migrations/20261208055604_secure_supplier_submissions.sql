BEGIN;

CREATE TABLE IF NOT EXISTS public.supplier_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_name text NOT NULL CHECK (length(btrim(contact_name)) BETWEEN 2 AND 120),
  contact_phone text NOT NULL CHECK (length(btrim(contact_phone)) BETWEEN 7 AND 24),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 100),
  category text NOT NULL CHECK (length(btrim(category)) BETWEEN 2 AND 80),
  supplier_price numeric(12,2) NOT NULL CHECK (supplier_price > 0),
  negotiable boolean NOT NULL DEFAULT false,
  condition text NOT NULL CHECK (condition IN ('New','Used','Refurbished','Service')),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 10 AND 1500),
  item_location text,
  media_paths text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','reviewing','approved','rejected')),
  admin_note text,
  customer_price numeric(12,2) CHECK (customer_price IS NULL OR customer_price > 0),
  reviewed_by uuid REFERENCES auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT supplier_submissions_media_count CHECK (cardinality(media_paths) BETWEEN 1 AND 6),
  CONSTRAINT supplier_submissions_approved_price CHECK (status <> 'approved' OR customer_price IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS supplier_submissions_status_created_idx
  ON public.supplier_submissions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS supplier_submissions_supplier_created_idx
  ON public.supplier_submissions(supplier_id, created_at DESC);

ALTER TABLE public.supplier_submissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS supplier_submissions_select_scoped ON public.supplier_submissions;
CREATE POLICY supplier_submissions_select_scoped
ON public.supplier_submissions
FOR SELECT TO authenticated
USING (supplier_id = (SELECT auth.uid()) OR (SELECT public.is_admin()));

DROP POLICY IF EXISTS supplier_submissions_insert_own ON public.supplier_submissions;
CREATE POLICY supplier_submissions_insert_own
ON public.supplier_submissions
FOR INSERT TO authenticated
WITH CHECK (
  supplier_id = (SELECT auth.uid())
  AND status = 'submitted'
  AND admin_note IS NULL
  AND customer_price IS NULL
  AND reviewed_by IS NULL
  AND reviewed_at IS NULL
  AND cardinality(media_paths) BETWEEN 1 AND 6
  AND NOT EXISTS (
    SELECT 1
    FROM unnest(media_paths) AS media(path)
    WHERE media.path !~ (
      '^' || (SELECT auth.uid())::text || '/' || id::text || '/[A-Za-z0-9._-]+$'
    )
  )
);

DROP POLICY IF EXISTS supplier_submissions_admin_update ON public.supplier_submissions;
CREATE POLICY supplier_submissions_admin_update
ON public.supplier_submissions
FOR UPDATE TO authenticated
USING ((SELECT public.is_admin()))
WITH CHECK (
  (SELECT public.is_admin())
  AND status IN ('submitted','reviewing','approved','rejected','published')
  AND (customer_price IS NULL OR customer_price > 0)
);

DROP POLICY IF EXISTS supplier_submissions_owner_delete_pending ON public.supplier_submissions;
CREATE POLICY supplier_submissions_owner_delete_pending
ON public.supplier_submissions
FOR DELETE TO authenticated
USING (supplier_id = (SELECT auth.uid()) AND status = 'submitted');

REVOKE ALL ON TABLE public.supplier_submissions FROM PUBLIC, anon;
GRANT SELECT, UPDATE, DELETE ON TABLE public.supplier_submissions TO authenticated;
GRANT INSERT (
  id, supplier_id, contact_name, contact_phone, title, category,
  supplier_price, negotiable, condition, description, item_location, media_paths
) ON public.supplier_submissions TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'supplier-submissions',
  'supplier-submissions',
  false,
  8388608,
  ARRAY['image/jpeg','image/png','image/webp']::text[]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 8388608,
    allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp']::text[];

DROP POLICY IF EXISTS supplier_submission_upload_own ON storage.objects;
CREATE POLICY supplier_submission_upload_own
ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'supplier-submissions'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND EXISTS (
    SELECT 1
    FROM public.supplier_submissions AS s
    WHERE s.id::text = (storage.foldername(name))[2]
      AND s.supplier_id = (SELECT auth.uid())
      AND s.status = 'submitted'
      AND name = ANY(s.media_paths)
  )
);

DROP POLICY IF EXISTS supplier_submission_read_scoped ON storage.objects;
CREATE POLICY supplier_submission_read_scoped
ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id = 'supplier-submissions'
  AND (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR (SELECT public.is_admin())
  )
);

DROP POLICY IF EXISTS supplier_submission_delete_own_pending ON storage.objects;
CREATE POLICY supplier_submission_delete_own_pending
ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id = 'supplier-submissions'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  AND EXISTS (
    SELECT 1
    FROM public.supplier_submissions AS s
    WHERE s.id::text = (storage.foldername(name))[2]
      AND s.supplier_id = (SELECT auth.uid())
      AND s.status = 'submitted'
      AND name = ANY(s.media_paths)
  )
);

COMMIT;

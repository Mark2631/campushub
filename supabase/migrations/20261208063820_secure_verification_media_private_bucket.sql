BEGIN;

UPDATE storage.buckets
SET public = false,
    file_size_limit = 8388608,
    allowed_mime_types = ARRAY['image/jpeg','image/jpg','image/png','image/webp','application/pdf']::text[]
WHERE id = 'verification-media';

-- Remove both the historical broad policies and the live scoped policies so
-- this migration is safe to apply whether the project has policy drift or not.
DROP POLICY IF EXISTS "Public can view verification media" ON storage.objects;
DROP POLICY IF EXISTS "Users can view verification media" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload verification media" ON storage.objects;
DROP POLICY IF EXISTS "Users can update verification media" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete verification media" ON storage.objects;
DROP POLICY IF EXISTS "Users can view own verification media" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload own verification media" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own verification media" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own verification media" ON storage.objects;

CREATE POLICY campustrader_verification_media_select_owner_admin
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'verification-media'
  AND (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR (SELECT public.is_admin())
  )
);

CREATE POLICY campustrader_verification_media_insert_owner
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'verification-media'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

CREATE POLICY campustrader_verification_media_update_owner_admin
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'verification-media'
  AND (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR (SELECT public.is_admin())
  )
)
WITH CHECK (
  bucket_id = 'verification-media'
  AND (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR (SELECT public.is_admin())
  )
);

CREATE POLICY campustrader_verification_media_delete_owner_admin
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'verification-media'
  AND (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR (SELECT public.is_admin())
  )
);

COMMIT;

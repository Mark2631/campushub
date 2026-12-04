-- Public seller-submission media is isolated from normal authenticated listing uploads.
-- Only product/service listing media belongs here; never upload identity documents or private records.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'seller-submissions',
  'seller-submissions',
  true,
  20971520,
  ARRAY['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 20971520,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Public seller submission media uploads" ON storage.objects;
CREATE POLICY "Public seller submission media uploads"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'seller-submissions'
  AND (storage.foldername(name))[1] ~ '^[0-9a-f-]{36}$'
);

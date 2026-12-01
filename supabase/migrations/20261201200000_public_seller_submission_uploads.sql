-- Allow unauthenticated visitors to upload media only into isolated seller-submission folders.
-- The objects are public-read because the listing-media bucket is public; no listing rows are created.
DROP POLICY IF EXISTS "Public seller submission media uploads" ON storage.objects;
CREATE POLICY "Public seller submission media uploads"
ON storage.objects
FOR INSERT
TO anon, authenticated
WITH CHECK (
  bucket_id = 'listing-media'
  AND (storage.foldername(name))[1] = 'seller-submissions'
);

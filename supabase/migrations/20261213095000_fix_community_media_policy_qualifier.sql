-- Qualify the outer storage.objects name so the subquery does not resolve
-- it as communities.name.
DROP POLICY IF EXISTS "Authenticated users can upload community media" ON storage.objects;

CREATE POLICY "Authenticated users can upload community media"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'community-media'
  AND (storage.foldername(objects.name))[2] = (SELECT auth.uid())::text
  AND (
    (SELECT is_admin())
    OR EXISTS (
      SELECT 1
      FROM public.communities AS c
      WHERE c.id::text = (storage.foldername(objects.name))[1]
        AND c.status = 'active'
        AND c.posting_mode = 'everyone'
    )
  )
);

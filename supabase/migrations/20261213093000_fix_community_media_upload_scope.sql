-- Match the actual community-media object path: community_id/user_id/file.
DROP POLICY IF EXISTS "Authenticated users can upload community media" ON storage.objects;

CREATE POLICY "Authenticated users can upload community media"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'community-media'
  AND (storage.foldername(name))[2] = (SELECT auth.uid())::text
  AND (
    (SELECT is_admin())
    OR EXISTS (
      SELECT 1
      FROM public.communities AS c
      WHERE c.id::text = (storage.foldername(name))[1]
        AND c.status = 'active'
        AND c.posting_mode = 'everyone'
    )
  )
);

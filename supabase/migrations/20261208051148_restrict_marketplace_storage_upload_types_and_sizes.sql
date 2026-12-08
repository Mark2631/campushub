UPDATE storage.buckets
SET file_size_limit = CASE name
  WHEN 'listing-media' THEN 20971520
  WHEN 'community-media' THEN 5242880
  WHEN 'profile-media' THEN 5242880
  WHEN 'verification-media' THEN 8388608
  ELSE file_size_limit END,
  allowed_mime_types = CASE name
    WHEN 'listing-media' THEN ARRAY['image/jpeg','image/jpg','image/png','image/webp','video/mp4','video/webm','video/quicktime','video/mov']::text[]
    WHEN 'community-media' THEN ARRAY['image/jpeg','image/jpg','image/png','image/webp']::text[]
    WHEN 'profile-media' THEN ARRAY['image/jpeg','image/jpg','image/png','image/webp']::text[]
    WHEN 'verification-media' THEN ARRAY['image/jpeg','image/jpg','image/png','image/webp','application/pdf']::text[]
    ELSE allowed_mime_types END
WHERE name IN ('listing-media','community-media','profile-media','verification-media');

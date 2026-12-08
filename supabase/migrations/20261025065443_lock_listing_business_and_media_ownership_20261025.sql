-- Remove policies that permit campus peers to modify or delete other people's records.
drop policy if exists "hardening_listings_update_institution" on public.listings;
drop policy if exists "hardening_listings_delete_institution" on public.listings;
drop policy if exists "hardening_businesses_update_institution" on public.businesses;

-- Retain the existing explicit owner and administrator listing/business policies.
-- Storage paths are already organized under the uploading user's UUID.
drop policy if exists "Authenticated users can upload listing media" on storage.objects;
drop policy if exists "Users can delete listing media" on storage.objects;
drop policy if exists "Users can update listing media" on storage.objects;
drop policy if exists "Authenticated users can upload profile media" on storage.objects;
drop policy if exists "Users can delete profile media" on storage.objects;
drop policy if exists "Users can update profile media" on storage.objects;

create policy "campustrader_listing_media_insert_owner" on storage.objects
for insert to authenticated
with check (bucket_id='listing-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "campustrader_listing_media_update_owner" on storage.objects
for update to authenticated
using (bucket_id='listing-media' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='listing-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "campustrader_listing_media_delete_owner" on storage.objects
for delete to authenticated
using (bucket_id='listing-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "campustrader_profile_media_insert_owner" on storage.objects
for insert to authenticated
with check (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "campustrader_profile_media_update_owner" on storage.objects
for update to authenticated
using (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "campustrader_profile_media_delete_owner" on storage.objects
for delete to authenticated
using (bucket_id='profile-media' and (storage.foldername(name))[1]=(select auth.uid())::text);

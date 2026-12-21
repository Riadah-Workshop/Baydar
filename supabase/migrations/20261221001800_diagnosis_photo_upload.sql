-- Photo diagnosis: the app now uploads the photo straight to its owner's private folder and sends the
-- diagnose server function only the file's name. A photo carried inside the request to the function
-- failed on some phones and browsers ("Load failed"); Storage is made for uploads and answers clearly.
-- Only active (not suspended) users may upload, and only into their own folder, as for land photos.
drop policy if exists "diagnosis photos upload own" on storage.objects;
create policy "diagnosis photos upload own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'diagnosis-photos' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active_user());

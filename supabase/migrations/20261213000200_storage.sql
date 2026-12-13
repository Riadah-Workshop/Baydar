-- Private bucket for professional verification documents.
-- Files live under "<user id>/<file name>". Owners upload and read their own;
-- admins read all. Nobody else can list or read them.
insert into storage.buckets (id, name, public)
values ('verification', 'verification', false)
on conflict (id) do nothing;

create policy "verification upload own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "verification read own or admin" on storage.objects
  for select to authenticated
  using (bucket_id = 'verification' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

create policy "verification delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'verification' and (storage.foldername(name))[1] = auth.uid()::text);

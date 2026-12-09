insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('imports', 'imports', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;
create policy "gym members upload import photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'imports' and public.is_gym_member(((storage.foldername(name))[1])::uuid));
create policy "gym members read import photos" on storage.objects for select to authenticated
  using (bucket_id = 'imports' and public.is_gym_member(((storage.foldername(name))[1])::uuid));

-- Receipt photos: a private bucket only the five members can upload to and read (through short-lived signed links).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_member());
create policy receipts_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.is_member());

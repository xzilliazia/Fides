-- 1. Storage bucket for user profile avatars.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "Avatar images are publicly readable" on storage.objects;
create policy "Avatar images are publicly readable"
  on storage.objects
  for select
  using (bucket_id = 'avatars');

drop policy if exists "Users can upload their own avatar" on storage.objects;
create policy "Users can upload their own avatar"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update their own avatar" on storage.objects;
create policy "Users can update their own avatar"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete their own avatar" on storage.objects;
create policy "Users can delete their own avatar"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 2. Storage bucket for administrator-uploaded equipment images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'equipment-images',
  'equipment-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "Equipment images are publicly readable" on storage.objects;
create policy "Equipment images are publicly readable"
  on storage.objects
  for select
  using (bucket_id = 'equipment-images');

drop policy if exists "Admin can manage equipment images" on storage.objects;
create policy "Admin can manage equipment images"
  on storage.objects
  for all
  to authenticated
  using (
    bucket_id = 'equipment-images'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  )
  with check (
    bucket_id = 'equipment-images'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

-- 3. Storage bucket and metadata table for official lab documents.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lab-documents',
  'lab-documents',
  true,
  10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do nothing;

drop policy if exists "Lab documents files are publicly readable" on storage.objects;
create policy "Lab documents files are publicly readable"
  on storage.objects
  for select
  using (bucket_id = 'lab-documents');

drop policy if exists "Admin can manage lab document files" on storage.objects;
create policy "Admin can manage lab document files"
  on storage.objects
  for all
  to authenticated
  using (
    bucket_id = 'lab-documents'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  )
  with check (
    bucket_id = 'lab-documents'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

create table if not exists public.lab_documents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title) <> ''),
  category text not null check (category in ('sop', 'panduan', 'praktikum')),
  description text,
  file_url text not null check (file_url ~* '^https?://'),
  file_size_bytes bigint check (file_size_bytes is null or file_size_bytes >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists lab_documents_updated_at_idx
  on public.lab_documents (updated_at desc);

alter table public.lab_documents enable row level security;

revoke all on public.lab_documents from anon, authenticated;
grant select, insert, update, delete on public.lab_documents to authenticated;

drop policy if exists "Authenticated users can view lab documents" on public.lab_documents;
create policy "Authenticated users can view lab documents"
  on public.lab_documents
  for select
  to authenticated
  using (true);

drop policy if exists "Admin can manage lab documents" on public.lab_documents;
create policy "Admin can manage lab documents"
  on public.lab_documents
  for all
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- Run ONCE in the Supabase SQL Editor, after schema.sql. Adds pupil photos (private storage) for ID cards and scanning.
alter table students add column if not exists photo_path text;
insert into storage.buckets (id, name, public) values ('student-photos','student-photos', false) on conflict (id) do nothing;
create policy "staff view photos" on storage.objects for select using (bucket_id='student-photos'
  and my_role() in ('principal','vice_principal','admission_officer','exam_officer','teacher'));
create policy "admission adds photos" on storage.objects for insert with check (bucket_id='student-photos'
  and my_role() in ('principal','vice_principal','admission_officer'));
create policy "admission replaces photos" on storage.objects for update using (bucket_id='student-photos'
  and my_role() in ('principal','vice_principal','admission_officer'));

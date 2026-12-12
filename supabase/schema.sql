-- Run in Supabase SQL Editor. Roles: principal, vice_principal, admission_officer, exam_officer, teacher, bursar, parent, student
create table profiles (id uuid primary key references auth.users on delete cascade,
  full_name text not null, role text not null default 'parent');
create table students (id uuid primary key default gen_random_uuid(), reg_no text unique,
  full_name text not null, dob date, gender text, class_name text, guardian_name text,
  guardian_phone text, previous_school text, user_id uuid references auth.users, created_at timestamptz default now());
create table parent_students (parent_id uuid references profiles(id) on delete cascade,
  student_id uuid references students(id) on delete cascade, primary key(parent_id, student_id));
create table applications (id uuid primary key default gen_random_uuid(), applicant_name text not null,
  dob date, gender text, class_applied text, guardian_name text, guardian_phone text, previous_school text,
  status text default 'pending' check (status in ('pending','approved','rejected')), created_at timestamptz default now());
create table subjects (id serial primary key, name text unique not null);
create table results (id uuid primary key default gen_random_uuid(),
  student_id uuid references students(id) on delete cascade, subject_id int references subjects(id),
  term int check (term between 1 and 3), year int, ca numeric default 0, exam numeric default 0,
  entered_by uuid references profiles(id),
  status text default 'draft' check (status in ('draft','verified','published')),
  unique(student_id, subject_id, term, year));
create table fees (id uuid primary key default gen_random_uuid(), student_id uuid references students(id),
  term int, year int, amount_due numeric, amount_paid numeric default 0, receipt_no text);
create table audit_log (id bigserial primary key, user_id uuid, action text, detail text, at timestamptz default now());

create function my_role() returns text language sql stable security definer as
$$ select role from profiles where id = auth.uid() $$;

alter table profiles enable row level security; alter table students enable row level security;
alter table parent_students enable row level security; alter table applications enable row level security;
alter table subjects enable row level security; alter table results enable row level security;
alter table fees enable row level security; alter table audit_log enable row level security;

create policy "own profile" on profiles for select using (id = auth.uid() or my_role() in ('principal','vice_principal'));
create policy "staff read students" on students for select using (
  my_role() in ('principal','vice_principal','admission_officer','exam_officer','teacher','bursar')
  or user_id = auth.uid()
  or exists (select 1 from parent_students p where p.student_id = students.id and p.parent_id = auth.uid()));
create policy "admission writes students" on students for all using (my_role() in ('principal','vice_principal','admission_officer'));
create policy "public may apply" on applications for insert with check (true);
create policy "admission reads applications" on applications for select using (my_role() in ('principal','vice_principal','admission_officer'));
create policy "admission updates applications" on applications for update using (my_role() in ('principal','vice_principal','admission_officer'));
create policy "read subjects" on subjects for select using (auth.uid() is not null);
create policy "staff read results" on results for select using (my_role() in ('principal','vice_principal','exam_officer','teacher'));
create policy "family reads published" on results for select using (status = 'published' and (
  exists (select 1 from students s where s.id = results.student_id and s.user_id = auth.uid())
  or exists (select 1 from parent_students p where p.student_id = results.student_id and p.parent_id = auth.uid())));
create policy "teachers enter drafts" on results for insert with check (my_role() in ('teacher','exam_officer') and status = 'draft');
create policy "teachers edit drafts" on results for update using (my_role() = 'teacher' and status = 'draft');
create policy "exam officer controls" on results for all using (my_role() in ('exam_officer','principal'));
create policy "bursar fees" on fees for all using (my_role() in ('bursar','principal'));
create policy "family reads fees" on fees for select using (
  exists (select 1 from parent_students p where p.student_id = fees.student_id and p.parent_id = auth.uid()));
create policy "admin reads audit" on audit_log for select using (my_role() = 'principal');

-- New sign-ups become parents by default; promote staff manually:
-- update profiles set role='exam_officer' where id='<user uuid>';
create function handle_new_user() returns trigger language plpgsql security definer as
$$ begin insert into profiles(id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name','New user')); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();
insert into subjects(name) values ('English Language'),('Mathematics'),('Integrated Science'),('Social Studies'),('Civic Education') on conflict do nothing;

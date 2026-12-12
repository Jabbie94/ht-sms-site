# HT-SMS starter (Hilltop Community Secondary School)
0. Use a NEW Supabase project (schema.sql creates tables such as profiles and parent_students; do not run it inside an existing production project).
1. Create a free project at supabase.com. In the SQL Editor, run supabase/schema.sql.
2. Copy .env.example to .env and fill in the project URL and anon key (Project Settings > API).
3. npm install, then npm run dev.
4. Register an account in the app, then in Supabase run:
   update profiles set role='principal' where id = '<your user id from Authentication>';
5. Link a parent to a child: insert into parent_students(parent_id, student_id) values (...);
Status: working foundation (login, roles, admission approval, student records, marks entry, verify/publish, parent view). Not yet built: fee screens, staff module, BECE/WASSCE records, formatted report cards, parent linking screen.
Security: row-level security is in schema.sql. Never expose the Supabase service key in the app.

v0.2: after schema.sql also run supabase/upgrade_idcards.sql (photos, ID cards, QR scan marks entry). Then npm install again.

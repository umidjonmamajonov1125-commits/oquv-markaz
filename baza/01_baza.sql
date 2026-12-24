-- O'QUV MARKAZ ILOVASI: baza tuzilmasi (1-qadam)
-- Supabase (PostgreSQL 15+) uchun. Bo'sh loyihada bir marta ishga tushiriladi.
-- Asosiy qoida: har bir yozuvda center_id bor, markazlar bir-birini ko'rmaydi.

begin;

create schema app;                       -- ichki yordamchi funksiyalar
revoke all on schema app from public;
grant usage on schema app to authenticated;

create type public.member_role as enum ('director', 'teacher', 'student', 'parent');

-- ========== 1. MARKAZ VA ODAMLAR ==========

create table public.centers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 200),
  created_at timestamptz not null default now()
);

-- Bir odam bir necha rolda bo'lishi mumkin (masalan, ham o'qituvchi, ham ota-ona).
-- user_id kod bilan kirgunga qadar bo'sh turadi.
create table public.members (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references public.centers on delete cascade,
  user_id uuid references auth.users on delete set null,
  role public.member_role not null,
  name text not null check (length(name) between 1 and 200),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (center_id, id)
);
create index on public.members (user_id);

-- Kodning o'zi emas, faqat izi (hash) saqlanadi.
create table public.join_codes (
  code_hash text primary key,
  member_id uuid not null unique references public.members on delete cascade,
  expires_at timestamptz not null
);

create table public.parent_links (
  center_id uuid not null,
  parent_id uuid not null,
  student_id uuid not null,
  primary key (parent_id, student_id),
  foreign key (center_id, parent_id) references public.members (center_id, id) on delete cascade,
  foreign key (center_id, student_id) references public.members (center_id, id) on delete cascade
);
create index on public.parent_links (student_id);

-- ========== 2. FAN, MAVZU, GURUH ==========

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null references public.centers on delete cascade,
  name text not null check (length(name) between 1 and 200),
  unique (center_id, id), unique (center_id, name)
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null,
  subject_id uuid not null,
  name text not null check (length(name) between 1 and 200),
  unique (center_id, id), unique (subject_id, name),
  foreign key (center_id, subject_id) references public.subjects (center_id, id) on delete cascade
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null,
  subject_id uuid not null,
  teacher_id uuid not null,
  name text not null check (length(name) between 1 and 200),
  unique (center_id, id),
  foreign key (center_id, subject_id) references public.subjects (center_id, id),
  foreign key (center_id, teacher_id) references public.members (center_id, id)
);
create index on public.groups (teacher_id);

create table public.group_students (
  center_id uuid not null,
  group_id uuid not null,
  student_id uuid not null,
  primary key (group_id, student_id),
  foreign key (center_id, group_id) references public.groups (center_id, id) on delete cascade,
  foreign key (center_id, student_id) references public.members (center_id, id) on delete cascade
);
create index on public.group_students (student_id);

-- ========== 3. SAVOLLAR VA TESTLAR ==========

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null,
  topic_id uuid not null,
  body text not null check (length(body) between 1 and 4000),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  approved boolean not null default false,  -- o'qituvchi tasdiqlamagan savol testga kirmaydi
  created_at timestamptz not null default now(),
  unique (center_id, id),
  foreign key (center_id, topic_id) references public.topics (center_id, id)
);
create index on public.questions (topic_id);

-- To'g'ri javob ALOHIDA jadvalda: o'quvchi uni o'qiy olmaydi.
create table public.question_keys (
  question_id uuid primary key,
  center_id uuid not null,
  correct smallint not null check (correct between 0 and 5),   -- 0 = A, 1 = B ...
  explanation text not null default '' check (length(explanation) <= 4000),
  foreign key (center_id, question_id) references public.questions (center_id, id) on delete cascade
);

create table public.tests (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null,
  group_id uuid not null,
  title text not null check (length(title) between 1 and 200),
  opens_at timestamptz not null default now(),
  closes_at timestamptz,
  answers_after_close boolean not null default false,  -- true: javoblar test yopilgach ochiladi
  unique (center_id, id),
  check (closes_at > opens_at),
  check (not answers_after_close or closes_at is not null),
  foreign key (center_id, group_id) references public.groups (center_id, id)
);
create index on public.tests (group_id);

create table public.test_questions (
  center_id uuid not null,
  test_id uuid not null,
  question_id uuid not null,
  position smallint not null,
  primary key (test_id, question_id), unique (test_id, position),
  foreign key (center_id, test_id) references public.tests (center_id, id) on delete cascade,
  foreign key (center_id, question_id) references public.questions (center_id, id)
);
create index on public.test_questions (question_id);

-- ========== 4. NATIJALAR ==========

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null,
  test_id uuid not null,
  group_id uuid not null,
  student_id uuid not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score smallint check (score between 0 and 100),
  unique (test_id, student_id),
  foreign key (center_id, test_id) references public.tests (center_id, id),
  foreign key (center_id, group_id) references public.groups (center_id, id),
  foreign key (center_id, student_id) references public.members (center_id, id) on delete cascade
);
create index on public.attempts (student_id);
create index on public.attempts (group_id);

create table public.answers (
  attempt_id uuid not null references public.attempts on delete cascade,
  question_id uuid not null references public.questions,
  topic_id uuid not null references public.topics,
  choice smallint,
  is_correct boolean not null,
  primary key (attempt_id, question_id)
);

-- O'qituvchi qo'ygan daraja va izoh. Eskisi o'chmaydi, shuning uchun o'sish ko'rinadi.
create table public.levels (
  id uuid primary key default gen_random_uuid(),
  center_id uuid not null,
  group_id uuid not null,
  student_id uuid not null,
  level smallint not null check (level between 1 and 4),  -- 1 boshlovchi, 2 o'rta, 3 yaxshi, 4 a'lo
  note text not null default '' check (length(note) <= 1000),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (center_id, group_id) references public.groups (center_id, id),
  foreign key (center_id, student_id) references public.members (center_id, id) on delete cascade,
  foreign key (center_id, created_by) references public.members (center_id, id)
);
create index on public.levels (student_id, created_at desc);

-- ========== 5. KIM NIMANI KO'RADI: yordamchi tekshiruvlar ==========

create function app.is_me(m uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = m and user_id = auth.uid() and active) $$;

create function app.has_role(c uuid, roles public.member_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members
    where center_id = c and user_id = auth.uid() and active and role = any (roles)) $$;

create function app.member_is(m uuid, r public.member_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = m and role = r) $$;

-- Guruhni boshqaradi: shu guruh o'qituvchisi yoki markaz rahbari
create function app.runs_group(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.groups where id = g
    and (app.is_me(teacher_id) or app.has_role(center_id, '{director}'))) $$;

-- O'zi yoki farzandi
create function app.is_mine(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_me(s) or exists (select 1 from public.parent_links
    where student_id = s and app.is_me(parent_id)) $$;

create function app.sees_group(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.runs_group(g) or exists (select 1 from public.group_students
    where group_id = g and app.is_mine(student_id)) $$;

create function app.sees_member(m uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select app.is_mine(m)
    or exists (select 1 from public.members where id = m and app.has_role(center_id, '{director}'))
    or exists (select 1 from public.group_students where student_id = m and app.runs_group(group_id))
    or exists (select 1 from public.groups where teacher_id = m and app.sees_group(id)) $$;

create function app.in_group(s uuid, g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_students where student_id = s and group_id = g) $$;

create function app.runs_test(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.tests where id = t and app.runs_group(group_id)) $$;

create function app.test_started(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.attempts where test_id = t) $$;

create function app.i_started(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.attempts where test_id = t and app.is_me(student_id)) $$;

create function app.i_got_question(q uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.test_questions where question_id = q and app.i_started(test_id)) $$;

create function app.question_ready(q uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.questions x join public.question_keys k on k.question_id = x.id
    where x.id = q and x.approved and k.correct < jsonb_array_length(x.options)) $$;

create function app.sees_attempt(a uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.attempts where id = a
    and (app.is_mine(student_id) or app.runs_group(group_id))) $$;

-- ========== 6. QATOR DARAJASIDAGI HIMOYA (RLS) ==========

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename in
    ('centers','members','join_codes','parent_links','subjects','topics','groups','group_students',
     'questions','question_keys','tests','test_questions','attempts','answers','levels')
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- join_codes uchun hech qanday ruxsat yo'q: faqat funksiyalar ishlatadi.
grant select on public.centers, public.members, public.parent_links, public.subjects, public.topics,
  public.groups, public.group_students, public.questions, public.question_keys, public.tests,
  public.test_questions, public.attempts, public.answers, public.levels to authenticated;
grant insert (center_id, role, name) on public.members to authenticated;
grant update (name, active) on public.members to authenticated;
grant insert, delete on public.parent_links, public.group_students, public.test_questions to authenticated;
grant insert (center_id, name), update (name) on public.subjects to authenticated;
grant insert (center_id, subject_id, name), update (name) on public.topics to authenticated;
grant insert (center_id, subject_id, teacher_id, name), update (teacher_id, name) on public.groups to authenticated;
grant insert (id, center_id, topic_id, body, options, approved), update (topic_id, body, options, approved) on public.questions to authenticated;
grant insert, update (correct, explanation) on public.question_keys to authenticated;
grant insert (center_id, group_id, title, opens_at, closes_at, answers_after_close),
  update (title, opens_at, closes_at, answers_after_close) on public.tests to authenticated;
grant insert (center_id, group_id, student_id, level, note, created_by) on public.levels to authenticated;

create policy r on public.centers for select to authenticated
  using (app.has_role(id, '{director,teacher,student,parent}'));

create policy r on public.members for select to authenticated using (app.sees_member(id));
create policy i on public.members for insert to authenticated with check (app.has_role(center_id, '{director}'));
create policy u on public.members for update to authenticated
  using (app.has_role(center_id, '{director}')) with check (app.has_role(center_id, '{director}'));

create policy r on public.parent_links for select to authenticated
  using (app.is_me(parent_id) or app.has_role(center_id, '{director}'));
create policy i on public.parent_links for insert to authenticated with check (
  app.has_role(center_id, '{director}') and app.member_is(parent_id, 'parent') and app.member_is(student_id, 'student'));
create policy d on public.parent_links for delete to authenticated using (app.has_role(center_id, '{director}'));

create policy r on public.subjects for select to authenticated using (app.has_role(center_id, '{director,teacher,student,parent}'));
create policy i on public.subjects for insert to authenticated with check (app.has_role(center_id, '{director}'));
create policy u on public.subjects for update to authenticated using (app.has_role(center_id, '{director}'));

create policy r on public.topics for select to authenticated using (app.has_role(center_id, '{director,teacher,student,parent}'));
create policy i on public.topics for insert to authenticated with check (app.has_role(center_id, '{director,teacher}'));
create policy u on public.topics for update to authenticated using (app.has_role(center_id, '{director,teacher}'));

create policy r on public.groups for select to authenticated using (app.sees_group(id));
create policy i on public.groups for insert to authenticated with check (
  app.has_role(center_id, '{director}') and app.member_is(teacher_id, 'teacher'));
create policy u on public.groups for update to authenticated
  using (app.has_role(center_id, '{director}'))
  with check (app.has_role(center_id, '{director}') and app.member_is(teacher_id, 'teacher'));

create policy r on public.group_students for select to authenticated using (app.is_mine(student_id) or app.runs_group(group_id));
create policy i on public.group_students for insert to authenticated with check (
  app.has_role(center_id, '{director}') and app.member_is(student_id, 'student'));
create policy d on public.group_students for delete to authenticated using (app.has_role(center_id, '{director}'));

create policy r on public.questions for select to authenticated
  using (app.has_role(center_id, '{director,teacher}') or app.i_got_question(id));
create policy i on public.questions for insert to authenticated with check (app.has_role(center_id, '{director,teacher}'));
create policy u on public.questions for update to authenticated using (app.has_role(center_id, '{director,teacher}'));

create policy r on public.question_keys for select to authenticated using (app.has_role(center_id, '{director,teacher}'));
create policy i on public.question_keys for insert to authenticated with check (app.has_role(center_id, '{director,teacher}'));
create policy u on public.question_keys for update to authenticated using (app.has_role(center_id, '{director,teacher}'));

create policy r on public.tests for select to authenticated using (app.sees_group(group_id));
create policy i on public.tests for insert to authenticated with check (app.runs_group(group_id));
create policy u on public.tests for update to authenticated using (app.runs_group(group_id));

-- Test boshlangach savollar ro'yxati o'zgarmaydi: hammaga bir xil test.
create policy r on public.test_questions for select to authenticated using (app.runs_test(test_id) or app.i_started(test_id));
create policy i on public.test_questions for insert to authenticated with check (
  app.runs_test(test_id) and not app.test_started(test_id) and app.question_ready(question_id));
create policy d on public.test_questions for delete to authenticated using (app.runs_test(test_id) and not app.test_started(test_id));

-- Natijani hech kim qo'lda yoza yoki o'zgartira olmaydi, faqat submit_test yozadi.
create policy r on public.attempts for select to authenticated using (app.is_mine(student_id) or app.runs_group(group_id));
create policy r on public.answers for select to authenticated using (app.sees_attempt(attempt_id));

create policy r on public.levels for select to authenticated using (app.is_mine(student_id) or app.runs_group(group_id));
create policy i on public.levels for insert to authenticated with check (
  app.runs_group(group_id) and app.in_group(student_id, group_id) and app.is_me(created_by));

-- ========== 7. AMALLAR ==========

create function app.issue_code(m uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := upper(left(replace(gen_random_uuid()::text, '-', ''), 10));
begin
  insert into public.join_codes values (encode(sha256(convert_to(c, 'UTF8')), 'hex'), m, now() + interval '14 days')
  on conflict (member_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at;
  return c;
end $$;

-- Yangi markazni faqat ilova egasi ochadi (SQL oynasida). Rahbar uchun kod qaytaradi.
create function app.create_center(center_name text, director_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare c uuid; m uuid;
begin
  insert into public.centers (name) values (center_name) returning id into c;
  insert into public.members (center_id, role, name) values (c, 'director', director_name) returning id into m;
  return app.issue_code(m);
end $$;

-- Rahbar o'quvchi, ota-ona yoki o'qituvchiga kod beradi: bir martalik, 14 kun amal qiladi.
create function public.create_join_code(p_member uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.members where id = p_member and active and user_id is null
                 and app.has_role(center_id, '{director}')) then
    raise exception 'Kod berib bo''lmaydi';
  end if;
  return app.issue_code(p_member);
end $$;

create function public.join_with_code(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  if auth.uid() is null then raise exception 'Avval tizimga kiring'; end if;
  delete from public.join_codes
    where code_hash = encode(sha256(convert_to(upper(trim(p_code)), 'UTF8')), 'hex') and expires_at > now()
    returning member_id into m;
  update public.members set user_id = auth.uid() where id = m and user_id is null and active;
  if not found then raise exception 'Kod noto''g''ri yoki muddati o''tgan'; end if;
  return m;
end $$;

create function public.start_test(p_test uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t public.tests; s uuid; a uuid;
begin
  select * into t from public.tests where id = p_test;
  select student_id into s from public.group_students where group_id = t.group_id and app.is_me(student_id);
  if s is null then raise exception 'Bu test sizga berilmagan'; end if;
  select id into a from public.attempts where test_id = p_test and student_id = s;
  if a is not null then return a; end if;   -- sahifa yangilansa, o'sha urinish davom etadi
  if now() < t.opens_at or now() > t.closes_at then raise exception 'Test hozir ochiq emas'; end if;
  if not exists (select 1 from public.test_questions where test_id = p_test) then raise exception 'Testda savol yo''q'; end if;
  insert into public.attempts (center_id, test_id, group_id, student_id) values (t.center_id, p_test, t.group_id, s)
    on conflict (test_id, student_id) do update set test_id = excluded.test_id returning id into a;
  return a;
end $$;

-- p_answers: {"savol_id": 1, ...}. Tekshirish serverda, brauzerda emas.
create function public.submit_test(p_attempt uuid, p_answers jsonb) returns smallint
language plpgsql security definer set search_path = '' as $$
declare a public.attempts; r smallint;
begin
  select * into a from public.attempts where id = p_attempt and app.is_me(student_id) for update;
  if a.id is null then raise exception 'Urinish topilmadi'; end if;
  if a.finished_at is not null then raise exception 'Test allaqachon topshirilgan'; end if;
  if exists (select 1 from public.tests where id = a.test_id and now() > closes_at + interval '5 minutes') then
    raise exception 'Test vaqti tugagan';
  end if;
  insert into public.answers (attempt_id, question_id, topic_id, choice, is_correct)
    select a.id, q.id, q.topic_id, x.c, coalesce(x.c = k.correct, false)
    from public.test_questions tq
    join public.questions q on q.id = tq.question_id
    join public.question_keys k on k.question_id = q.id
    cross join lateral (select case when p_answers ->> q.id::text ~ '^[0-5]$' then (p_answers ->> q.id::text)::smallint end as c) x
    where tq.test_id = a.test_id;
  select round(100.0 * count(*) filter (where is_correct) / count(*)) into r from public.answers where attempt_id = a.id;
  update public.attempts set finished_at = now(), score = r where id = a.id;
  return r;
end $$;

-- Xatolarni ko'rib chiqish: faqat test topshirilgandan keyin
create function public.review_attempt(p_attempt uuid)
returns table (question text, options jsonb, choice smallint, correct smallint, explanation text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.sees_attempt(p_attempt) then raise exception 'Ruxsat yo''q'; end if;
  if not exists (select 1 from public.attempts a join public.tests t on t.id = a.test_id where a.id = p_attempt
      and a.finished_at is not null and (not t.answers_after_close or now() > t.closes_at or app.runs_group(a.group_id))) then
    raise exception 'Javoblar hali ochilmagan';
  end if;
  return query select q.body, q.options, n.choice, k.correct, k.explanation
    from public.answers n join public.attempts a on a.id = n.attempt_id
    join public.questions q on q.id = n.question_id join public.question_keys k on k.question_id = q.id
    join public.test_questions tq on tq.test_id = a.test_id and tq.question_id = q.id
    where n.attempt_id = p_attempt order by tq.position;
end $$;

-- Har mavzu bo'yicha natija: zaif mavzular shu yerdan chiqadi
create view public.topic_results with (security_invoker = true) as
  select a.student_id, a.group_id, n.topic_id, count(*) as total,
         count(*) filter (where n.is_correct) as correct,
         round(100.0 * count(*) filter (where n.is_correct) / count(*)) as percent
  from public.answers n join public.attempts a on a.id = n.attempt_id
  group by a.student_id, a.group_id, n.topic_id;
revoke all on public.topic_results from public, anon, authenticated;
grant select on public.topic_results to authenticated;

-- ========== 8. FUNKSIYA RUXSATLARI ==========

revoke execute on all functions in schema app from public;
grant execute on all functions in schema app to authenticated;
revoke execute on function app.issue_code(uuid), app.create_center(text, text) from authenticated;
revoke execute on function public.create_join_code(uuid), public.join_with_code(text), public.start_test(uuid),
  public.submit_test(uuid, jsonb), public.review_attempt(uuid) from public, anon;
grant execute on function public.create_join_code(uuid), public.join_with_code(text), public.start_test(uuid),
  public.submit_test(uuid, jsonb), public.review_attempt(uuid) to authenticated;

commit;

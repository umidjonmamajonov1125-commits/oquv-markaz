-- O'QUV MARKAZ ILOVASI: qulayliklar (3-qadam). 02_kirish.sql dan keyin.
-- Rahbar hozirgina qo'shgan qatorini darhol o'qiy olishi uchun
alter policy r on public.members using (app.has_role(center_id, '{director}') or app.sees_member(id));
alter policy r on public.groups using (app.has_role(center_id, '{director}') or app.sees_group(id));

-- Odam qo'shish: hammasi bir yo'la bajariladi yoki hech biri. Himoya qoidalari (RLS) to'liq amal qiladi.
create function public.add_person(p_center uuid, p_role public.member_role, p_name text, p_groups uuid[] default '{}', p_children uuid[] default '{}')
returns table (id uuid, code text)
language plpgsql security invoker set search_path = '' as $$
declare m uuid;
begin
  insert into public.members (center_id, role, name) values (p_center, p_role, trim(p_name)) returning members.id into m;
  if p_role = 'student' then
    insert into public.group_students (center_id, group_id, student_id) select p_center, x, m from unnest(p_groups) x;
  elsif p_role = 'parent' then
    insert into public.parent_links (center_id, parent_id, student_id) select p_center, m, x from unnest(p_children) x;
  end if;
  return query select m, public.create_join_code(m);
end $$;

-- p_questions: [{"topic":"Kasrlar","body":"...","options":["a","b"],"correct":0,"explanation":""}, ...]
create function public.create_test(p_group uuid, p_title text, p_closes timestamptz, p_after_close boolean, p_questions jsonb)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare c uuid; s uuid; t uuid; tp uuid; q uuid; x jsonb; n smallint := 0;
begin
  select center_id, subject_id into c, s from public.groups where groups.id = p_group;
  if c is null then raise exception 'Guruh topilmadi'; end if;
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) not between 1 and 100 then
    raise exception 'Savollar soni 1 tadan 100 tagacha bo''lsin';
  end if;
  insert into public.tests (center_id, group_id, title, closes_at, answers_after_close)
    values (c, p_group, trim(p_title), p_closes, coalesce(p_after_close, false)) returning tests.id into t;
  for x in select * from jsonb_array_elements(p_questions) loop
    n := n + 1;
    insert into public.topics (center_id, subject_id, name) values (c, s, trim(x ->> 'topic')) on conflict (subject_id, name) do nothing;
    select topics.id into tp from public.topics where subject_id = s and name = trim(x ->> 'topic');
    insert into public.questions (center_id, topic_id, body, options, approved)
      values (c, tp, x ->> 'body', x -> 'options', true) returning questions.id into q;
    insert into public.question_keys (question_id, center_id, correct, explanation)
      values (q, c, (x ->> 'correct')::smallint, coalesce(x ->> 'explanation', ''));
    insert into public.test_questions (center_id, test_id, question_id, position) values (c, t, q, n);
  end loop;
  return t;
end $$;

revoke execute on function public.add_person(uuid, public.member_role, text, uuid[], uuid[]),
  public.create_test(uuid, text, timestamptz, boolean, jsonb) from public, anon;
grant execute on function public.add_person(uuid, public.member_role, text, uuid[], uuid[]),
  public.create_test(uuid, text, timestamptz, boolean, jsonb) to authenticated;

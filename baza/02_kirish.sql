-- O'QUV MARKAZ ILOVASI: kirish (2-qadam). 01_baza.sql dan keyin ishga tushiriladi.
begin;

-- Kodni bo'sh joy, chiziqcha yoki kichik harf bilan yozsa ham tushunadi: "7f3a9-1c2d4"
create function app.code_hash(c text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(regexp_replace(upper(coalesce(c, '')), '[^0-9A-Z]', '', 'g'), 'UTF8')), 'hex') $$;

-- "Siz shu odammisiz?" ekrani uchun. Faqat amaldagi kodni bilgan odamga javob beradi.
create function public.check_code(p_code text)
returns table (name text, role public.member_role, center text)
language sql stable security definer set search_path = '' as $$
  select m.name, m.role, c.name
  from public.join_codes j join public.members m on m.id = j.member_id join public.centers c on c.id = m.center_id
  where j.code_hash = app.code_hash(p_code) and j.expires_at > now() and m.active and m.user_id is null $$;

create or replace function public.join_with_code(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare m uuid;
begin
  if auth.uid() is null then raise exception 'Avval tizimga kiring'; end if;
  delete from public.join_codes where code_hash = app.code_hash(p_code) and expires_at > now()
    returning member_id into m;
  update public.members set user_id = auth.uid() where id = m and user_id is null and active;
  if not found then raise exception 'Kod noto''g''ri yoki muddati o''tgan'; end if;
  return m;
end $$;

-- Parolni unutgan odamga ham yangi kod beriladi: eski akkaunt uziladi, natijalari saqlanib qoladi.
create or replace function public.create_join_code(p_member uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  update public.members set user_id = null
    where id = p_member and active and user_id is distinct from auth.uid() and app.has_role(center_id, '{director}');
  if not found then raise exception 'Kod berib bo''lmaydi'; end if;
  return app.issue_code(p_member);
end $$;

revoke execute on function app.code_hash(text) from public;
revoke execute on function public.check_code(text) from public;
grant execute on function public.check_code(text) to anon, authenticated;

commit;

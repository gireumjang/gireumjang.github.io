-- 「기름장」 인스타에 올린 가게 (2026-12-22). Supabase › SQL Editor 에 붙여 넣고 Run. 다시 실행해도 안전.
-- 누구나 읽기(첫 화면 '인스타에 올린 가게' 줄), 로그인한 본인만 넣고 지움.
create table if not exists public.insta (
  place_id  text primary key check (char_length(place_id) between 1 and 40),
  posted_on date not null default (now() at time zone 'Asia/Seoul')::date,
  owner     uuid not null default auth.uid() references auth.users (id) on delete cascade
);
alter table public.insta enable row level security;
drop policy if exists "insta: 누구나 보기" on public.insta;
create policy "insta: 누구나 보기" on public.insta for select to anon, authenticated using (true);
drop policy if exists "insta: 본인만 넣기" on public.insta;
create policy "insta: 본인만 넣기" on public.insta for insert to authenticated with check (owner = auth.uid());
drop policy if exists "insta: 본인만 지우기" on public.insta;
create policy "insta: 본인만 지우기" on public.insta for delete to authenticated using (owner = auth.uid());
grant usage on schema public to anon, authenticated;
revoke all on public.insta from anon, authenticated;
grant select on public.insta to anon, authenticated;
grant insert, delete on public.insta to authenticated;

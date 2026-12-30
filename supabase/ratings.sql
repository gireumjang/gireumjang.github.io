-- 「기름장」 네이버 별점 (2026-12-30). Supabase › SQL Editor 에 통째로 붙여 넣고 Run. 다시 실행해도 안전.
-- 공개 자료(places.js)에서 별점을 빼고 여기에 둠. 로그인한 나만 읽음(새 가입은 막혀 있어 계정은 나 하나).
-- 넣고 고치는 건 동기화(scripts/push_ratings.py, 비밀 키)만. 다른 표는 건드리지 않는다.
create table if not exists public.ratings (
  place_id text primary key check (char_length(place_id) between 1 and 40),
  rating   numeric(3, 2) not null check (rating between 0 and 5)
);
alter table public.ratings enable row level security;
drop policy if exists "ratings: 로그인한 나만 보기" on public.ratings;
create policy "ratings: 로그인한 나만 보기" on public.ratings for select to authenticated using (true);
grant usage on schema public to authenticated, service_role;
revoke all on public.ratings from anon, authenticated;
grant select on public.ratings to authenticated;
grant select, insert, update, delete on public.ratings to service_role;

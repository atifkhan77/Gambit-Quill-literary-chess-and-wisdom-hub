do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb default '{}'
);
create or replace function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

grant usage on schema auth, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;

create schema if not exists tests;
grant usage on schema tests to authenticated;

create or replace function tests.expect_error(p_sql text, p_pattern text) returns void
language plpgsql as $$
begin
  execute p_sql;
  raise exception 'EXPECTED ERROR (%) BUT SUCCEEDED: %', p_pattern, p_sql;
exception when others then
  if sqlerrm not ilike '%' || p_pattern || '%' then raise; end if;
end $$;
grant execute on function tests.expect_error(text, text) to authenticated;

create or replace function tests.as_user(p_uid uuid) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', p_uid::text, false) $$;
grant execute on function tests.as_user(uuid) to authenticated;

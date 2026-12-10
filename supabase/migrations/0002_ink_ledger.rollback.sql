-- Rollback for Migration 0002 (restores permissive pre-ledger schema policies)

alter table public.player_profiles
  add column if not exists settled_match_ids text[] not null default '{}';

drop function if exists public.report_match(uuid, uuid, text, integer, text, text);
drop table if exists public.match_reports;

drop function if exists public.spend_ink(text, text);
drop function if exists public.award_ink(text, text);
drop function if exists private.credit_ink(uuid, text, text);
drop schema if exists private;

drop trigger if exists trg_enforce_active_theme on public.player_profiles;
drop function if exists public.enforce_active_theme();

grant insert, update, delete on public.player_profiles to authenticated;
create policy "Users can insert own profile"
  on public.player_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop table if exists public.ink_ledger;
drop table if exists public.shop_items;
drop table if exists public.reward_rules;

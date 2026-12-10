-- Gambit & Quill — Convenience Snapshot Schema (migrations in supabase/migrations/ are the source of truth)

-- 1. Player Profiles Table
create table public.player_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(username) between 3 and 24),
  avatar_id text not null default 'quill',
  bio text not null default '',
  ink integer not null default 50 check (ink >= 0),
  chess_rating integer not null default 1200,
  puzzle_rating integer not null default 1000,
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  read_chapters text[] not null default '{}',
  mastered_chapters text[] not null default '{}',
  unlocked_quotes text[] not null default '{}',
  unlocked_themes text[] not null default '{"classic-wood"}',
  active_theme text not null default 'classic-wood',
  unlocked_personas text[] not null default '{"aurelius","holmes"}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.player_profiles enable row level security;

create policy "Users can view own profile"
  on public.player_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

revoke insert, update, delete on public.player_profiles from anon, authenticated;
grant update (
  username,
  avatar_id,
  bio,
  active_theme,
  read_chapters,
  mastered_chapters,
  unlocked_quotes,
  puzzle_rating,
  updated_at
) on public.player_profiles to authenticated;

create or replace function public.enforce_active_theme()
returns trigger
language plpgsql
as $$
begin
  if not (new.active_theme = any (new.unlocked_themes)) then
    raise exception 'Theme % is not unlocked', new.active_theme;
  end if;
  return new;
end $$;

create trigger trg_enforce_active_theme
  before update on public.player_profiles
  for each row execute function public.enforce_active_theme();

-- 2. Reward Rules, Shop Items & Append-Only Ink Ledger
create table public.reward_rules (
  event_type text primary key,
  amount integer not null,
  client_claimable boolean not null default true,
  ref_kind text not null default 'any' check (ref_kind in ('any', 'date'))
);

insert into public.reward_rules (event_type, amount, client_claimable, ref_kind) values
  ('signup_bonus',              50, false, 'any'),
  ('migration_opening_balance',  0, false, 'any'),
  ('chapter_read',              10, true,  'any'),
  ('quiz_mastered',             25, true,  'any'),
  ('quiz_streak',               10, true,  'any'),
  ('quiz_wager_won',            10, true,  'any'),
  ('quiz_wager_lost',           -5, true,  'any'),
  ('puzzle_solved',              5, true,  'any'),
  ('daily_folio',               20, true,  'date'),
  ('ai_win:aurelius',           15, true,  'any'),
  ('ai_win:holmes',             30, true,  'any'),
  ('ai_win:greene',             45, true,  'any'),
  ('ai_win:moriarty',           65, true,  'any'),
  ('mp_win',                    15, false, 'any'),
  ('mp_draw',                   10, false, 'any'),
  ('mp_loss',                    5, false, 'any');

create table public.shop_items (
  id text primary key,
  cost integer not null check (cost > 0),
  kind text not null check (kind in ('theme', 'persona', 'consumable')),
  unlock_value text
);

insert into public.shop_items (id, cost, kind, unlock_value) values
  ('theme:royal-parchment',       50,  'theme',      'royal-parchment'),
  ('theme:midnight-obsidian',     100, 'theme',      'midnight-obsidian'),
  ('theme:emerald-conservatory',  150, 'theme',      'emerald-conservatory'),
  ('persona:greene',              75,  'persona',    'greene'),
  ('persona:moriarty',            150, 'persona',    'moriarty'),
  ('consumable:hint',             15,  'consumable', null),
  ('consumable:undo',             10,  'consumable', null);

alter table public.reward_rules enable row level security;
alter table public.shop_items  enable row level security;
create policy "read rules" on public.reward_rules for select to authenticated using (true);
create policy "read shop"  on public.shop_items  for select to authenticated using (true);

create table public.ink_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null check (amount <> 0),
  event_type text not null,
  ref_id text not null,
  created_at timestamptz not null default now(),
  unique (user_id, event_type, ref_id)
);

create index idx_ink_ledger_user_time on public.ink_ledger (user_id, created_at desc);
alter table public.ink_ledger enable row level security;
create policy "Users read own ledger" on public.ink_ledger
  for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.ink_ledger from anon, authenticated;

-- 3. Private User Books Table (Strictly isolated per user_id)
create table public.user_books (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  author text not null,
  description text not null default '',
  cover_accent text not null default '#7c2d12',
  chapters jsonb not null,
  imported_at timestamptz not null default now()
);

create index idx_user_books_user_id on public.user_books(user_id);
alter table public.user_books enable row level security;

create policy "Users can select only their own books"
  on public.user_books for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert only their own books"
  on public.user_books for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update only their own books"
  on public.user_books for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete only their own books"
  on public.user_books for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 4. Private User Quotes Table
create table public.user_quotes (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null references public.user_books(id) on delete cascade,
  chapter_id text not null,
  text text not null,
  author text not null,
  book_title text not null,
  category text not null default 'Custom'
);

create index idx_user_quotes_user_id on public.user_quotes(user_id);
alter table public.user_quotes enable row level security;

create policy "Users manage only their own quotes"
  on public.user_quotes for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 5. Match Reports Table (Multiplayer Mutual Verification)
create table public.match_reports (
  match_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  opponent_id uuid not null references auth.users(id) on delete cascade,
  result text not null check (result in ('win', 'loss', 'draw')),
  ply_count integer not null check (ply_count >= 0),
  reason text not null,
  pgn text not null,
  created_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

alter table public.match_reports enable row level security;
create policy "Read own reports" on public.match_reports
  for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.match_reports from anon, authenticated;

-- 6. Server Credit & RPC Functions
create schema if not exists private;

create or replace function private.credit_ink(p_uid uuid, p_event text, p_ref text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amount integer;
  v_claimable boolean;
  v_today integer;
  c_daily_cap constant integer := 400;
begin
  select amount, client_claimable into v_amount, v_claimable
    from public.reward_rules where event_type = p_event;
  if v_amount is null then
    raise exception 'Unknown reward event %', p_event;
  end if;

  if v_amount = 0 then
    return false;
  end if;

  if v_amount > 0 and v_claimable then
    select coalesce(sum(l.amount), 0) into v_today
      from public.ink_ledger l
      join public.reward_rules r on r.event_type = l.event_type and r.client_claimable
     where l.user_id = p_uid
       and l.amount > 0
       and l.created_at > now() - interval '24 hours';
    if v_today + v_amount > c_daily_cap then
      return false;
    end if;
  end if;

  insert into public.ink_ledger (user_id, amount, event_type, ref_id)
  values (p_uid, v_amount, p_event, p_ref)
  on conflict (user_id, event_type, ref_id) do nothing;
  if not found then
    return false;
  end if;

  update public.player_profiles
     set ink = greatest(0, ink + v_amount),
         updated_at = now()
   where user_id = p_uid;
  return true;
end $$;
revoke all on function private.credit_ink(uuid, text, text) from public, anon, authenticated;

create or replace function public.award_ink(p_event text, p_ref text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_claimable boolean;
  v_ref_kind text;
  v_ref_date date;
  v_book_id text;
  v_chapter_id text;
  v_chapter_wc integer;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_ref is null or length(p_ref) = 0 or length(p_ref) > 200 then
    raise exception 'Invalid ref';
  end if;

  select client_claimable, ref_kind into v_claimable, v_ref_kind from public.reward_rules where event_type = p_event;
  if v_claimable is distinct from true then
    raise exception 'Event % cannot be claimed by the client', p_event;
  end if;

  if v_ref_kind = 'date' then
    begin
      v_ref_date := p_ref::date;
    exception when others then
      raise exception 'Invalid date ref %', p_ref;
    end;
    if v_ref_date not between (now() at time zone 'utc')::date - 1
                          and (now() at time zone 'utc')::date + 1 then
      raise exception 'Date ref % out of range', p_ref;
    end if;
  end if;

  if p_event in ('chapter_read', 'quiz_mastered') and position(':' in p_ref) > 0 then
    v_book_id := split_part(p_ref, ':', 1);
    v_chapter_id := split_part(p_ref, ':', 2);
    select coalesce((ch->>'wordCount')::integer, 200)
      into v_chapter_wc
      from public.user_books ub,
           lateral jsonb_array_elements(ub.chapters) as ch
     where ub.id = v_book_id
       and ub.user_id = v_uid
       and ch->>'id' = v_chapter_id
     limit 1;
    if v_chapter_wc is not null and v_chapter_wc < 150 then
      return (select ink from public.player_profiles where user_id = v_uid);
    end if;
  end if;

  perform private.credit_ink(v_uid, p_event, p_ref);
  return (select ink from public.player_profiles where user_id = v_uid);
end $$;
revoke all on function public.award_ink(text, text) from public, anon;
grant execute on function public.award_ink(text, text) to authenticated;

create or replace function public.spend_ink(p_item text, p_ref text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_item public.shop_items%rowtype;
  v_profile public.player_profiles%rowtype;
  v_balance integer;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;

  select * into v_item from public.shop_items where id = p_item;
  if not found then raise exception 'Unknown item %', p_item; end if;

  select * into v_profile from public.player_profiles where user_id = v_uid for update;

  if (v_item.kind = 'theme'   and v_item.unlock_value = any (v_profile.unlocked_themes))
  or (v_item.kind = 'persona' and v_item.unlock_value = any (v_profile.unlocked_personas)) then
    return v_profile.ink;
  end if;

  if v_profile.ink < v_item.cost then
    raise exception 'Insufficient Ink';
  end if;

  update public.player_profiles set
    ink = ink - v_item.cost,
    unlocked_themes   = case when v_item.kind = 'theme'
                             then array_append(unlocked_themes, v_item.unlock_value)
                             else unlocked_themes end,
    unlocked_personas = case when v_item.kind = 'persona'
                             then array_append(unlocked_personas, v_item.unlock_value)
                             else unlocked_personas end,
    updated_at = now()
  where user_id = v_uid
  returning ink into v_balance;

  insert into public.ink_ledger (user_id, amount, event_type, ref_id)
  values (v_uid, -v_item.cost, 'spend:' || p_item, p_ref);

  return v_balance;
end $$;
revoke all on function public.spend_ink(text, text) from public, anon;
grant execute on function public.spend_ink(text, text) to authenticated;

create or replace function public.report_match(
  p_match_id uuid,
  p_opponent_id uuid,
  p_result text,
  p_ply_count integer,
  p_reason text,
  p_pgn text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_other public.match_reports%rowtype;
  v_pair_today integer;
  c_min_plies constant integer := 20;
  c_pair_daily_cap constant integer := 3;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_opponent_id = v_uid then raise exception 'Cannot report a game against yourself'; end if;

  if exists (
    select 1 from public.ink_ledger
    where user_id = v_uid
      and ref_id = p_match_id::text
      and event_type like 'mp_%'
  ) then
    return 'settled';
  end if;

  insert into public.match_reports (match_id, user_id, opponent_id, result, ply_count, reason, pgn)
  values (p_match_id, v_uid, p_opponent_id, p_result, p_ply_count, left(p_reason, 64), left(p_pgn, 20000))
  on conflict (match_id, user_id) do nothing;

  select * into v_other
    from public.match_reports
   where match_id = p_match_id
     and user_id = p_opponent_id
     and opponent_id = v_uid;

  if not found then return 'pending'; end if;

  if not ((p_result = 'draw' and v_other.result = 'draw')
       or (p_result = 'win'  and v_other.result = 'loss')
       or (p_result = 'loss' and v_other.result = 'win'))
     or p_ply_count <> v_other.ply_count then
    return 'disputed';
  end if;

  if p_ply_count < c_min_plies then return 'too_short'; end if;

  select count(*) into v_pair_today
    from public.match_reports r
   where r.user_id = v_uid
     and r.opponent_id = p_opponent_id
     and r.created_at > now() - interval '24 hours'
     and exists (
       select 1 from public.ink_ledger l
       where l.user_id = v_uid
         and l.ref_id = r.match_id::text
         and l.event_type like 'mp_%'
     );

  if v_pair_today >= c_pair_daily_cap then return 'pair_cap'; end if;

  perform private.credit_ink(v_uid,         'mp_' || p_result,       p_match_id::text);
  perform private.credit_ink(p_opponent_id, 'mp_' || v_other.result, p_match_id::text);

  update public.player_profiles set
    wins   = wins   + (p_result = 'win')::int,
    losses = losses + (p_result = 'loss')::int,
    draws  = draws  + (p_result = 'draw')::int
  where user_id = v_uid;

  update public.player_profiles set
    wins   = wins   + (v_other.result = 'win')::int,
    losses = losses + (v_other.result = 'loss')::int,
    draws  = draws  + (v_other.result = 'draw')::int
  where user_id = p_opponent_id;

  return 'settled';
end $$;
revoke all on function public.report_match(uuid, uuid, text, integer, text, text) from public, anon;
grant execute on function public.report_match(uuid, uuid, text, integer, text, text) to authenticated;

-- 7. Auto-create Player Profile & Signup Ink Ledger Entry on Sign Up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'username'), ''),
    split_part(coalesce(new.email, ''), '@', 1)
  );
  v_name := trim(left(regexp_replace(v_name, '\s+', ' ', 'g'), 24));
  if char_length(v_name) < 3 then
    v_name := 'reader_' || left(replace(new.id::text, '-', ''), 6);
  end if;

  insert into public.player_profiles (user_id, username, avatar_id)
  values (
    new.id,
    v_name,
    coalesce(nullif(trim(new.raw_user_meta_data->>'avatar_id'), ''), 'quill')
  );

  insert into public.ink_ledger (user_id, amount, event_type, ref_id)
  values (new.id, 50, 'signup_bonus', new.id::text)
  on conflict (user_id, event_type, ref_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

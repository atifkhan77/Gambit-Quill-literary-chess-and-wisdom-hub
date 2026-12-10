-- Gambit & Quill — Phase 7 Supabase Schema & Strict Row-Level Security (RLS)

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
  settled_match_ids text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.player_profiles enable row level security;

create policy "Users can view own profile"
  on public.player_profiles for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own profile"
  on public.player_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own profile"
  on public.player_profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 2. Private User Books Table (Strictly isolated per user_id)
create table public.user_books (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  author text not null,
  description text not null default '',
  cover_accent text not null default '#7c2d12',
  chapters jsonb not null, -- Stores parsed chapters & generated quizzes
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

-- 3. Private User Quotes Table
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

-- 4. Auto-create Player Profile on Sign Up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.player_profiles (user_id, username, avatar_id)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), split_part(new.email, '@', 1)),
    coalesce(nullif(trim(new.raw_user_meta_data->>'avatar_id'), ''), 'quill')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

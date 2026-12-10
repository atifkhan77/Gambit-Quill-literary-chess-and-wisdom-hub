-- Gambit & Quill — Migration 0003: Daily Cap Scoping & Resilient Signup Username Trigger
-- Apply cleanly after 0002_ink_ledger.sql without mutating 0002 in-place.

-- 1 + 2: Daily Ink cap only counts and enforces client_claimable rewards.
-- Sign-up bonus, migration opening balance, and mutual multiplayer payouts
-- (bounded separately by report_match per-opponent daily limits) are excluded from the 400/day cap.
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
    from public.reward_rules
   where event_type = p_event;

  if v_amount is null then
    raise exception 'Unknown reward event %', p_event;
  end if;

  if v_amount = 0 then
    return false;
  end if;

  if v_amount > 0 and v_claimable then
    select coalesce(sum(l.amount), 0) into v_today
      from public.ink_ledger l
      join public.reward_rules r
        on r.event_type = l.event_type
       and r.client_claimable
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

-- 3: Always normalize / fallback email local-part usernames to satisfy check (char_length between 3 and 24)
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
end $$;

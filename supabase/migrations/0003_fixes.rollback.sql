-- Rollback for Migration 0003 (restores 0002 credit_ink and prior handle_new_user trigger)

create or replace function private.credit_ink(p_uid uuid, p_event text, p_ref text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_amount integer;
  v_today integer;
  c_daily_cap constant integer := 400;
begin
  select amount into v_amount from public.reward_rules where event_type = p_event;
  if v_amount is null then
    raise exception 'Unknown reward event %', p_event;
  end if;

  if v_amount > 0 then
    select coalesce(sum(amount), 0) into v_today
      from public.ink_ledger
     where user_id = p_uid
       and amount > 0
       and created_at > now() - interval '24 hours';
    if v_today + v_amount > c_daily_cap then
      return false;
    end if;
  end if;

  if v_amount = 0 then
    return false;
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

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.player_profiles (user_id, username, avatar_id)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), split_part(new.email, '@', 1)),
    coalesce(nullif(trim(new.raw_user_meta_data->>'avatar_id'), ''), 'quill')
  );

  insert into public.ink_ledger (user_id, amount, event_type, ref_id)
  values (new.id, 50, 'signup_bonus', new.id::text)
  on conflict (user_id, event_type, ref_id) do nothing;

  return new;
end;
$$;

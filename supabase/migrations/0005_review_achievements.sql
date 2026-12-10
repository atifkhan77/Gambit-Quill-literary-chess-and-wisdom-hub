-- Gambit & Quill — Migration 0005: Review Session & Achievements Rewards

insert into public.reward_rules (event_type, amount, client_claimable, ref_kind) values
  ('review_session', 10, true, 'date'),
  ('achievement:stoic_victory', 20, true, 'any'),
  ('achievement:detectives_eye', 20, true, 'any'),
  ('achievement:first_folio', 10, true, 'any'),
  ('achievement:week_of_wisdom', 30, true, 'any'),
  ('achievement:immortal_student', 25, true, 'any'),
  ('achievement:collector', 15, true, 'any'),
  ('achievement:scholar_of_the_board', 20, true, 'any'),
  ('achievement:persistence', 25, true, 'any'),
  ('achievement:gracious_rival', 15, true, 'any'),
  ('achievement:unhinted', 20, true, 'any'),
  ('achievement:polyglot_library', 15, true, 'any'),
  ('achievement:night_reader', 10, true, 'any')
on conflict (event_type) do update
  set amount = excluded.amount,
      client_claimable = excluded.client_claimable,
      ref_kind = excluded.ref_kind;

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

  select client_claimable, ref_kind
    into v_claimable, v_ref_kind
    from public.reward_rules
   where event_type = p_event;

  if v_claimable is distinct from true then
    raise exception 'Event % cannot be claimed by the client', p_event;
  end if;

  -- Enforce one-time achievement ref matching the achievement id
  if p_event like 'achievement:%' and p_ref <> split_part(p_event, ':', 2) then
    raise exception 'Achievement ref must match achievement id';
  end if;

  -- date-scoped rewards: ref must be an ISO date within +-1 day of server UTC date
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

  -- Optional custom book 150-word guard if chapter is stored in user_books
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

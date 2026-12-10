-- Rollback for Migration 0004 (restores 0002 award_ink and removes daily_folio / ref_kind)

create or replace function public.award_ink(p_event text, p_ref text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_claimable boolean;
  v_book_id text;
  v_chapter_id text;
  v_chapter_wc integer;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  if p_ref is null or length(p_ref) = 0 or length(p_ref) > 200 then
    raise exception 'Invalid ref';
  end if;

  select client_claimable into v_claimable from public.reward_rules where event_type = p_event;
  if v_claimable is distinct from true then
    raise exception 'Event % cannot be claimed by the client', p_event;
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

delete from public.reward_rules where event_type = 'daily_folio';
alter table public.reward_rules drop column if exists ref_kind;

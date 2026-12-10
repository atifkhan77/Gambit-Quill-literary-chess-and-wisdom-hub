-- Gambit & Quill — Economy, Security, Cap & Trigger Verification Suite

-- 1. Sign-up trigger: standard user, short email local-part (Bug 3), long email local-part (Bug 3)
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com', '{"username":"Alice","avatar_id":"owl"}'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com', '{"username":"Bob"}'),
  ('33333333-3333-3333-3333-333333333333', 'jo@x.com', '{}'),
  ('44444444-4444-4444-4444-444444444444', 'firstname.middlename.lastname@x.com', '{}'),
  ('55555555-5555-5555-5555-555555555555', 'carol@example.com', '{"username":"Carol"}');

do $$
declare
  v_short_name text;
  v_long_name text;
  v_alice_ink integer;
begin
  select username into v_short_name from public.player_profiles where user_id = '33333333-3333-3333-3333-333333333333';
  assert v_short_name like 'reader_%' and char_length(v_short_name) between 3 and 24,
    'Short email local-part must fall back to reader_xxxxxx';

  select username into v_long_name from public.player_profiles where user_id = '44444444-4444-4444-4444-444444444444';
  assert char_length(v_long_name) = 24,
    'Long email local-part must truncate cleanly to 24 chars';

  select ink into v_alice_ink from public.player_profiles where user_id = '11111111-1111-1111-1111-111111111111';
  assert v_alice_ink = 50, 'Signup bonus must credit 50 Ink';
end $$;

-- 2. Opening-balance backfill simulation (450 Ink migrated)
insert into public.ink_ledger (user_id, amount, event_type, ref_id)
values ('55555555-5555-5555-5555-555555555555', 450, 'migration_opening_balance', '55555555-5555-5555-5555-555555555555');
update public.player_profiles set ink = ink + 450 where user_id = '55555555-5555-5555-5555-555555555555';

-- 3. Authenticated role permissions, RLS, award_ink, spend_ink, and Bug 1 cap check
set role authenticated;
select tests.as_user('11111111-1111-1111-1111-111111111111');

select tests.expect_error('update public.player_profiles set ink = 9999', 'permission denied');
select tests.expect_error(
  'insert into public.player_profiles (user_id, username) values (''11111111-1111-1111-1111-111111111111'', ''Hacker'')',
  'permission denied'
);
select tests.expect_error('select public.award_ink(''mp_win'', ''fake-ref'')', 'cannot be claimed by the client');
select tests.expect_error(
  'select private.credit_ink(''11111111-1111-1111-1111-111111111111'', ''chapter_read'', ''priv-1'')',
  'permission denied'
);
select tests.expect_error(
  'update public.player_profiles set active_theme = ''royal-parchment'' where user_id = ''11111111-1111-1111-1111-111111111111''',
  'not unlocked'
);

-- Progress columns are writable
update public.player_profiles
   set bio = 'Updated bio', read_chapters = array['ch-1']
 where user_id = '11111111-1111-1111-1111-111111111111';

-- award_ink idempotency
do $$
declare
  v_b1 integer;
  v_b2 integer;
begin
  v_b1 := public.award_ink('chapter_read', 'book-1:ch-1');
  v_b2 := public.award_ink('chapter_read', 'book-1:ch-1');
  assert v_b1 = 60 and v_b2 = 60, 'award_ink must be idempotent per ref';
end $$;

-- spend_ink: buy once, re-buy free, insufficient Ink rejected
do $$
declare
  v_after_buy integer;
  v_after_rebuy integer;
begin
  v_after_buy := public.spend_ink('theme:royal-parchment', 'shop-1');
  v_after_rebuy := public.spend_ink('theme:royal-parchment', 'shop-2');
  assert v_after_buy = 10 and v_after_rebuy = 10, 'Re-purchasing an owned theme must be free';
end $$;

select tests.expect_error('select public.spend_ink(''persona:moriarty'', ''shop-3'')', 'Insufficient Ink');

-- Cross-user isolation: Alice cannot read Bob's ledger or profile
do $$
declare
  v_bob_rows integer;
begin
  select count(*) into v_bob_rows from public.ink_ledger where user_id = '22222222-2222-2222-2222-222222222222';
  assert v_bob_rows = 0, 'Users must not read other users ledger rows';
end $$;

-- Bug 1 check on Carol (450 opening + 50 signup = 500 Ink): still earns full 400 client-claimable Ink
select tests.as_user('55555555-5555-5555-5555-555555555555');
do $$
declare
  v_bal integer;
  i integer;
begin
  -- 6 x 65 = 390 Ink
  for i in 1..6 loop
    v_bal := public.award_ink('ai_win:moriarty', 'moriarty-' || i::text);
  end loop;
  assert v_bal = 890, 'Carol must earn 390 client Ink despite 500 opening/signup balance';

  -- +10 = 400 client Ink earned today
  v_bal := public.award_ink('chapter_read', 'carol-ch-1');
  assert v_bal = 900, 'Carol must reach 400 client-claimable Ink (total 900)';

  -- Next +10 exceeds 400 client-claimable daily cap and must be refused
  v_bal := public.award_ink('chapter_read', 'carol-ch-overcap');
  assert v_bal = 900, 'Daily cap must stop client-claimable rewards at 400';
end $$;

-- 4. report_match lifecycle + Bug 2 (capped user Carol still receives multiplayer win)
select tests.as_user('11111111-1111-1111-1111-111111111111');
select tests.expect_error(
  'select public.report_match(''aaaaaaaa-0000-0000-0000-000000000001'', ''11111111-1111-1111-1111-111111111111'', ''win'', 24, ''checkmate'', ''1. e4 e5'')',
  'yourself'
);

do $$
declare
  v_status text;
  v_bob_ink integer;
  v_alice_ink integer;
  v_carol_ink integer;
  i integer;
begin
  -- Pending -> Settled -> Idempotent repeat
  v_status := public.report_match('aaaaaaaa-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'win', 24, 'checkmate', '1. e4 e5');
  assert v_status = 'pending', 'First report must return pending';

  perform tests.as_user('22222222-2222-2222-2222-222222222222');
  v_status := public.report_match('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'loss', 24, 'checkmate', '1. e4 e5');
  assert v_status = 'settled', 'Matching second report must settle match';

  v_status := public.report_match('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'loss', 24, 'checkmate', '1. e4 e5');
  assert v_status = 'settled', 'Repeat report must remain idempotent settled';

  select ink into v_bob_ink from public.player_profiles where user_id = '22222222-2222-2222-2222-222222222222';
  assert v_bob_ink = 55, 'Bob must receive +5 Ink for loss (50 -> 55)';

  -- Disputed
  perform tests.as_user('11111111-1111-1111-1111-111111111111');
  perform public.report_match('aaaaaaaa-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'win', 24, 'resignation', '1. d4 d5');
  perform tests.as_user('22222222-2222-2222-2222-222222222222');
  v_status := public.report_match('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'win', 24, 'resignation', '1. d4 d5');
  assert v_status = 'disputed', 'Conflicting results must return disputed';

  -- Too short (<20 plies)
  perform tests.as_user('11111111-1111-1111-1111-111111111111');
  perform public.report_match('aaaaaaaa-0000-0000-0000-000000000003', '22222222-2222-2222-2222-222222222222', 'win', 10, 'resignation', '1. e4 e5');
  perform tests.as_user('22222222-2222-2222-2222-222222222222');
  v_status := public.report_match('aaaaaaaa-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'loss', 10, 'resignation', '1. e4 e5');
  assert v_status = 'too_short', 'Matches <20 plies must return too_short';

  -- Pair cap: 2 more settled matches between Alice & Bob (total 3), then 4th returns pair_cap
  for i in 4..5 loop
    perform tests.as_user('11111111-1111-1111-1111-111111111111');
    perform public.report_match(('aaaaaaaa-0000-0000-0000-00000000000' || i::text)::uuid, '22222222-2222-2222-2222-222222222222', 'draw', 24, 'draw_agreed', '1. c4 c5');
    perform tests.as_user('22222222-2222-2222-2222-222222222222');
    v_status := public.report_match(('aaaaaaaa-0000-0000-0000-00000000000' || i::text)::uuid, '11111111-1111-1111-1111-111111111111', 'draw', 24, 'draw_agreed', '1. c4 c5');
    assert v_status = 'settled', 'Matches 2 and 3 between pair must settle';
  end loop;

  perform tests.as_user('11111111-1111-1111-1111-111111111111');
  perform public.report_match('aaaaaaaa-0000-0000-0000-000000000006', '22222222-2222-2222-2222-222222222222', 'win', 24, 'checkmate', '1. e4 c5');
  perform tests.as_user('22222222-2222-2222-2222-222222222222');
  v_status := public.report_match('aaaaaaaa-0000-0000-0000-000000000006', '11111111-1111-1111-1111-111111111111', 'loss', 24, 'checkmate', '1. e4 c5');
  assert v_status = 'pair_cap', '4th match between same pair in 24h must return pair_cap';

  perform tests.as_user('11111111-1111-1111-1111-111111111111');
  select ink into v_alice_ink from public.player_profiles where user_id = '11111111-1111-1111-1111-111111111111';
  assert v_alice_ink = 45, 'Alice balance should be 10 + 15 + 10 + 10 = 45';

  -- Bug 2: Capped user Carol beats Bob -> Carol STILL receives +15 Ink!
  perform tests.as_user('55555555-5555-5555-5555-555555555555');
  perform public.report_match('bbbbbbbb-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'win', 24, 'checkmate', '1. e4 e5');
  perform tests.as_user('22222222-2222-2222-2222-222222222222');
  v_status := public.report_match('bbbbbbbb-0000-0000-0000-000000000001', '55555555-5555-5555-5555-555555555555', 'loss', 24, 'checkmate', '1. e4 e5');
  assert v_status = 'settled', 'Carol vs Bob match must settle';

  perform tests.as_user('55555555-5555-5555-5555-555555555555');
  select ink into v_carol_ink from public.player_profiles where user_id = '55555555-5555-5555-5555-555555555555';
  assert v_carol_ink = 915, 'Client-capped user Carol must still receive +15 multiplayer win Ink (900 -> 915)';
end $$;

-- 5. Daily Folio date-scoped reward checks (0004)
select tests.as_user('11111111-1111-1111-1111-111111111111');
do $$
declare
  v_today text := to_char((now() at time zone 'utc')::date, 'YYYY-MM-DD');
  v_b1 integer;
  v_b2 integer;
begin
  v_b1 := public.award_ink('daily_folio', v_today);
  v_b2 := public.award_ink('daily_folio', v_today);
  assert v_b1 = 65 and v_b2 = 65, 'daily_folio must credit +20 once for today UTC date';
end $$;

select tests.expect_error(
  'select public.award_ink(''daily_folio'', to_char((now() at time zone ''utc'')::date - 5, ''YYYY-MM-DD''))',
  'out of range'
);
select tests.expect_error(
  'select public.award_ink(''daily_folio'', ''not-a-date'')',
  'Invalid date ref'
);

-- 6. Review session & achievement one-time reward checks (0005)
do $$
declare
  v_today text := to_char((now() at time zone 'utc')::date, 'YYYY-MM-DD');
  v_r1 integer;
  v_r2 integer;
  v_a1 integer;
  v_a2 integer;
begin
  v_r1 := public.award_ink('review_session', v_today);
  v_r2 := public.award_ink('review_session', v_today);
  assert v_r1 = 75 and v_r2 = 75, 'review_session must credit +10 once per UTC date';

  v_a1 := public.award_ink('achievement:first_folio', 'first_folio');
  v_a2 := public.award_ink('achievement:first_folio', 'first_folio');
  assert v_a1 = 85 and v_a2 = 85, 'achievement:first_folio must credit +10 exactly once';
end $$;

select tests.expect_error(
  'select public.award_ink(''achievement:first_folio'', ''spoofed_ref'')',
  'Achievement ref must match achievement id'
);

-- 7. Chapter Challenge one-time reward per bookId:chapterId (0006)
do $$
declare
  v_c1 integer;
  v_c2 integer;
begin
  v_c1 := public.award_ink('chapter_challenge', 'book-quiet-strategy:quiet-ch-1');
  v_c2 := public.award_ink('chapter_challenge', 'book-quiet-strategy:quiet-ch-1');
  assert v_c1 = 95 and v_c2 = 95, 'chapter_challenge must credit +10 once per bookId:chapterId';
end $$;

-- 8. Play the Author AI win reward (0007)
do $$
declare
  v_a1 integer;
  v_a2 integer;
begin
  v_a1 := public.award_ink('ai_win:author', 'cccccccc-0000-0000-0000-000000000001');
  v_a2 := public.award_ink('ai_win:author', 'cccccccc-0000-0000-0000-000000000001');
  assert v_a1 = 110 and v_a2 = 110, 'ai_win:author must credit +15 once per game UUID';
end $$;

reset role;

-- 5. Reconciliation invariant: every profile balance equals its ledger sum
do $$
declare
  v_mismatches integer;
begin
  select count(*) into v_mismatches
    from public.player_profiles p
   where p.ink <> coalesce((select sum(l.amount) from public.ink_ledger l where l.user_id = p.user_id), 0);
  assert v_mismatches = 0, 'Every profile ink balance must equal its ink_ledger sum';
end $$;

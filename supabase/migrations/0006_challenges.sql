-- Gambit & Quill — Migration 0006: Chapter Challenges Reward

insert into public.reward_rules (event_type, amount, client_claimable, ref_kind) values
  ('chapter_challenge', 10, true, 'any')
on conflict (event_type) do update
  set amount = excluded.amount,
      client_claimable = excluded.client_claimable,
      ref_kind = excluded.ref_kind;

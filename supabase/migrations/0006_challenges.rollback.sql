-- Rollback Migration 0006: Chapter Challenges Reward

delete from public.reward_rules
where event_type = 'chapter_challenge';

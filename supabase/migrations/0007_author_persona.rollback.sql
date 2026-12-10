-- Rollback Migration 0007: Play the Author AI Win Reward

delete from public.reward_rules
where event_type = 'ai_win:author';

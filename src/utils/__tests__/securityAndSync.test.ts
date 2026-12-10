// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGeminiKey, readGeminiKey, writeGeminiKey } from '../../ai/geminiKeyStore';
import { InkOutbox, resetMemoryOutboxForTests } from '../../services/inkService';
import { hashPassword, verifyPassword } from '../passwordCrypto';

describe('Security, Password Hashing, Key Isolation & Ink Outbox', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetMemoryOutboxForTests();
  });

  it('hashes and verifies local passwords via PBKDF2 without plaintext storage', async () => {
    const record = await hashPassword('CorrectHorseBattery!99');
    expect(record.hash).not.toContain('CorrectHorseBattery');
    expect(record.salt.length).toBeGreaterThanOrEqual(16);
    expect(record.iterations).toBeGreaterThanOrEqual(310_000);

    await expect(verifyPassword('CorrectHorseBattery!99', record)).resolves.toBe(true);
    await expect(verifyPassword('WrongPassword', record)).resolves.toBe(false);
    await expect(verifyPassword('', record)).resolves.toBe(false);
  });

  it('stores Gemini API keys in sessionStorage by default and only in localStorage when opted in', () => {
    const userId = 'user-key-1';
    writeGeminiKey(userId, 'AIza-session-key', false);

    expect(localStorage.getItem(`gq_gemini_key_v1:${userId}`)).toBeNull();
    expect(sessionStorage.getItem(`gq_gemini_key_v1:${userId}`)).toBe('AIza-session-key');
    expect(readGeminiKey(userId)).toEqual({
      apiKey: 'AIza-session-key',
      rememberOnDevice: false,
    });

    writeGeminiKey(userId, 'AIza-persistent-key', true);
    expect(localStorage.getItem(`gq_gemini_key_v1:${userId}`)).toBe('AIza-persistent-key');
    expect(sessionStorage.getItem(`gq_gemini_key_v1:${userId}`)).toBeNull();
    expect(readGeminiKey(userId)).toEqual({
      apiKey: 'AIza-persistent-key',
      rememberOnDevice: true,
    });

    clearGeminiKey(userId);
    expect(readGeminiKey(userId).apiKey).toBe('');
  });

  it('migrates legacy embedded Gemini keys out of PlayerState localStorage entries', () => {
    const storageKey = 'gambit_and_quill_player_user-legacy';
    localStorage.setItem(
      storageKey,
      JSON.stringify({
        ink: 50,
        generatorConfig: {
          mode: 'gemini_api',
          webLlmModel: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
          geminiApiKey: 'AIza-legacy-embedded',
          questionCount: 4,
        },
      })
    );

    const migrated = readGeminiKey('user-legacy');
    expect(migrated.apiKey).toBe('AIza-legacy-embedded');
    expect(migrated.rememberOnDevice).toBe(false);

    const parsedAfter = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as {
      generatorConfig?: Record<string, unknown>;
    };
    expect(parsedAfter.generatorConfig?.geminiApiKey).toBeUndefined();
  });

  it('queues offline Ink mutations in InkOutbox, retries on failure, and reconciles server balance idempotently', async () => {
    const outbox = new InkOutbox();

    await outbox.enqueueAward('u-cloud-1', 'chapter_read', 'ch-1');
    await outbox.enqueueMatchReport('u-cloud-1', {
      matchId: 'm-100',
      opponentId: 'opp-2',
      result: 'win',
      plyCount: 22,
      reason: 'checkmate',
      pgn: '1. e4 e5',
    });

    expect(await outbox.listForUser('u-cloud-1')).toHaveLength(2);

    // First flush: award succeeds, report_match temporarily fails
    const rpcMock = vi
      .fn()
      .mockResolvedValueOnce({ data: 60, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'Temporary RPC timeout' } });

    const fakeSb = { rpc: rpcMock } as unknown as SupabaseClient;
    const onBalanceUpdated = vi.fn();
    const onMatchSettled = vi.fn();
    const onSyncError = vi.fn();

    const firstFlush = await outbox.flush(fakeSb, 'u-cloud-1', {
      onBalanceUpdated,
      onMatchSettled,
      onSyncError,
    });

    expect(firstFlush).toEqual({ flushed: 1, remaining: 1 });
    expect(onBalanceUpdated).toHaveBeenCalledWith(60);
    expect(onSyncError).toHaveBeenCalledTimes(1);
    expect(await outbox.listForUser('u-cloud-1')).toHaveLength(1);

    // Second flush: queued match report succeeds and clears outbox
    rpcMock.mockResolvedValueOnce({ data: 'settled', error: null });

    const secondFlush = await outbox.flush(fakeSb, 'u-cloud-1', {
      onBalanceUpdated,
      onMatchSettled,
      onSyncError,
    });

    expect(secondFlush).toEqual({ flushed: 1, remaining: 0 });
    expect(onMatchSettled).toHaveBeenCalledWith('m-100', 'settled');
    expect(await outbox.listForUser('u-cloud-1')).toHaveLength(0);
    expect(rpcMock).toHaveBeenCalledTimes(3);
  });

  it('ships complete SQL migration and rollback definitions for ink_ledger and match_reports', () => {
    const migrationSql = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/0002_ink_ledger.sql'),
      'utf-8'
    );
    const rollbackSql = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/0002_ink_ledger.rollback.sql'),
      'utf-8'
    );

    expect(migrationSql).toContain('create table if not exists public.ink_ledger');
    expect(migrationSql).toContain('create table if not exists public.match_reports');
    expect(migrationSql).toContain('create or replace function public.award_ink');
    expect(migrationSql).toContain('create or replace function public.spend_ink');
    expect(migrationSql).toContain('create or replace function public.report_match');
    expect(migrationSql).toContain(
      'revoke insert, update, delete on public.player_profiles from anon, authenticated'
    );
    expect(migrationSql).toContain('enable row level security');

    expect(rollbackSql).toContain('drop function if exists public.report_match');
    expect(rollbackSql).toContain('drop table if exists public.ink_ledger');

    const fix0003Sql = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/0003_ledger_fixes.sql'),
      'utf-8'
    );
    const rollback0003Sql = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/0003_ledger_fixes.rollback.sql'),
      'utf-8'
    );

    expect(fix0003Sql).toContain('if v_amount > 0 and v_claimable then');
    expect(fix0003Sql).toContain('and r.client_claimable');
    expect(fix0003Sql).toContain('create or replace function public.handle_new_user');
    expect(fix0003Sql).toContain("v_name := 'reader_' ||");
    expect(fix0003Sql).toContain('char_length(v_name) < 3');
    expect(rollback0003Sql).toContain('create or replace function private.credit_ink');
    expect(rollback0003Sql).toContain('create or replace function public.handle_new_user');
  });
});

import type { SupabaseClient } from '@supabase/supabase-js';

export type RewardEvent =
  | 'chapter_read'
  | 'quiz_mastered'
  | 'quiz_streak'
  | 'quiz_wager_won'
  | 'quiz_wager_lost'
  | 'puzzle_solved'
  | 'daily_folio'
  | 'review_session'
  | 'chapter_challenge'
  | `achievement:${string}`
  | `ai_win:${string}`;

export type MatchReportStatus =
  | 'pending'
  | 'disputed'
  | 'too_short'
  | 'pair_cap'
  | 'capped'
  | 'settled'
  | 'queued';

export interface ReportMatchInput {
  matchId: string;
  opponentId: string;
  result: 'win' | 'loss' | 'draw';
  plyCount: number;
  reason: string;
  pgn: string;
}

export interface QueuedInkOperation {
  key: string;
  userId: string;
  kind: 'award' | 'report_match';
  event?: RewardEvent;
  refId?: string;
  matchReport?: ReportMatchInput;
  createdAt: number;
}

const OUTBOX_DB = 'gambit_and_quill_outbox_v1';
const OUTBOX_STORE = 'ink_outbox';
const memoryOutbox = new Map<string, QueuedInkOperation>();

export function resetMemoryOutboxForTests() {
  memoryOutbox.clear();
}

function openOutboxDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(OUTBOX_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        db.createObjectStore(OUTBOX_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open outbox IndexedDB'));
  });
}

async function readOutboxAll(): Promise<QueuedInkOperation[]> {
  if (typeof indexedDB === 'undefined') {
    return Array.from(memoryOutbox.values());
  }
  try {
    const db = await openOutboxDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readonly');
      const req = tx.objectStore(OUTBOX_STORE).getAll();
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as QueuedInkOperation[]) : []);
      req.onerror = () => reject(req.error ?? new Error('Outbox read failed'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return Array.from(memoryOutbox.values());
  }
}

async function putOutboxItem(item: QueuedInkOperation): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    memoryOutbox.set(item.key, item);
    return;
  }
  try {
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readwrite');
      tx.objectStore(OUTBOX_STORE).put(item);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Outbox write failed'));
      };
    });
  } catch {
    memoryOutbox.set(item.key, item);
  }
}

async function deleteOutboxItem(key: string): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    memoryOutbox.delete(key);
    return;
  }
  try {
    const db = await openOutboxDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, 'readwrite');
      tx.objectStore(OUTBOX_STORE).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Outbox delete failed'));
      };
    });
  } catch {
    memoryOutbox.delete(key);
  }
}

export class InkOutbox {
  async enqueueAward(userId: string, event: RewardEvent, refId: string): Promise<void> {
    const key = `${userId}:award:${event}:${refId}`;
    await putOutboxItem({
      key,
      userId,
      kind: 'award',
      event,
      refId,
      createdAt: Date.now(),
    });
  }

  async enqueueMatchReport(userId: string, matchReport: ReportMatchInput): Promise<void> {
    const key = `${userId}:match:${matchReport.matchId}`;
    await putOutboxItem({
      key,
      userId,
      kind: 'report_match',
      matchReport,
      createdAt: Date.now(),
    });
  }

  async listForUser(userId: string): Promise<QueuedInkOperation[]> {
    const all = await readOutboxAll();
    return all
      .filter((item) => item.userId === userId)
      .sort((a, b) => a.createdAt - b.createdAt);
  }

  async flush(
    sb: SupabaseClient,
    userId: string,
    callbacks?: {
      onBalanceUpdated?: (newBalance: number) => void;
      onMatchSettled?: (matchId: string, status: MatchReportStatus) => void;
      onSyncError?: (err: unknown) => void;
    }
  ): Promise<{ flushed: number; remaining: number }> {
    const pending = await this.listForUser(userId);
    let flushed = 0;

    for (const item of pending) {
      try {
        if (item.kind === 'award' && item.event && item.refId) {
          const { data, error } = await sb.rpc('award_ink', {
            p_event: item.event,
            p_ref: item.refId,
          });
          if (error) {
            throw error;
          }
          await deleteOutboxItem(item.key);
          flushed++;
          if (typeof data === 'number') {
            callbacks?.onBalanceUpdated?.(data);
          }
        } else if (item.kind === 'report_match' && item.matchReport) {
          const r = item.matchReport;
          const { data, error } = await sb.rpc('report_match', {
            p_match_id: r.matchId,
            p_opponent_id: r.opponentId,
            p_result: r.result,
            p_ply_count: r.plyCount,
            p_reason: r.reason,
            p_pgn: r.pgn,
          });
          if (error) {
            throw error;
          }
          const status = (data as MatchReportStatus) || 'settled';
          await deleteOutboxItem(item.key);
          flushed++;
          callbacks?.onMatchSettled?.(r.matchId, status);
        } else {
          await deleteOutboxItem(item.key);
        }
      } catch (err) {
        callbacks?.onSyncError?.(err);
      }
    }

    const remaining = (await this.listForUser(userId)).length;
    return { flushed, remaining };
  }
}

export interface InkService {
  readonly isCloud: boolean;
  /** Returns authoritative server balance, or null if offline/queued or local mode. */
  award: (event: RewardEvent, refId: string) => Promise<number | null>;
  /** Throws on failure ('Insufficient Ink', etc.) for cloud accounts. */
  spend: (itemId: string, refId: string) => Promise<number | null>;
  /** Submits a multiplayer match result; returns server status or 'queued'. */
  reportMatch: (params: ReportMatchInput) => Promise<MatchReportStatus>;
}

export class SupabaseInkService implements InkService {
  readonly isCloud = true;
  private readonly sb: SupabaseClient;
  private readonly userId: string;
  private readonly outbox: InkOutbox;

  constructor(sb: SupabaseClient, userId: string, outbox: InkOutbox) {
    this.sb = sb;
    this.userId = userId;
    this.outbox = outbox;
  }

  async award(event: RewardEvent, refId: string): Promise<number | null> {
    try {
      const { data, error } = await this.sb.rpc('award_ink', {
        p_event: event,
        p_ref: refId,
      });
      if (error) {
        await this.outbox.enqueueAward(this.userId, event, refId);
        return null;
      }
      return typeof data === 'number' ? data : null;
    } catch {
      await this.outbox.enqueueAward(this.userId, event, refId);
      return null;
    }
  }

  async spend(itemId: string, refId: string): Promise<number> {
    const { data, error } = await this.sb.rpc('spend_ink', {
      p_item: itemId,
      p_ref: refId,
    });
    if (error) {
      throw new Error(error.message || 'Could not complete Ink transaction.');
    }
    if (typeof data !== 'number') {
      throw new Error('Unexpected response from spend_ink.');
    }
    return data;
  }

  async reportMatch(params: ReportMatchInput): Promise<MatchReportStatus> {
    try {
      const { data, error } = await this.sb.rpc('report_match', {
        p_match_id: params.matchId,
        p_opponent_id: params.opponentId,
        p_result: params.result,
        p_ply_count: params.plyCount,
        p_reason: params.reason,
        p_pgn: params.pgn,
      });
      if (error) {
        await this.outbox.enqueueMatchReport(this.userId, params);
        return 'queued';
      }
      return (data as MatchReportStatus) || 'settled';
    } catch {
      await this.outbox.enqueueMatchReport(this.userId, params);
      return 'queued';
    }
  }
}

export class LocalInkService implements InkService {
  readonly isCloud = false;

  async award(): Promise<number | null> {
    return null;
  }

  async spend(): Promise<number | null> {
    return null;
  }

  async reportMatch(): Promise<MatchReportStatus> {
    return 'too_short';
  }
}

export const sharedInkOutbox = new InkOutbox();

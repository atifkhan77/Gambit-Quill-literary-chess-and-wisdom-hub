import { describe, expect, it } from 'vitest';
import {
  countRetiredItems,
  createReviewItem,
  getDueReviewItems,
  LEITNER_INTERVAL_DAYS,
  MS_PER_DAY,
  scheduleReviewOutcome,
} from '../reviewScheduler';

describe('Phase 3: Leitner Review Scheduler', () => {
  const T0 = Date.UTC(2026, 11, 10, 12, 0, 0);

  it('creates box 1 item due in 1 day by default and advances through boxes 1..5 to retirement', () => {
    let item = createReviewItem(
      {
        kind: 'question',
        ownerUserId: 'u1',
        bookId: 'b1',
        chapterId: 'c1',
        questionId: 'q1',
      },
      T0
    );

    expect(item.box).toBe(1);
    expect(item.retired).toBe(false);
    expect(item.dueAt).toBe(T0 + 1 * MS_PER_DAY);

    // Advance box 1 -> 2 (3 days), 2 -> 3 (7 days), 3 -> 4 (16 days), 4 -> 5 (35 days)
    let now = T0 + 1 * MS_PER_DAY;
    for (let expectedBox = 2; expectedBox <= 5; expectedBox++) {
      item = scheduleReviewOutcome(item, true, now);
      expect(item.box).toBe(expectedBox);
      expect(item.retired).toBe(false);
      const expectedInterval = LEITNER_INTERVAL_DAYS[expectedBox - 1];
      expect(item.dueAt).toBe(now + expectedInterval * MS_PER_DAY);
      now = item.dueAt;
    }

    // Passing box 5 retires the item
    const retired = scheduleReviewOutcome(item, true, now);
    expect(retired.box).toBe(5);
    expect(retired.retired).toBe(true);
    expect(countRetiredItems([retired])).toBe(1);
    expect(getDueReviewItems([retired], now + 100 * MS_PER_DAY)).toHaveLength(0);
  });

  it('resets item back to box 1 (1 day) on wrong answer', () => {
    let item = createReviewItem({ kind: 'puzzle', ownerUserId: 'u1', puzzleId: 'p1' }, T0);
    item = scheduleReviewOutcome(item, true, T0 + MS_PER_DAY);
    item = scheduleReviewOutcome(item, true, item.dueAt);
    expect(item.box).toBe(3);

    const failAt = item.dueAt;
    const reset = scheduleReviewOutcome(item, false, failAt);
    expect(reset.box).toBe(1);
    expect(reset.retired).toBe(false);
    expect(reset.dueAt).toBe(failAt + 1 * MS_PER_DAY);
  });

  it('filters due items by injected clock, sorts oldest first, and caps at 10', () => {
    const items = Array.from({ length: 14 }, (_, idx) =>
      createReviewItem(
        { kind: 'puzzle', ownerUserId: 'u1', puzzleId: `p-${idx}` },
        T0 + idx * 1000,
        { dueImmediately: idx < 12 }
      )
    );
    const due = getDueReviewItems(items, T0 + 20_000, 10);
    expect(due).toHaveLength(10);
    expect(due[0].puzzleId).toBe('p-0');
    expect(due[9].puzzleId).toBe('p-9');
  });
});

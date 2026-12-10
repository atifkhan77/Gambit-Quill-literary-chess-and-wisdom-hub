import { describe, expect, it } from 'vitest';
import {
  isAllowedGuestToHostMessage,
  isAllowedHostToGuestMessage,
  parseWireMessage,
} from '../../../multiplayer/wireSchema';
import {
  setAmbientVolume,
  startAmbientSound,
  stopAmbientSound,
} from '../../../utils/soundEffects';
import {
  gradeScholarAnswer,
  pickScholarQuestion,
  SCHOLAR_BONUS_MS,
  SCHOLAR_WINDOW_MS,
} from '../../scholarsClock/scholarsClock';
import { computeQuoteCardLayout } from '../renderQuoteCard';

describe('Phase 6: Quote Cards, Scholar’s Clock & Atmosphere', () => {
  it('auto-sizes and wraps short and long quotes without exceeding card bounds', () => {
    const shortLayout = computeQuoteCardLayout('Silence is a form of calculation.', 840, 740);
    expect(shortLayout.fontSizePx).toBe(64);
    expect(shortLayout.totalHeightPx).toBeLessThanOrEqual(740);
    expect(shortLayout.lines.length).toBeGreaterThanOrEqual(1);

    const longText =
      'Every pawn push leaves an irreversible footprint upon the board, and the patient strategist reads those footprints long before the tactical storm breaks across the center. '.repeat(
        4
      );
    const longLayout = computeQuoteCardLayout(longText, 840, 740);
    expect(longLayout.fontSizePx).toBeLessThan(64);
    expect(longLayout.totalHeightPx).toBeLessThanOrEqual(740);
    expect(longLayout.lines.length).toBeGreaterThan(4);
  });

  it('role-guards SCHOLAR_QUESTION/SCHOLAR_ANSWER and enforces single-answer +10s grading', () => {
    // Guest cannot send SCHOLAR_QUESTION; Host cannot send SCHOLAR_ANSWER
    expect(isAllowedGuestToHostMessage('SCHOLAR_QUESTION')).toBe(false);
    expect(isAllowedHostToGuestMessage('SCHOLAR_QUESTION')).toBe(true);
    expect(isAllowedGuestToHostMessage('SCHOLAR_ANSWER')).toBe(true);
    expect(isAllowedHostToGuestMessage('SCHOLAR_ANSWER')).toBe(false);

    const validWire = parseWireMessage({
      type: 'SCHOLAR_QUESTION',
      id: 'q1',
      prompt: 'What is the core principle?',
      options: ['A', 'B', 'C', 'D'],
      forColor: 'b',
      issuedAt: 1000,
    });
    expect(validWire).not.toBeNull();

    const now = 10_000;
    const picked = pickScholarQuestion(6, 'b', now);
    expect(picked).not.toBeNull();
    expect('correctIndex' in picked!.wireQuestion).toBe(false);

    // Wrong player rejected
    const wrongPlayer = gradeScholarAnswer({
      pending: picked!.pending,
      questionId: picked!.pending.id,
      optionIndex: picked!.pending.correctIndex,
      senderColor: 'w',
      now: now + 1000,
    });
    expect(wrongPlayer.accepted).toBe(false);
    expect(wrongPlayer.bonusMs).toBe(0);

    // Expired > 30s rejected
    const expired = gradeScholarAnswer({
      pending: picked!.pending,
      questionId: picked!.pending.id,
      optionIndex: picked!.pending.correctIndex,
      senderColor: 'b',
      now: now + SCHOLAR_WINDOW_MS + 1,
    });
    expect(expired.accepted).toBe(false);
    expect(expired.bonusMs).toBe(0);

    // Correct answer within window awards +10s once
    const first = gradeScholarAnswer({
      pending: picked!.pending,
      questionId: picked!.pending.id,
      optionIndex: picked!.pending.correctIndex,
      senderColor: 'b',
      now: now + 2000,
    });
    expect(first.accepted).toBe(true);
    expect(first.correct).toBe(true);
    expect(first.bonusMs).toBe(SCHOLAR_BONUS_MS);

    // Double answer ignored
    const second = gradeScholarAnswer({
      pending: first.updatedPending,
      questionId: picked!.pending.id,
      optionIndex: picked!.pending.correctIndex,
      senderColor: 'b',
      now: now + 3000,
    });
    expect(second.accepted).toBe(false);
    expect(second.bonusMs).toBe(0);
  });

  it('degrades ambient sound gracefully when Web Audio API is unavailable', () => {
    expect(() => startAmbientSound('sepia', 0.5)).not.toThrow();
    expect(() => setAmbientVolume(0.8)).not.toThrow();
    expect(() => stopAmbientSound()).not.toThrow();
    expect(startAmbientSound('light', 0.5)).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, DEFAULT_ACHIEVEMENT_STATS } from '../../../data/achievementsData';
import { parseWireMessage } from '../../../multiplayer/wireSchema';
import { buildInitialPlayerStateForUser, computeLiteraryTitle } from '../../../utils/profileUtils';
import { evaluateAchievements } from '../achievementEngine';

function makePlayer() {
  return buildInitialPlayerStateForUser({
    id: 'u-test',
    email: 'test@example.com',
    username: 'Scholar',
    avatarId: 'quill',
  });
}

describe('Phase 3: Achievements, Literary Titles & Wire Badge Validation', () => {
  it('each of the 12 achievements unlocks only when its exact condition is met', () => {
    const base = makePlayer();

    // Verify none unlock on fresh player
    expect(evaluateAchievements(base, { type: 'sync_check' }).newlyUnlockedIds).toEqual([]);

    // 1. stoic_victory
    const stoicPlayer = {
      ...base,
      readChapters: ['stoic-ch1', 'stoic-ch2', 'stoic-ch3'],
    };
    expect(
      evaluateAchievements(stoicPlayer, {
        type: 'ai_win',
        personaId: 'aurelius',
        usedUndo: true,
        usedHint: false,
      }).newlyUnlockedIds
    ).not.toContain('stoic_victory');
    expect(
      evaluateAchievements(stoicPlayer, {
        type: 'ai_win',
        personaId: 'aurelius',
        usedUndo: false,
        usedHint: false,
      }).newlyUnlockedIds
    ).toContain('stoic_victory');

    // 2. detectives_eye
    const detPlayer = {
      ...base,
      masteredChapters: ['clock-ch1'],
      achievementStats: {
        ...DEFAULT_ACHIEVEMENT_STATS,
        puzzlesSolvedDate: '2026-12-10',
        puzzlesSolvedToday: 4,
      },
    };
    expect(
      evaluateAchievements(detPlayer, { type: 'puzzle_solved', todayDate: '2026-12-10' })
        .newlyUnlockedIds
    ).toContain('detectives_eye');

    // 3. first_folio & 4. week_of_wisdom
    expect(
      evaluateAchievements(base, { type: 'folio_completed', streak: 1 }).newlyUnlockedIds
    ).toContain('first_folio');
    expect(
      evaluateAchievements(base, { type: 'folio_completed', streak: 7 }).newlyUnlockedIds
    ).toEqual(expect.arrayContaining(['first_folio', 'week_of_wisdom']));

    // 5. immortal_student
    expect(
      evaluateAchievements(
        { ...base, masteredChapters: ['immortal-ch-1', 'immortal-ch-2', 'immortal-ch-3'] },
        { type: 'sync_check' }
      ).newlyUnlockedIds
    ).toContain('immortal_student');

    // 6. collector
    expect(
      evaluateAchievements(
        {
          ...base,
          unlockedQuotes: Array.from({ length: 25 }, (_, i) => `q-${i}`),
        },
        { type: 'quote_unlocked' }
      ).newlyUnlockedIds
    ).toContain('collector');

    // 7. scholar_of_the_board
    expect(
      evaluateAchievements(base, { type: 'quiz_mastered', findMoveCorrectDelta: 10 })
        .newlyUnlockedIds
    ).toContain('scholar_of_the_board');

    // 8. persistence
    expect(
      evaluateAchievements(base, { type: 'review_retired', retiredTotal: 20 }).newlyUnlockedIds
    ).toContain('persistence');

    // 9. gracious_rival
    expect(
      evaluateAchievements(
        {
          ...base,
          profile: {
            ...base.profile,
            multiplayerStats: { wins: 2, losses: 2, draws: 1, rating: 1200 },
          },
        },
        { type: 'multiplayer_finished' }
      ).newlyUnlockedIds
    ).toContain('gracious_rival');

    // 10. unhinted
    expect(
      evaluateAchievements(base, {
        type: 'ai_win',
        personaId: 'holmes',
        usedUndo: false,
        usedHint: true,
      }).newlyUnlockedIds
    ).not.toContain('unhinted');
    expect(
      evaluateAchievements(base, {
        type: 'ai_win',
        personaId: 'holmes',
        usedUndo: false,
        usedHint: false,
      }).newlyUnlockedIds
    ).toContain('unhinted');

    // 11. polyglot_library
    const twoFmt = {
      ...base,
      achievementStats: { ...DEFAULT_ACHIEVEMENT_STATS, importedFormats: ['txt', 'pgn'] },
    };
    expect(
      evaluateAchievements(twoFmt, { type: 'book_imported', format: 'epub' }).newlyUnlockedIds
    ).toContain('polyglot_library');

    // 12. night_reader
    const twoDark = {
      ...base,
      achievementStats: { ...DEFAULT_ACHIEVEMENT_STATS, darkThemeChaptersRead: 2 },
    };
    expect(
      evaluateAchievements(twoDark, { type: 'chapter_read', paperTheme: 'dark' }).newlyUnlockedIds
    ).toContain('night_reader');

    expect(ACHIEVEMENTS).toHaveLength(12);
  });

  it('computes literary rank Scribe -> Essayist -> Chronicler -> Laureate', () => {
    expect(computeLiteraryTitle(0, 0)).toBe('Scribe');
    expect(computeLiteraryTitle(2, 1)).toBe('Essayist');
    expect(computeLiteraryTitle(5, 2)).toBe('Chronicler');
    expect(computeLiteraryTitle(8, 4)).toBe('Laureate');
  });

  it('validates PublicPlayerBadge.title in wireSchema and rejects oversized titles (>32 chars)', () => {
    const ok = parseWireMessage({
      type: 'HELLO',
      guestProfile: {
        playerId: 'p1',
        username: 'Atif',
        avatarId: 'quill',
        rating: 1200,
        literaryTitle: 'Chronicler',
        title: 'Chronicler',
      },
    });
    expect(ok).not.toBeNull();

    const oversized = parseWireMessage({
      type: 'HELLO',
      guestProfile: {
        playerId: 'p1',
        username: 'Atif',
        avatarId: 'quill',
        rating: 1200,
        literaryTitle: 'Chronicler',
        title: 'A'.repeat(33),
      },
    });
    expect(oversized).toBeNull();
  });
});

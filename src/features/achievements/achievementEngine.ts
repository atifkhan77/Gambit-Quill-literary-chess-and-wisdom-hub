import {
  ACHIEVEMENTS,
  DEFAULT_ACHIEVEMENT_STATS,
  type AchievementDefinition,
} from '../../data/achievementsData';
import type { AchievementStats, PlayerState } from '../../types/game';

export type AchievementEvent =
  | { type: 'chapter_read'; paperTheme: string }
  | { type: 'quiz_mastered'; findMoveCorrectDelta?: number }
  | { type: 'quote_unlocked' }
  | { type: 'puzzle_solved'; todayDate: string }
  | { type: 'ai_win'; personaId: string; usedUndo: boolean; usedHint: boolean }
  | { type: 'multiplayer_finished' }
  | { type: 'folio_completed'; streak: number }
  | { type: 'book_imported'; format: string }
  | { type: 'review_retired'; retiredTotal: number }
  | { type: 'sync_check' };

export function normalizeAchievementStats(stats?: Partial<AchievementStats>): AchievementStats {
  return {
    ...DEFAULT_ACHIEVEMENT_STATS,
    ...(stats ?? {}),
    importedFormats: Array.isArray(stats?.importedFormats) ? stats.importedFormats : [],
  };
}

export function applyAchievementEvent(
  prevStats: AchievementStats | undefined,
  event: AchievementEvent
): AchievementStats {
  const stats = normalizeAchievementStats(prevStats);

  switch (event.type) {
    case 'chapter_read':
      return event.paperTheme === 'dark'
        ? { ...stats, darkThemeChaptersRead: stats.darkThemeChaptersRead + 1 }
        : stats;

    case 'quiz_mastered':
      return event.findMoveCorrectDelta && event.findMoveCorrectDelta > 0
        ? {
            ...stats,
            findMoveCorrectCount: stats.findMoveCorrectCount + event.findMoveCorrectDelta,
          }
        : stats;

    case 'puzzle_solved': {
      const sameDay = stats.puzzlesSolvedDate === event.todayDate;
      return {
        ...stats,
        puzzlesSolvedDate: event.todayDate,
        puzzlesSolvedToday: sameDay ? stats.puzzlesSolvedToday + 1 : 1,
      };
    }

    case 'ai_win': {
      const next = { ...stats };
      if (event.personaId === 'aurelius' && !event.usedUndo) {
        next.winsVsAureliusNoUndo += 1;
      }
      if (event.personaId !== 'aurelius' && !event.usedHint) {
        next.winsVsHolmesPlusNoHints += 1;
      }
      return next;
    }

    case 'folio_completed':
      return {
        ...stats,
        folioCompletedCount: stats.folioCompletedCount + 1,
        folioStreak: Math.max(stats.folioStreak, event.streak),
      };

    case 'book_imported': {
      const fmt = event.format.toLowerCase();
      if (stats.importedFormats.includes(fmt)) return stats;
      return {
        ...stats,
        importedFormats: [...stats.importedFormats, fmt],
      };
    }

    case 'review_retired':
      return {
        ...stats,
        retiredReviewCount: Math.max(stats.retiredReviewCount, event.retiredTotal),
      };

    case 'quote_unlocked':
    case 'multiplayer_finished':
    case 'sync_check':
    default:
      return stats;
  }
}

export function evaluateAchievements(
  player: PlayerState,
  event: AchievementEvent = { type: 'sync_check' }
): {
  nextStats: AchievementStats;
  newlyUnlocked: AchievementDefinition[];
  newlyUnlockedIds: string[];
} {
  const nextStats = applyAchievementEvent(player.achievementStats, event);
  const alreadyUnlocked = new Set(player.unlockedAchievementIds ?? []);
  const newlyUnlocked = ACHIEVEMENTS.filter(
    (ach) => !alreadyUnlocked.has(ach.id) && ach.check({ player, stats: nextStats })
  );
  return {
    nextStats,
    newlyUnlocked,
    newlyUnlockedIds: newlyUnlocked.map((a) => a.id),
  };
}

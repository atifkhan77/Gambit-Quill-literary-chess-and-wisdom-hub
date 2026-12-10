import type { AchievementStats, PlayerState } from '../types/game';

export const DEFAULT_ACHIEVEMENT_STATS: AchievementStats = {
  winsVsAureliusNoUndo: 0,
  winsVsHolmesPlusNoHints: 0,
  puzzlesSolvedDate: '',
  puzzlesSolvedToday: 0,
  findMoveCorrectCount: 0,
  retiredReviewCount: 0,
  importedFormats: [],
  darkThemeChaptersRead: 0,
  folioStreak: 0,
  folioCompletedCount: 0,
};

export interface AchievementContext {
  player: PlayerState;
  stats: AchievementStats;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  inkReward: number;
  icon: string;
  check: (ctx: AchievementContext) => boolean;
}

const STOIC_CHAPTER_IDS = ['stoic-ch1', 'stoic-ch2', 'stoic-ch3'];
const DETECTIVE_CHAPTER_IDS = ['clock-ch1', 'clock-ch2', 'clock-ch3'];
const IMMORTAL_CHAPTER_IDS = ['immortal-ch-1', 'immortal-ch-2', 'immortal-ch-3'];

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'stoic_victory',
    title: 'Stoic Victory',
    description: 'Finish Letters from a Stoic Mind, then defeat Marcus Aurelius without using Undo.',
    inkReward: 20,
    icon: '🏛️',
    check: ({ player, stats }) =>
      STOIC_CHAPTER_IDS.every(
        (id) => player.readChapters.includes(id) || player.masteredChapters.includes(id)
      ) && stats.winsVsAureliusNoUndo >= 1,
  },
  {
    id: 'detectives_eye',
    title: "Detective's Eye",
    description: 'Master a Clockwork Detective chapter and solve 5 tactics puzzles in one day.',
    inkReward: 20,
    icon: '🔍',
    check: ({ player, stats }) =>
      DETECTIVE_CHAPTER_IDS.some((id) => player.masteredChapters.includes(id)) &&
      stats.puzzlesSolvedToday >= 5,
  },
  {
    id: 'first_folio',
    title: 'First Folio',
    description: 'Complete a full Daily Folio.',
    inkReward: 10,
    icon: '📜',
    check: ({ stats }) => stats.folioCompletedCount >= 1,
  },
  {
    id: 'week_of_wisdom',
    title: 'Week of Wisdom',
    description: 'Reach a 7-day Daily Folio streak.',
    inkReward: 30,
    icon: '🔥',
    check: ({ stats }) => stats.folioStreak >= 7,
  },
  {
    id: 'immortal_student',
    title: 'Immortal Student',
    description: 'Master all three chapters of Three Immortal Games.',
    inkReward: 25,
    icon: '♛',
    check: ({ player }) =>
      IMMORTAL_CHAPTER_IDS.every((id) => player.masteredChapters.includes(id)),
  },
  {
    id: 'collector',
    title: 'Collector',
    description: 'Save 25 passages in your Quote Vault.',
    inkReward: 15,
    icon: '✒️',
    check: ({ player }) => player.unlockedQuotes.length >= 25,
  },
  {
    id: 'scholar_of_the_board',
    title: 'Scholar of the Board',
    description: 'Answer 10 Find-the-Move chess questions correctly.',
    inkReward: 20,
    icon: '♟️',
    check: ({ stats }) => stats.findMoveCorrectCount >= 10,
  },
  {
    id: 'persistence',
    title: 'Persistence',
    description: 'Retire 20 items through the spaced-repetition Review Queue.',
    inkReward: 25,
    icon: '🕰️',
    check: ({ stats }) => stats.retiredReviewCount >= 20,
  },
  {
    id: 'gracious_rival',
    title: 'Gracious Rival',
    description: 'Finish 5 online multiplayer games (any result).',
    inkReward: 15,
    icon: '🤝',
    check: ({ player }) => {
      const m = player.profile.multiplayerStats;
      return m.wins + m.losses + m.draws >= 5;
    },
  },
  {
    id: 'unhinted',
    title: 'Unhinted',
    description: 'Defeat Sherlock Holmes or a stronger persona without using Tactical Hints.',
    inkReward: 20,
    icon: '🧠',
    check: ({ stats }) => stats.winsVsHolmesPlusNoHints >= 1,
  },
  {
    id: 'polyglot_library',
    title: 'Polyglot Library',
    description: 'Import books in 3 different file formats.',
    inkReward: 15,
    icon: '📚',
    check: ({ stats }) => new Set(stats.importedFormats).size >= 3,
  },
  {
    id: 'night_reader',
    title: 'Night Reader',
    description: 'Read 3 chapters using the dark paper theme.',
    inkReward: 10,
    icon: '🌙',
    check: ({ stats }) => stats.darkThemeChaptersRead >= 3,
  },
];

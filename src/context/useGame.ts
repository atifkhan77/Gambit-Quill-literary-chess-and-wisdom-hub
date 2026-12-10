import { createContext, useContext } from 'react';
import type {
  AIDifficulty,
  BoardTheme,
  Book,
  ChapterGame,
  GeneratorConfig,
  LiteraryPersona,
  NavTab,
  PlayerProfile,
  PlayerState,
  QuizQuestion,
  Quote,
  ReaderFontSize,
  ReaderPaperTheme,
  SyncStatus,
  ToastNotification,
} from '../types/game';
import type { ReviewItem } from '../features/review/reviewScheduler';
import type { PublicPlayerBadge } from '../types/multiplayer';
import type { SettleMultiplayerParams } from '../utils/profileUtils';

export interface GameContextValue {
  player: PlayerState;
  publicBadge: PublicPlayerBadge;
  allBooks: Book[];
  allQuotes: Quote[];
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  selectedBookId: string | null;
  selectedChapterId: string | null;
  pendingReaderOpen: boolean;
  consumePendingReaderOpen: () => void;
  pendingJoinRoomCode: string;
  clearPendingJoinRoomCode: () => void;
  pendingPositionFen: string | null;
  clearPendingPositionFen: () => void;
  openChessPosition: (fen: string) => void;
  openBookChapter: (bookId: string, chapterId?: string) => void;
  activeTheme: BoardTheme;
  activePersona: LiteraryPersona;
  authorPersonas: LiteraryPersona[];
  challengeBookAuthor: (bookId: string, strength: AIDifficulty) => Promise<void>;
  profileModalOpen: boolean;
  setProfileModalOpen: (open: boolean) => void;
  hasLegacyGuestData: boolean;
  importLegacyGuestData: () => Promise<void>;
  toasts: ToastNotification[];
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  dismissToast: (id: string) => void;
  pushToast: (message: string, variant?: ToastNotification['variant'], inkDelta?: number) => void;
  markChapterRead: (chapterId: string, bookId?: string) => boolean;
  completeChapterQuiz: (
    chapterId: string,
    bookId: string,
    scorePercent: number,
    bonusOptions?: {
      streakBonusInk?: number;
      wagerDeltaInk?: number;
      findMoveCorrectDelta?: number;
    }
  ) => {
    passed: boolean;
    newlyMastered: boolean;
    inkEarned: number;
    unlockedQuoteId?: string;
    isShortExcerpt?: boolean;
  };
  unlockQuote: (quoteId: string, customMessage?: string) => boolean;
  toggleFavoriteQuote: (quoteId: string) => void;
  spendInk: (
    amount: number,
    reason: string,
    shopItemId?: 'consumable:hint' | 'consumable:undo'
  ) => Promise<boolean>;
  unlockAndSelectTheme: (themeId: string) => Promise<boolean>;
  setActiveTheme: (themeId: string) => void;
  unlockAndSelectPersona: (personaId: string) => Promise<boolean>;
  recordChessResult: (
    outcome: 'win' | 'loss' | 'draw',
    mode: 'ai' | 'pass-and-play',
    personaOrDiff?: string | AIDifficulty,
    gameRefId?: string,
    options?: { usedUndo?: boolean; usedHint?: boolean }
  ) => { inkEarned: number; unlockedQuoteIds: string[] };
  settleMultiplayerMatch: (
    params: SettleMultiplayerParams
  ) => Promise<{ inkAwarded: number; note: string }>;
  recordPuzzleSolved: (
    puzzleId: string,
    rewardInk: number,
    ratingGain?: number
  ) => { newlySolved: boolean; inkEarned: number };
  claimDailyFolioReward: (dateISO: string, streak?: number) => Promise<boolean>;
  reviewItems: ReviewItem[];
  dueReviewItems: ReviewItem[];
  enqueueReviewItem: (
    input: { kind: 'question'; bookId: string; chapterId: string; questionId: string } | { kind: 'puzzle'; puzzleId: string },
    dueImmediately?: boolean
  ) => Promise<void>;
  recordReviewOutcome: (itemId: string, correct: boolean) => Promise<void>;
  claimReviewSessionReward: (reviewedCount: number) => boolean;
  setReaderPreferences: (
    prefs: Partial<{ fontSize: ReaderFontSize; paperTheme: ReaderPaperTheme }>
  ) => void;
  updateProfile: (
    patch: Partial<Pick<PlayerProfile, 'username' | 'bio' | 'avatarId'>>
  ) => void;
  restoreProfileBackup: (rawJson: string) => boolean;
  importCustomBook: (book: Book, quotes: Quote[], format?: string) => Promise<boolean>;
  saveChronicleChapter: (params: {
    title: string;
    content: string;
    game: ChapterGame;
  }) => Promise<{ bookId: string; chapterId: string } | null>;
  claimChapterChallengeReward: (bookId: string, chapterId: string) => boolean;
  regenerateChapterQuiz: (bookId: string, chapterId: string) => Promise<QuizQuestion[] | null>;
  deleteCustomBook: (bookId: string) => void;
  updateGeneratorConfig: (config: GeneratorConfig) => void;
  resetAllProgress: () => void;
}

export const GameContext = createContext<GameContextValue | null>(null);

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGame must be used inside a GameProvider');
  }
  return ctx;
}

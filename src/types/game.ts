export type QuizQuestionType =
  | 'conceptual_mcq'
  | 'scenario'
  | 'sequence_order'
  | 'concept_match'
  | 'find_move';

export interface BaseQuizQuestion {
  id: string;
  type?: QuizQuestionType;
  cognitiveLevel?: 'Comprehension' | 'Application' | 'Analysis';
  prompt: string;
  question?: string; // Optional legacy alias
  explanation: string;
  sourceExcerpt?: string;
}

export interface ConceptualMcqQuestion extends BaseQuizQuestion {
  type?: 'conceptual_mcq' | 'scenario';
  scenarioContext?: string;
  options: string[];
  correctIndex: number;
}

export interface SequenceOrderQuestion extends BaseQuizQuestion {
  type: 'sequence_order';
  items: string[]; // Stored in exact causal/chronological order [step1, step2, ...]
}

export interface ConceptMatchQuestion extends BaseQuizQuestion {
  type: 'concept_match';
  pairs: Array<{
    left: string;
    right: string;
  }>;
}

export interface FindMoveQuestion extends BaseQuizQuestion {
  type: 'find_move';
  fen: string;
  acceptedUci: string[];
  explanation: string;
}

export type QuizQuestion =
  | ConceptualMcqQuestion
  | SequenceOrderQuestion
  | ConceptMatchQuestion
  | FindMoveQuestion;

export interface ChapterGame {
  pgn: string;
  white: string;
  black: string;
  event?: string;
  date?: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
}

export interface Chapter {
  id: string;
  chapterNumber: number;
  title: string;
  content: string; // Paragraphs separated by double newlines; inline quotes [[quote:ID|text]] & boards [[board:ply=N]]
  featuredQuoteIds: string[];
  quiz: QuizQuestion[];
  wordCount?: number;
  game?: ChapterGame;
}

export type BookSource = 'builtin' | 'custom';

export interface Book {
  id: string;
  title: string;
  author: string;
  coverAccentColor: string;
  genre: string;
  description: string;
  kind?: 'prose' | 'chess';
  source?: BookSource;
  ownerUserId?: string;
  importedAt?: number;
  authorPersona?: LiteraryPersona;
  chapters: Chapter[];
}

export interface Quote {
  id: string;
  bookId: string;
  chapterId?: string;
  ownerUserId?: string;
  bookTitle: string;
  author: string;
  text: string;
  tag: string; // e.g., "Strategy", "Philosophy", "Custom"
  isUnlockedByDefault: boolean;
  unlockHint: string;
  unlockTrigger?: 'default' | 'inline' | 'quiz' | 'chess';
  chessWinsRequired?: number;
  isCustom?: boolean;
}

export interface BoardTheme {
  id: string;
  name: string;
  description: string;
  lightSquare: string;
  darkSquare: string;
  borderColor: string;
  cost: number;
}

export type AiEngineMode = 'auto' | 'webllm' | 'gemini_api' | 'semantic';

export type WebLlmModelId =
  | 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC'
  | 'Llama-3.2-1B-Instruct-q4f16_1-MLC';

export interface GeneratorConfig {
  mode: AiEngineMode;
  webLlmModel: WebLlmModelId;
  questionCount: number;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface OpeningLine {
  name: string;
  eco: string;
  moves: string[]; // UCI moves from starting position, e.g. ["d2d4", "d7d5"]
}

export type PersonaDialogueTrigger =
  | 'gameStart'
  | 'playerCapture'
  | 'aiCapture'
  | 'playerCheck'
  | 'aiCheck'
  | 'playerBlunder'
  | 'hintUsed'
  | 'aiWin'
  | 'playerWin';

export interface LiteraryPersona {
  id: string;
  name: string;
  title: string;
  bookRef: string;
  elo: number;
  depth: number;
  aggression: number; // 0.7 (solid/positional) to 1.4 (sharp/tactical)
  unlockCost: number; // 0 for starter personas, Ink cost for bosses
  rewardInk: number;
  avatarAccent: string;
  bio: string;
  openings: OpeningLine[];
  dialogue: Record<PersonaDialogueTrigger, string[]>;
}

export interface TacticsPuzzle {
  id: string;
  title: string;
  theme: string;
  themes?: string[];
  fen: string;
  solutionUci: string[]; // Sequence of UCI moves
  rating: number;
  rewardInk: number;
  explanation: string;
}

export type AvatarId = 'quill' | 'knight' | 'owl' | 'crown' | 'lantern' | 'rook';

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  avatarId: AvatarId;
  isGuest?: boolean;
}

export interface InkTransaction {
  id: string;
  timestamp: number;
  amount: number; // +15, -10, etc.
  reason: string;
  matchId?: string;
}

export interface MultiplayerMatchRecord {
  matchId: string;
  playedAt: number;
  opponentId: string;
  opponentName: string;
  playerColor: 'w' | 'b';
  result: 'win' | 'loss' | 'draw';
  reason: string;
  inkEarned: number;
  pgn: string;
}

export interface PlayerProfile {
  playerId: string;
  username: string;
  avatarId: AvatarId;
  bio: string;
  createdAt: number;
  updatedAt: number;
  multiplayerStats: {
    wins: number;
    losses: number;
    draws: number;
    rating: number;
  };
  settledMatchIds: string[];
  recentMatches: MultiplayerMatchRecord[]; // Capped at last 30 matches
  inkLedger: InkTransaction[]; // Capped at last 50 transactions
  restoredFromBackup?: boolean;
}

export type AIDifficulty = 'novice' | 'tactician' | 'grandmaster';

export type NavTab = 'sanctuary' | 'chess' | 'tactics' | 'library' | 'quotes';

export type ReaderFontSize = 'small' | 'medium' | 'large';
export type ReaderPaperTheme = 'light' | 'sepia' | 'dark';

export interface AchievementStats {
  winsVsAureliusNoUndo: number;
  winsVsHolmesPlusNoHints: number;
  puzzlesSolvedDate: string;
  puzzlesSolvedToday: number;
  findMoveCorrectCount: number;
  retiredReviewCount: number;
  importedFormats: string[];
  darkThemeChaptersRead: number;
  folioStreak: number;
  folioCompletedCount: number;
}

export interface PlayerState {
  ink: number;
  readChapters: string[];
  masteredChapters: string[];
  unlockedQuotes: string[];
  favoriteQuotes: string[];
  unlockedThemes: string[];
  activeThemeId: string;
  unlockedPersonaIds: string[];
  activePersonaId: string;
  solvedPuzzleIds: string[];
  tacticsRating: number;
  chessStats: {
    wins: number;
    losses: number;
    draws: number;
  };
  readerPreferences: {
    fontSize: ReaderFontSize;
    paperTheme: ReaderPaperTheme;
  };
  customBooks: Book[];
  customQuotes: Quote[];
  generatorConfig: GeneratorConfig;
  profile: PlayerProfile;
  unlockedAchievementIds?: string[];
  achievementStats?: AchievementStats;
}

export interface ToastNotification {
  id: string;
  message: string;
  inkDelta?: number;
  variant: 'earn' | 'spend' | 'unlock' | 'info';
}

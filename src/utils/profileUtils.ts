import { Chess } from 'chess.js';
import { z } from 'zod';
import { LITERARY_PERSONAS } from '../data/personasData';
import { BOARD_THEMES, QUOTES } from '../data/seedData';
import type {
  AiEngineMode,
  AuthUser,
  AvatarId,
  GeneratorConfig,
  InkTransaction,
  MultiplayerMatchRecord,
  PlayerProfile,
  PlayerState,
  WebLlmModelId,
} from '../types/game';
import type { PublicPlayerBadge } from '../types/multiplayer';

export const MIN_MULTIPLAYER_REWARD_PLIES = 20;
export const MAX_LEDGER_ENTRIES = 50;
export const MAX_RECENT_MATCHES = 30;

interface LegacyGeneratorConfig {
  mode?: string;
  provider?: string;
  apiKey?: string;
  webLlmModel?: string;
  geminiApiKey?: string;
  questionCount?: number;
}

export function normalizeGeneratorConfig(raw?: LegacyGeneratorConfig): GeneratorConfig {
  const validModels: WebLlmModelId[] = [
    'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    'Llama-3.2-1B-Instruct-q4f16_1-MLC',
  ];
  const validModes: AiEngineMode[] = ['auto', 'webllm', 'gemini_api', 'semantic'];

  let mode: AiEngineMode = 'auto';
  if (raw?.mode && validModes.includes(raw.mode as AiEngineMode)) {
    mode = raw.mode as AiEngineMode;
  } else if (raw?.mode === 'offline') {
    mode = 'semantic';
  } else if (raw?.mode === 'ai') {
    mode = 'gemini_api';
  }

  const webLlmModel: WebLlmModelId =
    raw?.webLlmModel && validModels.includes(raw.webLlmModel as WebLlmModelId)
      ? (raw.webLlmModel as WebLlmModelId)
      : 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC';

  return {
    mode,
    webLlmModel,
    questionCount:
      typeof raw?.questionCount === 'number' && raw.questionCount >= 3 && raw.questionCount <= 5
        ? raw.questionCount
        : 4,
  };
}

const DEFAULT_UNLOCKED_QUOTES = QUOTES.filter((q) => q.isUnlockedByDefault).map((q) => q.id);
const DEFAULT_UNLOCKED_PERSONAS = LITERARY_PERSONAS.filter((p) => p.unlockCost === 0).map(
  (p) => p.id
);

export function getUserStorageKey(userId: string): string {
  return `gambit_and_quill_player_${userId}`;
}

export function buildInitialPlayerStateForUser(user: AuthUser): PlayerState {
  const baseProfile = createDefaultProfile(user.username);
  baseProfile.playerId = user.id;
  baseProfile.avatarId = user.avatarId;

  return {
    ink: user.isGuest ? 25 : 50,
    readChapters: [],
    masteredChapters: [],
    unlockedQuotes: DEFAULT_UNLOCKED_QUOTES,
    favoriteQuotes: [],
    unlockedThemes: ['classic-wood'],
    activeThemeId: 'classic-wood',
    unlockedPersonaIds: DEFAULT_UNLOCKED_PERSONAS,
    activePersonaId: 'aurelius',
    solvedPuzzleIds: [],
    tacticsRating: 800,
    chessStats: {
      wins: 0,
      losses: 0,
      draws: 0,
    },
    readerPreferences: {
      fontSize: 'medium',
      paperTheme: 'sepia',
    },
    customBooks: [],
    customQuotes: [],
    generatorConfig: {
      mode: 'auto',
      webLlmModel: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
      questionCount: 4,
    },
    profile: baseProfile,
  };
}

function hydrateProfileForUser(
  rawProfile: Partial<PlayerProfile> | undefined,
  user: AuthUser
): PlayerProfile {
  const fallback = createDefaultProfile(user.username);
  fallback.playerId = user.id;
  fallback.avatarId = user.avatarId;
  if (!rawProfile || typeof rawProfile !== 'object') return fallback;

  return {
    playerId: user.id,
    username:
      typeof rawProfile.username === 'string' && rawProfile.username.trim()
        ? rawProfile.username.trim()
        : user.username,
    avatarId: rawProfile.avatarId ?? user.avatarId,
    bio: typeof rawProfile.bio === 'string' ? rawProfile.bio : fallback.bio,
    createdAt: typeof rawProfile.createdAt === 'number' ? rawProfile.createdAt : fallback.createdAt,
    updatedAt: typeof rawProfile.updatedAt === 'number' ? rawProfile.updatedAt : fallback.updatedAt,
    multiplayerStats: {
      wins: rawProfile.multiplayerStats?.wins ?? 0,
      losses: rawProfile.multiplayerStats?.losses ?? 0,
      draws: rawProfile.multiplayerStats?.draws ?? 0,
      rating: rawProfile.multiplayerStats?.rating ?? 1200,
    },
    settledMatchIds: Array.isArray(rawProfile.settledMatchIds)
      ? rawProfile.settledMatchIds
      : [],
    recentMatches: Array.isArray(rawProfile.recentMatches) ? rawProfile.recentMatches : [],
    inkLedger: Array.isArray(rawProfile.inkLedger) ? rawProfile.inkLedger : [],
  };
}

export function loadUserPlayerState(user: AuthUser): PlayerState {
  const defaults = buildInitialPlayerStateForUser(user);
  const key = getUserStorageKey(user.id);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PlayerState>;

    const unlockedPersonaIds = Array.isArray(parsed.unlockedPersonaIds)
      ? Array.from(new Set([...DEFAULT_UNLOCKED_PERSONAS, ...parsed.unlockedPersonaIds]))
      : DEFAULT_UNLOCKED_PERSONAS;

    const activePersonaId =
      typeof parsed.activePersonaId === 'string' &&
      LITERARY_PERSONAS.some((p) => p.id === parsed.activePersonaId)
        ? parsed.activePersonaId
        : 'aurelius';

    return {
      ink: typeof parsed.ink === 'number' ? Math.max(0, parsed.ink) : defaults.ink,
      readChapters: Array.isArray(parsed.readChapters) ? parsed.readChapters : [],
      masteredChapters: Array.isArray(parsed.masteredChapters) ? parsed.masteredChapters : [],
      unlockedQuotes: Array.isArray(parsed.unlockedQuotes)
        ? Array.from(new Set([...DEFAULT_UNLOCKED_QUOTES, ...parsed.unlockedQuotes]))
        : DEFAULT_UNLOCKED_QUOTES,
      favoriteQuotes: Array.isArray(parsed.favoriteQuotes) ? parsed.favoriteQuotes : [],
      unlockedThemes: Array.isArray(parsed.unlockedThemes)
        ? Array.from(new Set(['classic-wood', ...parsed.unlockedThemes]))
        : ['classic-wood'],
      activeThemeId:
        typeof parsed.activeThemeId === 'string' &&
        BOARD_THEMES.some((t) => t.id === parsed.activeThemeId)
          ? parsed.activeThemeId
          : 'classic-wood',
      unlockedPersonaIds,
      activePersonaId,
      solvedPuzzleIds: Array.isArray(parsed.solvedPuzzleIds) ? parsed.solvedPuzzleIds : [],
      tacticsRating:
        typeof parsed.tacticsRating === 'number' ? parsed.tacticsRating : 800,
      chessStats: {
        wins: parsed.chessStats?.wins ?? 0,
        losses: parsed.chessStats?.losses ?? 0,
        draws: parsed.chessStats?.draws ?? 0,
      },
      readerPreferences: {
        fontSize: parsed.readerPreferences?.fontSize ?? 'medium',
        paperTheme: parsed.readerPreferences?.paperTheme ?? 'sepia',
      },
      customBooks: [],
      customQuotes: Array.isArray(parsed.customQuotes) ? parsed.customQuotes : [],
      generatorConfig: normalizeGeneratorConfig(parsed.generatorConfig as LegacyGeneratorConfig),
      profile: hydrateProfileForUser(parsed.profile, user),
    };
  } catch {
    return defaults;
  }
}

export const AVATAR_OPTIONS: { id: AvatarId; label: string }[] = [
  { id: 'quill', label: 'Golden Quill' },
  { id: 'knight', label: 'Ivory Knight' },
  { id: 'owl', label: 'Athena Owl' },
  { id: 'crown', label: 'Sovereign Crown' },
  { id: 'lantern', label: 'Watchmaker Lantern' },
  { id: 'rook', label: 'Obsidian Rook' },
];

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `gq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createDefaultProfile(username = 'Player'): PlayerProfile {
  const now = Date.now();
  return {
    playerId: generateUuid(),
    username,
    avatarId: 'quill',
    bio: 'Scholar of quiet openings and classic prose.',
    createdAt: now,
    updatedAt: now,
    multiplayerStats: {
      wins: 0,
      losses: 0,
      draws: 0,
      rating: 1200,
    },
    settledMatchIds: [],
    recentMatches: [],
    inkLedger: [],
  };
}

export function computeLiteraryTitle(masteredChaptersCount: number, totalWins: number): string {
  const score = masteredChaptersCount * 2 + totalWins;
  if (score >= 18) return 'Grand Archivist';
  if (score >= 10) return 'Master Chronicler';
  if (score >= 5) return 'Keeper of Gambits';
  if (score >= 2) return 'Studious Tactician';
  return 'Apprentice Scribe';
}

export function toPublicPlayerBadge(player: PlayerState): PublicPlayerBadge {
  const totalWins = player.chessStats.wins + player.profile.multiplayerStats.wins;
  return {
    playerId: player.profile.playerId,
    username: player.profile.username,
    avatarId: player.profile.avatarId,
    rating: player.profile.multiplayerStats.rating,
    literaryTitle: computeLiteraryTitle(player.masteredChapters.length, totalWins),
  };
}

export function appendInkTransaction(
  ledger: InkTransaction[],
  tx: Omit<InkTransaction, 'id' | 'timestamp'> & { timestamp?: number }
): InkTransaction[] {
  const entry: InkTransaction = {
    id: generateUuid(),
    timestamp: tx.timestamp ?? Date.now(),
    amount: tx.amount,
    reason: tx.reason,
    matchId: tx.matchId,
  };
  return [entry, ...ledger].slice(0, MAX_LEDGER_ENTRIES);
}

export function countPliesInPgn(pgn: string): number {
  if (!pgn.trim()) return 0;
  try {
    const sim = new Chess();
    sim.loadPgn(pgn);
    return sim.history().length;
  } catch {
    return 0;
  }
}

function computeEloDelta(
  myRating: number,
  oppRating: number,
  result: 'win' | 'loss' | 'draw'
): number {
  const expected = 1 / (1 + Math.pow(10, (oppRating - myRating) / 400));
  const actual = result === 'win' ? 1 : result === 'draw' ? 0.5 : 0;
  return Math.round(24 * (actual - expected));
}

export interface SettleMultiplayerParams {
  matchId: string;
  result: 'win' | 'loss' | 'draw';
  reason: string;
  opponentProfile: PublicPlayerBadge;
  playerColor: 'w' | 'b';
  pgn: string;
  plyCount?: number;
}

export interface SettleMultiplayerOutcome {
  nextState: PlayerState;
  inkAwarded: number;
  alreadySettled: boolean;
  tooShort: boolean;
  guestRestricted: boolean;
}

/**
 * Pure, idempotent multiplayer Ink & profile settlement.
 * Guarantees each matchId is settled at most once, restricts guest/local online Ink,
 * and enforces the <20 ply anti-farm rule.
 */
export function settleMultiplayerMatchInState(
  prevState: PlayerState,
  params: SettleMultiplayerParams,
  options?: { isGuestOrLocal?: boolean }
): SettleMultiplayerOutcome {
  if (!params.matchId || prevState.profile.settledMatchIds.includes(params.matchId)) {
    return {
      nextState: prevState,
      inkAwarded: 0,
      alreadySettled: true,
      tooShort: false,
      guestRestricted: false,
    };
  }

  const plies =
    typeof params.plyCount === 'number' ? params.plyCount : countPliesInPgn(params.pgn);
  const tooShort = plies < MIN_MULTIPLAYER_REWARD_PLIES;
  const guestRestricted = Boolean(options?.isGuestOrLocal);

  const baseReward =
    params.result === 'win' ? 15 : params.result === 'draw' ? 10 : 5;
  const inkAwarded = guestRestricted || tooShort ? 0 : baseReward;

  const now = Date.now();
  const prevMp = prevState.profile.multiplayerStats;
  const eloDelta =
    guestRestricted || tooShort
      ? 0
      : computeEloDelta(prevMp.rating, params.opponentProfile.rating, params.result);

  const matchRecord: MultiplayerMatchRecord = {
    matchId: params.matchId,
    playedAt: now,
    opponentId: params.opponentProfile.playerId,
    opponentName: params.opponentProfile.username,
    playerColor: params.playerColor,
    result: params.result,
    reason: params.reason,
    inkEarned: inkAwarded,
    pgn: params.pgn,
  };

  const resultVerb =
    params.result === 'win' ? 'Win' : params.result === 'draw' ? 'Draw' : 'Loss';
  const nextLedger =
    inkAwarded > 0
      ? appendInkTransaction(prevState.profile.inkLedger, {
          amount: inkAwarded,
          reason: `Multiplayer ${resultVerb} vs. ${params.opponentProfile.username}`,
          matchId: params.matchId,
          timestamp: now,
        })
      : prevState.profile.inkLedger;

  const nextProfile: PlayerProfile = {
    ...prevState.profile,
    updatedAt: now,
    multiplayerStats: {
      wins: prevMp.wins + (params.result === 'win' ? 1 : 0),
      losses: prevMp.losses + (params.result === 'loss' ? 1 : 0),
      draws: prevMp.draws + (params.result === 'draw' ? 1 : 0),
      rating: Math.max(100, prevMp.rating + eloDelta),
    },
    settledMatchIds: [...prevState.profile.settledMatchIds, params.matchId],
    recentMatches: [matchRecord, ...prevState.profile.recentMatches].slice(
      0,
      MAX_RECENT_MATCHES
    ),
    inkLedger: nextLedger,
  };

  const nextState: PlayerState = {
    ...prevState,
    ink: prevState.ink + inkAwarded,
    chessStats: {
      wins: prevState.chessStats.wins + (params.result === 'win' ? 1 : 0),
      losses: prevState.chessStats.losses + (params.result === 'loss' ? 1 : 0),
      draws: prevState.chessStats.draws + (params.result === 'draw' ? 1 : 0),
    },
    profile: nextProfile,
  };

  return {
    nextState,
    inkAwarded,
    alreadySettled: false,
    tooShort,
    guestRestricted,
  };
}

export interface ProfileBackupPayload {
  schemaVersion: 1;
  exportedAt: number;
  state: Omit<PlayerState, 'customBooks'>;
}

const MAX_BACKUP_ID_ARRAY = 10_000;
const ShortIdSchema = z.string().min(1).max(200);
const BoundedStringSchema = z.string().max(2_000);

const BackupQuoteSchema = z.object({
  id: ShortIdSchema,
  bookId: ShortIdSchema,
  chapterId: z.string().max(200).optional(),
  ownerUserId: z.string().max(200).optional(),
  text: BoundedStringSchema,
  author: z.string().max(200),
  bookTitle: z.string().max(300),
  tag: z.string().max(100),
  isUnlockedByDefault: z.boolean(),
  unlockTrigger: z.enum(['default', 'inline', 'quiz', 'chess']),
  chessWinsRequired: z.number().int().min(0).max(100_000).optional(),
  unlockHint: BoundedStringSchema,
  isCustom: z.boolean().optional(),
});

const BackupTransactionSchema = z.object({
  id: ShortIdSchema,
  timestamp: z.number().finite().nonnegative(),
  amount: z.number().int().min(-10_000).max(10_000),
  reason: z.string().max(300),
  matchId: z.string().max(200).optional(),
});

const BackupMatchRecordSchema = z.object({
  matchId: ShortIdSchema,
  playedAt: z.number().finite().nonnegative(),
  opponentId: z.string().max(200),
  opponentName: z.string().max(100),
  playerColor: z.enum(['w', 'b']),
  result: z.enum(['win', 'loss', 'draw']),
  reason: z.string().max(100),
  inkEarned: z.number().int().min(0).max(1_000),
  pgn: z.string().max(20_000),
});

const BackupProfileSchema = z
  .object({
    schemaVersion: z.literal(1),
    exportedAt: z.number().finite().nonnegative(),
    state: z
      .object({
        ink: z.number().finite().min(0).max(10_000_000).optional(),
        readChapters: z.array(ShortIdSchema).max(MAX_BACKUP_ID_ARRAY).optional(),
        masteredChapters: z.array(ShortIdSchema).max(MAX_BACKUP_ID_ARRAY).optional(),
        unlockedQuotes: z.array(ShortIdSchema).max(MAX_BACKUP_ID_ARRAY).optional(),
        favoriteQuotes: z.array(ShortIdSchema).max(MAX_BACKUP_ID_ARRAY).optional(),
        unlockedThemes: z.array(ShortIdSchema).max(500).optional(),
        activeThemeId: ShortIdSchema.optional(),
        unlockedPersonaIds: z.array(ShortIdSchema).max(500).optional(),
        activePersonaId: ShortIdSchema.optional(),
        solvedPuzzleIds: z.array(ShortIdSchema).max(MAX_BACKUP_ID_ARRAY).optional(),
        tacticsRating: z.number().finite().min(100).max(4000).optional(),
        chessStats: z
          .object({
            wins: z.number().int().min(0).max(1_000_000),
            losses: z.number().int().min(0).max(1_000_000),
            draws: z.number().int().min(0).max(1_000_000),
          })
          .optional(),
        readerPreferences: z
          .object({
            fontSize: z.enum(['small', 'medium', 'large']),
            paperTheme: z.enum(['light', 'sepia', 'dark']),
          })
          .optional(),
        customQuotes: z.array(BackupQuoteSchema).max(MAX_BACKUP_ID_ARRAY).optional(),
        generatorConfig: z
          .object({
            mode: z.string().max(40).optional(),
            webLlmModel: z.string().max(120).optional(),
            questionCount: z.number().int().min(1).max(10).optional(),
          })
          .strip()
          .optional(),
        profile: z
          .object({
            playerId: ShortIdSchema,
            username: z.string().min(1).max(40),
            avatarId: z.enum(['quill', 'knight', 'owl', 'crown', 'lantern', 'rook']).optional(),
            bio: BoundedStringSchema.optional(),
            createdAt: z.number().finite().nonnegative().optional(),
            updatedAt: z.number().finite().nonnegative().optional(),
            multiplayerStats: z
              .object({
                wins: z.number().int().min(0).max(1_000_000),
                losses: z.number().int().min(0).max(1_000_000),
                draws: z.number().int().min(0).max(1_000_000),
                rating: z.number().finite().min(100).max(4000),
              })
              .optional(),
            settledMatchIds: z.array(ShortIdSchema).max(MAX_BACKUP_ID_ARRAY).optional(),
            recentMatches: z.array(BackupMatchRecordSchema).max(200).optional(),
            inkLedger: z.array(BackupTransactionSchema).max(500).optional(),
          })
          .strip(),
      })
      .strip(),
  })
  .strict();

export function exportProfileBackupJson(player: PlayerState): string {
  const { customBooks: _omitBooks, ...lightweight } = player;
  void _omitBooks;

  const cleanGenConfig = { ...lightweight.generatorConfig } as Record<string, unknown>;
  delete cleanGenConfig.geminiApiKey;
  delete cleanGenConfig.apiKey;

  const sanitizedState: Omit<PlayerState, 'customBooks'> = {
    ...lightweight,
    generatorConfig: normalizeGeneratorConfig(cleanGenConfig as LegacyGeneratorConfig),
  };

  const payload: ProfileBackupPayload = {
    schemaVersion: 1,
    exportedAt: Date.now(),
    state: sanitizedState,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndMergeProfileBackup(
  rawJson: string,
  current: PlayerState,
  options?: { isCloudAccount?: boolean }
): PlayerState {
  if (typeof rawJson !== 'string' || rawJson.length > 2_000_000) {
    throw new Error('Invalid backup file: file size exceeds 2 MB limit.');
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid backup file: could not parse JSON.');
  }

  const validation = BackupProfileSchema.safeParse(parsedRaw);
  if (!validation.success) {
    throw new Error('Invalid backup file: malformed or unsupported profile schema.');
  }

  const incoming = validation.data.state;
  const inProf = incoming.profile;

  // Reading progress & display match log (safe to union-merge)
  const mergedReadChapters = Array.from(
    new Set([...current.readChapters, ...(incoming.readChapters ?? [])])
  );
  const mergedMasteredChapters = Array.from(
    new Set([...current.masteredChapters, ...(incoming.masteredChapters ?? [])])
  );
  const mergedUnlockedQuotes = Array.from(
    new Set([...current.unlockedQuotes, ...(incoming.unlockedQuotes ?? [])])
  );
  const mergedFavoriteQuotes = Array.from(
    new Set([...current.favoriteQuotes, ...(incoming.favoriteQuotes ?? [])])
  );

  const customQuotesMap = new Map(current.customQuotes.map((q) => [q.id, q]));
  for (const q of incoming.customQuotes ?? []) {
    if (!customQuotesMap.has(q.id)) {
      customQuotesMap.set(q.id, { ...q, isCustom: true });
    }
  }
  const mergedCustomQuotes = Array.from(customQuotesMap.values());

  const mergedMatchesMap = new Map<string, MultiplayerMatchRecord>();
  for (const m of [...(inProf.recentMatches ?? []), ...current.profile.recentMatches]) {
    if (m?.matchId && !mergedMatchesMap.has(m.matchId)) {
      mergedMatchesMap.set(m.matchId, m);
    }
  }
  const mergedRecentMatches = Array.from(mergedMatchesMap.values())
    .sort((a, b) => b.playedAt - a.playedAt)
    .slice(0, MAX_RECENT_MATCHES);

  const isFreshLocalProfile =
    !options?.isCloudAccount &&
    current.profile.inkLedger.length === 0 &&
    !current.profile.restoredFromBackup;

  // For cloud users or existing local profiles: NEVER accept Ink, unlocks, stats, or ratings from a backup file.
  if (!isFreshLocalProfile) {
    return {
      ...current,
      readChapters: mergedReadChapters,
      masteredChapters: mergedMasteredChapters,
      unlockedQuotes: mergedUnlockedQuotes,
      favoriteQuotes: mergedFavoriteQuotes,
      customQuotes: mergedCustomQuotes,
      readerPreferences: incoming.readerPreferences ?? current.readerPreferences,
      profile: {
        ...current.profile,
        updatedAt: Date.now(),
        recentMatches: mergedRecentMatches,
      },
    };
  }

  // Fresh guest / local profile only: full restore replaces initial state once and sets restoredFromBackup: true.
  const validIncomingThemes = (incoming.unlockedThemes ?? []).filter((t) =>
    BOARD_THEMES.some((bt) => bt.id === t)
  );
  const restoredThemes = Array.from(new Set(['classic-wood', ...validIncomingThemes]));
  const restoredActiveTheme =
    incoming.activeThemeId && restoredThemes.includes(incoming.activeThemeId)
      ? incoming.activeThemeId
      : current.activeThemeId;

  const validIncomingPersonas = (incoming.unlockedPersonaIds ?? []).filter((pid) =>
    LITERARY_PERSONAS.some((p) => p.id === pid)
  );
  const restoredPersonas = Array.from(
    new Set([...DEFAULT_UNLOCKED_PERSONAS, ...validIncomingPersonas])
  );
  const restoredActivePersona =
    incoming.activePersonaId && restoredPersonas.includes(incoming.activePersonaId)
      ? incoming.activePersonaId
      : current.activePersonaId;

  const incomingLedger = (inProf.inkLedger ?? [])
    .slice()
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, MAX_LEDGER_ENTRIES);

  return {
    ...current,
    ink: typeof incoming.ink === 'number' ? Math.max(0, Math.round(incoming.ink)) : current.ink,
    readChapters: mergedReadChapters,
    masteredChapters: mergedMasteredChapters,
    unlockedQuotes: mergedUnlockedQuotes,
    favoriteQuotes: mergedFavoriteQuotes,
    customQuotes: mergedCustomQuotes,
    unlockedThemes: restoredThemes,
    activeThemeId: restoredActiveTheme,
    unlockedPersonaIds: restoredPersonas,
    activePersonaId: restoredActivePersona,
    solvedPuzzleIds: Array.from(new Set(incoming.solvedPuzzleIds ?? [])),
    tacticsRating:
      typeof incoming.tacticsRating === 'number' ? Math.round(incoming.tacticsRating) : 800,
    chessStats: incoming.chessStats ?? current.chessStats,
    readerPreferences: incoming.readerPreferences ?? current.readerPreferences,
    profile: {
      ...current.profile,
      username: inProf.username,
      avatarId: inProf.avatarId ?? current.profile.avatarId,
      bio: inProf.bio ?? current.profile.bio,
      updatedAt: Date.now(),
      multiplayerStats: inProf.multiplayerStats ?? current.profile.multiplayerStats,
      settledMatchIds: Array.from(new Set(inProf.settledMatchIds ?? [])),
      recentMatches: mergedRecentMatches,
      inkLedger: incomingLedger,
      restoredFromBackup: true,
    },
  };
}

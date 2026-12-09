import { Chess } from 'chess.js';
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

export const MIN_MULTIPLAYER_REWARD_PLIES = 4;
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
    geminiApiKey: raw?.geminiApiKey ?? raw?.apiKey ?? '',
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
      geminiApiKey: '',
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
}

/**
 * Pure, idempotent multiplayer Ink & profile settlement.
 * Guarantees each matchId is settled at most once and enforces the <4 ply anti-farm rule.
 */
export function settleMultiplayerMatchInState(
  prevState: PlayerState,
  params: SettleMultiplayerParams
): SettleMultiplayerOutcome {
  if (!params.matchId || prevState.profile.settledMatchIds.includes(params.matchId)) {
    return {
      nextState: prevState,
      inkAwarded: 0,
      alreadySettled: true,
      tooShort: false,
    };
  }

  const plies =
    typeof params.plyCount === 'number' ? params.plyCount : countPliesInPgn(params.pgn);
  const tooShort = plies < MIN_MULTIPLAYER_REWARD_PLIES;

  const baseReward =
    params.result === 'win' ? 15 : params.result === 'draw' ? 10 : 5;
  const inkAwarded = tooShort ? 0 : baseReward;

  const now = Date.now();
  const prevMp = prevState.profile.multiplayerStats;
  const eloDelta = tooShort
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
  };
}

export interface ProfileBackupPayload {
  schemaVersion: 1;
  exportedAt: number;
  state: Omit<PlayerState, 'customBooks'>;
}

export function exportProfileBackupJson(player: PlayerState): string {
  const { customBooks: _omitBooks, ...lightweight } = player;
  void _omitBooks;
  const payload: ProfileBackupPayload = {
    schemaVersion: 1,
    exportedAt: Date.now(),
    state: lightweight,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndMergeProfileBackup(
  rawJson: string,
  current: PlayerState
): PlayerState {
  let parsed: Partial<ProfileBackupPayload>;
  try {
    parsed = JSON.parse(rawJson) as Partial<ProfileBackupPayload>;
  } catch {
    throw new Error('Invalid backup file: could not parse JSON.');
  }

  if (parsed.schemaVersion !== 1 || !parsed.state || !parsed.state.profile) {
    throw new Error('Invalid backup file: missing Gambit & Quill profile data.');
  }

  const incoming = parsed.state;
  const inProf = incoming.profile;
  if (typeof inProf.playerId !== 'string' || typeof inProf.username !== 'string') {
    throw new Error('Invalid backup file: malformed player profile.');
  }

  const mergedSettled = Array.from(
    new Set([...current.profile.settledMatchIds, ...(inProf.settledMatchIds ?? [])])
  );

  const mergedMatchesMap = new Map<string, MultiplayerMatchRecord>();
  for (const m of [...(inProf.recentMatches ?? []), ...current.profile.recentMatches]) {
    if (m?.matchId && !mergedMatchesMap.has(m.matchId)) {
      mergedMatchesMap.set(m.matchId, m);
    }
  }
  const mergedMatches = Array.from(mergedMatchesMap.values())
    .sort((a, b) => b.playedAt - a.playedAt)
    .slice(0, MAX_RECENT_MATCHES);

  const mergedLedgerMap = new Map<string, InkTransaction>();
  for (const tx of [...(inProf.inkLedger ?? []), ...current.profile.inkLedger]) {
    if (tx?.id && !mergedLedgerMap.has(tx.id)) {
      mergedLedgerMap.set(tx.id, tx);
    }
  }
  const mergedLedger = Array.from(mergedLedgerMap.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, MAX_LEDGER_ENTRIES);

  return {
    ...current,
    ink: Math.max(current.ink, typeof incoming.ink === 'number' ? incoming.ink : 0),
    readChapters: Array.from(
      new Set([...current.readChapters, ...(incoming.readChapters ?? [])])
    ),
    masteredChapters: Array.from(
      new Set([...current.masteredChapters, ...(incoming.masteredChapters ?? [])])
    ),
    unlockedQuotes: Array.from(
      new Set([...current.unlockedQuotes, ...(incoming.unlockedQuotes ?? [])])
    ),
    favoriteQuotes: Array.from(
      new Set([...current.favoriteQuotes, ...(incoming.favoriteQuotes ?? [])])
    ),
    unlockedThemes: Array.from(
      new Set([...current.unlockedThemes, ...(incoming.unlockedThemes ?? [])])
    ),
    activeThemeId: incoming.activeThemeId || current.activeThemeId,
    unlockedPersonaIds: Array.from(
      new Set([...current.unlockedPersonaIds, ...(incoming.unlockedPersonaIds ?? [])])
    ),
    activePersonaId: incoming.activePersonaId || current.activePersonaId,
    solvedPuzzleIds: Array.from(
      new Set([...current.solvedPuzzleIds, ...(incoming.solvedPuzzleIds ?? [])])
    ),
    tacticsRating: Math.max(
      current.tacticsRating,
      typeof incoming.tacticsRating === 'number' ? incoming.tacticsRating : 800
    ),
    chessStats: {
      wins: Math.max(current.chessStats.wins, incoming.chessStats?.wins ?? 0),
      losses: Math.max(current.chessStats.losses, incoming.chessStats?.losses ?? 0),
      draws: Math.max(current.chessStats.draws, incoming.chessStats?.draws ?? 0),
    },
    profile: {
      ...inProf,
      updatedAt: Date.now(),
      multiplayerStats: {
        wins: Math.max(
          current.profile.multiplayerStats.wins,
          inProf.multiplayerStats?.wins ?? 0
        ),
        losses: Math.max(
          current.profile.multiplayerStats.losses,
          inProf.multiplayerStats?.losses ?? 0
        ),
        draws: Math.max(
          current.profile.multiplayerStats.draws,
          inProf.multiplayerStats?.draws ?? 0
        ),
        rating: inProf.multiplayerStats?.rating ?? current.profile.multiplayerStats.rating,
      },
      settledMatchIds: mergedSettled,
      recentMatches: mergedMatches,
      inkLedger: mergedLedger,
    },
  };
}

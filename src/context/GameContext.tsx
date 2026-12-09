import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LITERARY_PERSONAS } from '../data/personasData';
import { AI_DIFFICULTIES, BOARD_THEMES, BOOKS, QUOTES } from '../data/seedData';
import { supabase } from '../lib/supabaseClient';
import { parseJoinRoomCode } from '../multiplayer/peerTransport';
import type {
  AIDifficulty,
  AuthUser,
  AvatarId,
  Book,
  GeneratorConfig,
  NavTab,
  PlayerProfile,
  PlayerState,
  QuizQuestion,
  Quote,
  ReaderFontSize,
  ReaderPaperTheme,
  ToastNotification,
} from '../types/game';
import { isChapterEligibleForInk } from '../utils/bookParser';
import {
  clearCustomBooksForUser,
  deleteCustomBookForUser,
  getCustomBooksForUser,
  getLegacyUntaggedBooks,
  saveCustomBookForUser,
} from '../utils/bookStorage';
import {
  generateAIChapterAssets,
  generateOfflineChapterAssets,
  splitSentences,
  stripInlineQuoteMarkers,
} from '../utils/contentGenerator';
import {
  appendInkTransaction,
  buildInitialPlayerStateForUser,
  getUserStorageKey,
  loadUserPlayerState,
  parseAndMergeProfileBackup,
  settleMultiplayerMatchInState,
  toPublicPlayerBadge,
  type SettleMultiplayerParams,
} from '../utils/profileUtils';
import { useAuth } from './useAuth';
import { GameContext, type GameContextValue } from './useGame';

const LEGACY_STORAGE_KEY = 'gambit_and_quill_player_v1';

function getInitialDeepLinkRoomCode(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('join') ?? params.get('room') ?? '';
  return parseJoinRoomCode(raw);
}

function persistUserLightweight(userId: string, state: PlayerState) {
  try {
    const payload: PlayerState = { ...state, customBooks: [] };
    localStorage.setItem(getUserStorageKey(userId), JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}

export function GameProvider({
  user,
  children,
}: {
  user: AuthUser;
  children: React.ReactNode;
}) {
  const { syncAuthIdentity } = useAuth();
  const [playerCore, setPlayerCore] = useState<PlayerState>(() => loadUserPlayerState(user));
  const playerCoreRef = useRef<PlayerState>(playerCore);
  const [customBooks, setCustomBooks] = useState<Book[]>([]);
  const [pendingJoinRoomCode, setPendingJoinRoomCode] = useState<string>(
    getInitialDeepLinkRoomCode
  );
  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    getInitialDeepLinkRoomCode().length === 6 ? 'chess' : 'sanctuary'
  );
  const [selectedBookId, setSelectedBookId] = useState<string | null>(BOOKS[0].id);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(BOOKS[0].chapters[0].id);
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);
  const [hasLegacyGuestData, setHasLegacyGuestData] = useState<boolean>(() => {
    if (user.isGuest) return false;
    try {
      return Boolean(localStorage.getItem(LEGACY_STORAGE_KEY));
    } catch {
      return false;
    }
  });
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const cloudSyncTimerRef = useRef<number | null>(null);

  const updatePlayerCore = useCallback(
    (updater: (prev: PlayerState) => PlayerState, flushImmediately = false) => {
      setPlayerCore((prev) => {
        const next = updater(prev);
        playerCoreRef.current = next;
        if (flushImmediately) {
          persistUserLightweight(user.id, next);
        }
        return next;
      });
    },
    [user.id]
  );

  const clearPendingJoinRoomCode = useCallback(() => {
    setPendingJoinRoomCode('');
  }, []);

  const player = useMemo<PlayerState>(
    () => ({
      ...playerCore,
      customBooks,
    }),
    [playerCore, customBooks]
  );

  const publicBadge = useMemo(() => toPublicPlayerBadge(player), [player]);
  const allBooks = useMemo(() => [...BOOKS, ...customBooks], [customBooks]);
  const allQuotes = useMemo(
    () => [...QUOTES, ...playerCore.customQuotes],
    [playerCore.customQuotes]
  );

  // Hydrate user-scoped books from IndexedDB (+ Supabase profile/books when configured)
  useEffect(() => {
    let active = true;
    async function hydrateUserAssets() {
      try {
        const storedBooks = await getCustomBooksForUser(user.id);
        if (active) {
          setCustomBooks(storedBooks);
        }
      } catch {
        // Ignore IDB errors
      }

      if (supabase && !user.isGuest) {
        try {
          const { data: profRow } = await supabase
            .from('player_profiles')
            .select('*')
            .eq('user_id', user.id)
            .maybeSingle();

          if (profRow && active) {
            updatePlayerCore(
              (prev) => ({
                ...prev,
                ink: Math.max(prev.ink, Number(profRow.ink ?? prev.ink)),
                tacticsRating: Math.max(
                  prev.tacticsRating,
                  Number(profRow.puzzle_rating ?? prev.tacticsRating)
                ),
                readChapters: Array.from(
                  new Set([
                    ...prev.readChapters,
                    ...((profRow.read_chapters as string[]) ?? []),
                  ])
                ),
                masteredChapters: Array.from(
                  new Set([
                    ...prev.masteredChapters,
                    ...((profRow.mastered_chapters as string[]) ?? []),
                  ])
                ),
                unlockedQuotes: Array.from(
                  new Set([
                    ...prev.unlockedQuotes,
                    ...((profRow.unlocked_quotes as string[]) ?? []),
                  ])
                ),
                unlockedThemes: Array.from(
                  new Set([
                    ...prev.unlockedThemes,
                    ...((profRow.unlocked_themes as string[]) ?? []),
                  ])
                ),
                activeThemeId:
                  typeof profRow.active_theme === 'string' &&
                  BOARD_THEMES.some((t) => t.id === profRow.active_theme)
                    ? profRow.active_theme
                    : prev.activeThemeId,
                unlockedPersonaIds: Array.from(
                  new Set([
                    ...prev.unlockedPersonaIds,
                    ...((profRow.unlocked_personas as string[]) ?? []),
                  ])
                ),
                profile: {
                  ...prev.profile,
                  username:
                    typeof profRow.username === 'string' && profRow.username
                      ? profRow.username
                      : prev.profile.username,
                  avatarId: (profRow.avatar_id as AvatarId) ?? prev.profile.avatarId,
                  bio: typeof profRow.bio === 'string' ? profRow.bio : prev.profile.bio,
                  multiplayerStats: {
                    wins: Math.max(prev.profile.multiplayerStats.wins, Number(profRow.wins ?? 0)),
                    losses: Math.max(
                      prev.profile.multiplayerStats.losses,
                      Number(profRow.losses ?? 0)
                    ),
                    draws: Math.max(
                      prev.profile.multiplayerStats.draws,
                      Number(profRow.draws ?? 0)
                    ),
                    rating: Number(profRow.chess_rating ?? prev.profile.multiplayerStats.rating),
                  },
                  settledMatchIds: Array.from(
                    new Set([
                      ...prev.profile.settledMatchIds,
                      ...((profRow.settled_match_ids as string[]) ?? []),
                    ])
                  ),
                },
              }),
              true
            );
          }

          const { data: quoteRows } = await supabase
            .from('user_quotes')
            .select('*')
            .eq('user_id', user.id);

          if (Array.isArray(quoteRows) && quoteRows.length > 0 && active) {
            const cloudQuotes: Quote[] = quoteRows.map((qr) => ({
              id: String(qr.id),
              bookId: String(qr.book_id),
              chapterId: String(qr.chapter_id),
              ownerUserId: user.id,
              bookTitle: String(qr.book_title),
              author: String(qr.author),
              text: String(qr.text),
              tag: String(qr.category ?? 'Custom'),
              isUnlockedByDefault: false,
              unlockTrigger: 'inline',
              unlockHint: `Discovered in ${String(qr.book_title)}`,
              isCustom: true,
            }));
            updatePlayerCore((prev) => {
              const existingIds = new Set(prev.customQuotes.map((q) => q.id));
              const merged = [
                ...prev.customQuotes,
                ...cloudQuotes.filter((q) => !existingIds.has(q.id)),
              ];
              return { ...prev, customQuotes: merged };
            });
          }
        } catch {
          // Offline fallback: local user-scoped state already loaded
        }
      }
    }
    void hydrateUserAssets();
    return () => {
      active = false;
    };
  }, [updatePlayerCore, user.id, user.isGuest]);

  // Persist user-scoped lightweight state to localStorage + debounced (800ms) Supabase sync
  useEffect(() => {
    playerCoreRef.current = playerCore;
    persistUserLightweight(user.id, playerCore);

    if (!supabase || user.isGuest) return;
    const sbClient = supabase;

    if (cloudSyncTimerRef.current !== null) {
      window.clearTimeout(cloudSyncTimerRef.current);
    }

    cloudSyncTimerRef.current = window.setTimeout(() => {
      void sbClient
        .from('player_profiles')
        .upsert({
          user_id: user.id,
          username: playerCore.profile.username,
          avatar_id: playerCore.profile.avatarId,
          bio: playerCore.profile.bio,
          ink: playerCore.ink,
          chess_rating: playerCore.profile.multiplayerStats.rating,
          puzzle_rating: playerCore.tacticsRating,
          wins: playerCore.profile.multiplayerStats.wins,
          losses: playerCore.profile.multiplayerStats.losses,
          draws: playerCore.profile.multiplayerStats.draws,
          read_chapters: playerCore.readChapters,
          mastered_chapters: playerCore.masteredChapters,
          unlocked_quotes: playerCore.unlockedQuotes,
          unlocked_themes: playerCore.unlockedThemes,
          active_theme: playerCore.activeThemeId,
          unlocked_personas: playerCore.unlockedPersonaIds,
          settled_match_ids: playerCore.profile.settledMatchIds,
          updated_at: new Date().toISOString(),
        })
        .then(() => undefined, () => undefined);
    }, 800);

    return () => {
      if (cloudSyncTimerRef.current !== null) {
        window.clearTimeout(cloudSyncTimerRef.current);
      }
    };
  }, [playerCore, user.id, user.isGuest]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (message: string, variant: ToastNotification['variant'] = 'info', inkDelta?: number) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant, inkDelta }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const importLegacyGuestData = useCallback(async () => {
    try {
      const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PlayerState>;
        updatePlayerCore(
          (prev) => ({
            ...prev,
            ink: prev.ink + (typeof parsed.ink === 'number' ? parsed.ink : 0),
            readChapters: Array.from(
              new Set([...prev.readChapters, ...(parsed.readChapters ?? [])])
            ),
            masteredChapters: Array.from(
              new Set([...prev.masteredChapters, ...(parsed.masteredChapters ?? [])])
            ),
            unlockedQuotes: Array.from(
              new Set([...prev.unlockedQuotes, ...(parsed.unlockedQuotes ?? [])])
            ),
            unlockedThemes: Array.from(
              new Set([...prev.unlockedThemes, ...(parsed.unlockedThemes ?? [])])
            ),
            customQuotes: [
              ...prev.customQuotes,
              ...((parsed.customQuotes ?? []).map((q) => ({ ...q, ownerUserId: user.id }))),
            ],
          }),
          true
        );
      }

      const untagged = await getLegacyUntaggedBooks();
      for (const b of untagged) {
        await saveCustomBookForUser(b, user.id);
      }
      const updated = await getCustomBooksForUser(user.id);
      setCustomBooks(updated);

      localStorage.removeItem(LEGACY_STORAGE_KEY);
      setHasLegacyGuestData(false);
      pushToast('Previous guest progress & books imported into your account!', 'unlock');
    } catch {
      pushToast('Could not migrate previous guest data.', 'info');
    }
  }, [pushToast, updatePlayerCore, user.id]);

  const openBookChapter = useCallback(
    (bookId: string, chapterId?: string) => {
      const book = allBooks.find((b) => b.id === bookId) ?? BOOKS[0];
      setSelectedBookId(book.id);
      if (chapterId && book.chapters.some((c) => c.id === chapterId)) {
        setSelectedChapterId(chapterId);
      } else {
        setSelectedChapterId(book.chapters[0]?.id ?? null);
      }
      setActiveTab('library');
    },
    [allBooks]
  );

  const markChapterRead = useCallback(
    (chapterId: string): boolean => {
      if (playerCoreRef.current.readChapters.includes(chapterId)) {
        return false;
      }
      const chapter = allBooks.flatMap((b) => b.chapters).find((c) => c.id === chapterId);
      const eligible = isChapterEligibleForInk(chapter);
      const inkDelta = eligible ? 10 : 0;

      updatePlayerCore((prev) => {
        if (prev.readChapters.includes(chapterId)) return prev;
        return {
          ...prev,
          ink: prev.ink + inkDelta,
          readChapters: [...prev.readChapters, chapterId],
          profile: {
            ...prev.profile,
            inkLedger:
              inkDelta > 0
                ? appendInkTransaction(prev.profile.inkLedger, {
                    amount: inkDelta,
                    reason: `Read "${chapter?.title ?? 'Chapter'}"`,
                  })
                : prev.profile.inkLedger,
          },
        };
      });

      if (eligible) {
        pushToast('Chapter marked as Read!', 'earn', 10);
      } else {
        pushToast('Short Excerpt (<150 words) — Practice Mode (0 Ink)', 'info');
      }
      return true;
    },
    [allBooks, pushToast, updatePlayerCore]
  );

  const completeChapterQuiz = useCallback(
    (
      chapterId: string,
      bookId: string,
      scorePercent: number,
      bonusOptions?: {
        streakBonusInk?: number;
        wagerDeltaInk?: number;
      }
    ) => {
      const passed = scorePercent >= 70;
      const cur = playerCoreRef.current;
      const chapter = allBooks.flatMap((b) => b.chapters).find((c) => c.id === chapterId);
      const eligible = isChapterEligibleForInk(chapter);
      const rawStreakBonus = Math.max(0, bonusOptions?.streakBonusInk ?? 0);
      const rawWagerDelta = bonusOptions?.wagerDeltaInk ?? 0;

      if (!passed) {
        if (eligible && rawWagerDelta !== 0) {
          updatePlayerCore((prev) => {
            const nextInk = Math.max(0, prev.ink + rawWagerDelta);
            const actualDelta = nextInk - prev.ink;
            return {
              ...prev,
              ink: nextInk,
              profile: {
                ...prev.profile,
                inkLedger:
                  actualDelta !== 0
                    ? appendInkTransaction(prev.profile.inkLedger, {
                        amount: actualDelta,
                        reason: `Quiz Wager Settled: "${chapter?.title ?? 'Chapter'}"`,
                      })
                    : prev.profile.inkLedger,
              },
            };
          });
          if (rawWagerDelta < 0) {
            pushToast(`Quiz wager lost (${rawWagerDelta} Ink)`, 'info');
          }
        }
        return {
          passed: false,
          newlyMastered: false,
          inkEarned: eligible ? rawWagerDelta : 0,
        };
      }

      const alreadyMastered = cur.masteredChapters.includes(chapterId);
      const alreadyRead = cur.readChapters.includes(chapterId);

      const candidateQuote = allQuotes.find(
        (q) =>
          q.bookId === bookId &&
          q.unlockTrigger === 'quiz' &&
          ((chapter?.featuredQuoteIds.includes(q.id) ?? false) ||
            !cur.unlockedQuotes.includes(q.id))
      );

      let unlockedQuoteId: string | undefined;
      if (candidateQuote && !cur.unlockedQuotes.includes(candidateQuote.id)) {
        unlockedQuoteId = candidateQuote.id;
      } else {
        const fallbackQuote = allQuotes.find(
          (q) =>
            q.bookId === bookId &&
            q.unlockTrigger === 'quiz' &&
            !cur.unlockedQuotes.includes(q.id)
        );
        if (fallbackQuote) unlockedQuoteId = fallbackQuote.id;
      }

      const inkEarned = eligible
        ? (alreadyMastered ? 0 : 25 + rawStreakBonus) +
          (alreadyRead ? 0 : 10) +
          rawWagerDelta
        : 0;

      updatePlayerCore((prev) => {
        const nextRead = prev.readChapters.includes(chapterId)
          ? prev.readChapters
          : [...prev.readChapters, chapterId];
        const nextMastered = prev.masteredChapters.includes(chapterId)
          ? prev.masteredChapters
          : [...prev.masteredChapters, chapterId];
        const nextQuotes =
          unlockedQuoteId && !prev.unlockedQuotes.includes(unlockedQuoteId)
            ? [...prev.unlockedQuotes, unlockedQuoteId]
            : prev.unlockedQuotes;

        const targetDelta = eligible
          ? (prev.masteredChapters.includes(chapterId) ? 0 : 25 + rawStreakBonus) +
            (prev.readChapters.includes(chapterId) ? 0 : 10) +
            rawWagerDelta
          : 0;

        const nextInk = Math.max(0, prev.ink + targetDelta);
        const actualInkDelta = nextInk - prev.ink;

        return {
          ...prev,
          ink: nextInk,
          readChapters: nextRead,
          masteredChapters: nextMastered,
          unlockedQuotes: nextQuotes,
          profile: {
            ...prev.profile,
            inkLedger:
              actualInkDelta !== 0
                ? appendInkTransaction(prev.profile.inkLedger, {
                    amount: actualInkDelta,
                    reason:
                      rawStreakBonus > 0
                        ? `Mastered Quiz (Streak Bonus): "${chapter?.title ?? 'Chapter'}"`
                        : `Mastered Quiz: "${chapter?.title ?? 'Chapter'}"`,
                  })
                : prev.profile.inkLedger,
          },
        };
      });

      if (!alreadyMastered) {
        if (!eligible) {
          pushToast(
            unlockedQuoteId
              ? 'Practice Quiz Passed (<150 words) & Quote Unlocked!'
              : 'Practice Quiz Passed (<150 words — 0 Ink)',
            'info'
          );
        } else {
          pushToast(
            unlockedQuoteId ? 'Chapter Mastered & Quote Unlocked!' : 'Chapter Mastered!',
            'earn',
            inkEarned
          );
        }
      } else if (eligible && rawWagerDelta !== 0) {
        pushToast(
          rawWagerDelta > 0 ? 'Confident Wager Won!' : `Confident Wager Lost (${rawWagerDelta} Ink)`,
          rawWagerDelta > 0 ? 'earn' : 'info',
          rawWagerDelta > 0 ? rawWagerDelta : undefined
        );
      }

      return {
        passed: true,
        newlyMastered: !alreadyMastered,
        inkEarned,
        unlockedQuoteId,
        isShortExcerpt: !eligible,
      };
    },
    [allBooks, allQuotes, pushToast, updatePlayerCore]
  );

  const unlockQuote = useCallback(
    (quoteId: string, customMessage?: string): boolean => {
      if (playerCoreRef.current.unlockedQuotes.includes(quoteId)) return false;
      const quote = allQuotes.find((q) => q.id === quoteId);
      if (!quote) return false;
      updatePlayerCore((prev) => {
        if (prev.unlockedQuotes.includes(quoteId)) return prev;
        return {
          ...prev,
          unlockedQuotes: [...prev.unlockedQuotes, quoteId],
        };
      });
      pushToast(customMessage ?? `Quote saved to Vault: "${quote.tag}"`, 'unlock');
      return true;
    },
    [allQuotes, pushToast, updatePlayerCore]
  );

  const toggleFavoriteQuote = useCallback(
    (quoteId: string) => {
      updatePlayerCore((prev) => {
        const exists = prev.favoriteQuotes.includes(quoteId);
        return {
          ...prev,
          favoriteQuotes: exists
            ? prev.favoriteQuotes.filter((id) => id !== quoteId)
            : [...prev.favoriteQuotes, quoteId],
        };
      });
    },
    [updatePlayerCore]
  );

  const spendInk = useCallback(
    (amount: number, reason: string): boolean => {
      if (playerCoreRef.current.ink < amount) {
        pushToast(
          `Need ${amount} Ink for ${reason}. Read chapters, solve puzzles, or win matches!`,
          'info'
        );
        return false;
      }
      updatePlayerCore((prev) => ({
        ...prev,
        ink: Math.max(0, prev.ink - amount),
        profile: {
          ...prev.profile,
          inkLedger: appendInkTransaction(prev.profile.inkLedger, {
            amount: -amount,
            reason,
          }),
        },
      }));
      pushToast(reason, 'spend', -amount);
      return true;
    },
    [pushToast, updatePlayerCore]
  );

  const unlockAndSelectTheme = useCallback(
    (themeId: string): boolean => {
      const theme = BOARD_THEMES.find((t) => t.id === themeId);
      if (!theme) return false;
      const cur = playerCoreRef.current;
      if (cur.unlockedThemes.includes(themeId)) {
        updatePlayerCore((prev) => ({ ...prev, activeThemeId: themeId }));
        return true;
      }
      if (cur.ink < theme.cost) {
        pushToast(`You need ${theme.cost} Ink to unlock ${theme.name}.`, 'info');
        return false;
      }
      updatePlayerCore((prev) => ({
        ...prev,
        ink: prev.ink - theme.cost,
        unlockedThemes: [...prev.unlockedThemes, themeId],
        activeThemeId: themeId,
        profile: {
          ...prev.profile,
          inkLedger: appendInkTransaction(prev.profile.inkLedger, {
            amount: -theme.cost,
            reason: `Unlocked Board Theme: ${theme.name}`,
          }),
        },
      }));
      pushToast(`Unlocked ${theme.name} theme!`, 'spend', -theme.cost);
      return true;
    },
    [pushToast, updatePlayerCore]
  );

  const setActiveTheme = useCallback(
    (themeId: string) => {
      if (!playerCoreRef.current.unlockedThemes.includes(themeId)) return;
      updatePlayerCore((prev) => ({ ...prev, activeThemeId: themeId }));
    },
    [updatePlayerCore]
  );

  const unlockAndSelectPersona = useCallback(
    (personaId: string): boolean => {
      const persona = LITERARY_PERSONAS.find((p) => p.id === personaId);
      if (!persona) return false;
      const cur = playerCoreRef.current;
      if (cur.unlockedPersonaIds.includes(personaId)) {
        updatePlayerCore((prev) => ({ ...prev, activePersonaId: personaId }));
        return true;
      }
      if (cur.ink < persona.unlockCost) {
        pushToast(`You need ${persona.unlockCost} Ink to unlock ${persona.name}.`, 'info');
        return false;
      }
      updatePlayerCore((prev) => ({
        ...prev,
        ink: prev.ink - persona.unlockCost,
        unlockedPersonaIds: [...prev.unlockedPersonaIds, personaId],
        activePersonaId: personaId,
        profile: {
          ...prev.profile,
          inkLedger: appendInkTransaction(prev.profile.inkLedger, {
            amount: -persona.unlockCost,
            reason: `Unlocked Opponent: ${persona.name}`,
          }),
        },
      }));
      pushToast(`Unlocked opponent: ${persona.name}!`, 'spend', -persona.unlockCost);
      return true;
    },
    [pushToast, updatePlayerCore]
  );

  const recordChessResult = useCallback(
    (
      outcome: 'win' | 'loss' | 'draw',
      mode: 'ai' | 'pass-and-play',
      personaOrDiff: string | AIDifficulty = 'aurelius'
    ) => {
      const persona = LITERARY_PERSONAS.find((p) => p.id === personaOrDiff);
      const diffConfig = AI_DIFFICULTIES.find((d) => d.id === personaOrDiff);
      const rewardInk = persona?.rewardInk ?? diffConfig?.rewardInk ?? 15;
      const opponentLabel = persona?.name ?? diffConfig?.name ?? 'AI';

      const cur = playerCoreRef.current;
      const inkEarned = mode === 'ai' && outcome === 'win' ? rewardInk : 0;
      const nextWins = cur.chessStats.wins + (outcome === 'win' ? 1 : 0);

      const newlyUnlockedQuotes =
        mode === 'ai' && outcome === 'win'
          ? allQuotes
              .filter(
                (q) =>
                  q.unlockTrigger === 'chess' &&
                  (q.chessWinsRequired ?? 999) <= nextWins &&
                  !cur.unlockedQuotes.includes(q.id)
              )
              .map((q) => q.id)
          : [];

      updatePlayerCore((prev) => ({
        ...prev,
        ink: prev.ink + inkEarned,
        unlockedQuotes:
          newlyUnlockedQuotes.length > 0
            ? Array.from(new Set([...prev.unlockedQuotes, ...newlyUnlockedQuotes]))
            : prev.unlockedQuotes,
        chessStats: {
          wins: prev.chessStats.wins + (outcome === 'win' ? 1 : 0),
          losses: prev.chessStats.losses + (outcome === 'loss' ? 1 : 0),
          draws: prev.chessStats.draws + (outcome === 'draw' ? 1 : 0),
        },
        profile: {
          ...prev.profile,
          inkLedger:
            inkEarned > 0
              ? appendInkTransaction(prev.profile.inkLedger, {
                  amount: inkEarned,
                  reason: `Chess Victory vs. ${opponentLabel}`,
                })
              : prev.profile.inkLedger,
        },
      }));

      if (inkEarned > 0) {
        pushToast(
          newlyUnlockedQuotes.length > 0
            ? `Victory vs. ${opponentLabel}! Quote Unlocked!`
            : `Victory vs. ${opponentLabel}!`,
          'earn',
          inkEarned
        );
      }

      return { inkEarned, unlockedQuoteIds: newlyUnlockedQuotes };
    },
    [allQuotes, pushToast, updatePlayerCore]
  );

  const settleMultiplayerMatch = useCallback(
    (params: SettleMultiplayerParams): number => {
      const outcome = settleMultiplayerMatchInState(playerCoreRef.current, params);
      if (outcome.alreadySettled) {
        return 0;
      }

      playerCoreRef.current = outcome.nextState;
      setPlayerCore(outcome.nextState);
      persistUserLightweight(user.id, outcome.nextState);

      if (outcome.tooShort) {
        pushToast('Match too short (<2 moves) — 0 Ink awarded', 'info');
      } else if (outcome.inkAwarded > 0) {
        pushToast(`+${outcome.inkAwarded} Ink Credited to Profile!`, 'earn', outcome.inkAwarded);
      }

      return outcome.inkAwarded;
    },
    [pushToast, user.id]
  );

  const recordPuzzleSolved = useCallback(
    (puzzleId: string, rewardInk: number, ratingGain = 25) => {
      const alreadySolved = playerCoreRef.current.solvedPuzzleIds.includes(puzzleId);
      const inkEarned = alreadySolved ? 0 : rewardInk;

      updatePlayerCore((prev) => {
        if (prev.solvedPuzzleIds.includes(puzzleId)) return prev;
        return {
          ...prev,
          ink: prev.ink + rewardInk,
          tacticsRating: prev.tacticsRating + ratingGain,
          solvedPuzzleIds: [...prev.solvedPuzzleIds, puzzleId],
          profile: {
            ...prev.profile,
            inkLedger: appendInkTransaction(prev.profile.inkLedger, {
              amount: rewardInk,
              reason: `Solved Tactics Puzzle`,
            }),
          },
        };
      });

      if (!alreadySolved) {
        pushToast(`Puzzle Solved! Tactics Rating +${ratingGain}`, 'earn', rewardInk);
      } else {
        pushToast('Puzzle solved again (Practice).', 'info');
      }

      return { newlySolved: !alreadySolved, inkEarned };
    },
    [pushToast, updatePlayerCore]
  );

  const setReaderPreferences = useCallback(
    (prefs: Partial<{ fontSize: ReaderFontSize; paperTheme: ReaderPaperTheme }>) => {
      updatePlayerCore((prev) => ({
        ...prev,
        readerPreferences: {
          ...prev.readerPreferences,
          ...prefs,
        },
      }));
    },
    [updatePlayerCore]
  );

  const updateProfile = useCallback(
    (patch: Partial<Pick<PlayerProfile, 'username' | 'bio' | 'avatarId'>>) => {
      const nextUsername =
        typeof patch.username === 'string' && patch.username.trim().length >= 3
          ? patch.username.trim().slice(0, 24)
          : undefined;

      updatePlayerCore(
        (prev) => ({
          ...prev,
          profile: {
            ...prev.profile,
            username: nextUsername ?? prev.profile.username,
            bio: typeof patch.bio === 'string' ? patch.bio.slice(0, 140) : prev.profile.bio,
            avatarId: patch.avatarId ?? prev.profile.avatarId,
            updatedAt: Date.now(),
          },
        }),
        true
      );
      syncAuthIdentity({
        username: nextUsername,
        avatarId: patch.avatarId,
      });
      pushToast('Player profile updated.', 'info');
    },
    [pushToast, syncAuthIdentity, updatePlayerCore]
  );

  const restoreProfileBackup = useCallback(
    (rawJson: string): boolean => {
      try {
        const merged = parseAndMergeProfileBackup(rawJson, playerCoreRef.current);
        merged.profile.playerId = user.id;
        playerCoreRef.current = merged;
        setPlayerCore(merged);
        persistUserLightweight(user.id, merged);
        pushToast(`Profile restored: ${merged.profile.username}`, 'unlock');
        return true;
      } catch (err) {
        pushToast(
          err instanceof Error ? err.message : 'Failed to restore profile backup.',
          'info'
        );
        return false;
      }
    },
    [pushToast, user.id]
  );

  const importCustomBook = useCallback(
    async (book: Book, quotes: Quote[]): Promise<boolean> => {
      const scopedBook: Book = { ...book, ownerUserId: user.id, source: 'custom' };
      const scopedQuotes = quotes.map((q) => ({ ...q, ownerUserId: user.id, isCustom: true }));

      try {
        await saveCustomBookForUser(scopedBook, user.id, scopedQuotes);
      } catch {
        pushToast(
          'Could not save book to browser IndexedDB storage. Please check available disk space.',
          'info'
        );
        return false;
      }

      setCustomBooks((prev) => [...prev, scopedBook]);
      updatePlayerCore((prev) => ({
        ...prev,
        customQuotes: [...prev.customQuotes, ...scopedQuotes],
      }));
      setSelectedBookId(scopedBook.id);
      setSelectedChapterId(scopedBook.chapters[0]?.id ?? null);
      pushToast(`Imported "${scopedBook.title}" (${scopedBook.chapters.length} chapters)!`, 'unlock');
      return true;
    },
    [pushToast, updatePlayerCore, user.id]
  );

  const deleteCustomBook = useCallback(
    (bookId: string) => {
      const targetBook = customBooks.find((b) => b.id === bookId);
      if (!targetBook) return;

      const removedChapterIds = new Set(targetBook.chapters.map((c) => c.id));
      const removedQuoteIds = new Set(
        playerCoreRef.current.customQuotes
          .filter((q) => q.bookId === bookId)
          .map((q) => q.id)
      );

      void deleteCustomBookForUser(bookId, user.id);
      setCustomBooks((prev) => prev.filter((b) => b.id !== bookId));
      updatePlayerCore((prev) => ({
        ...prev,
        customQuotes: prev.customQuotes.filter((q) => q.bookId !== bookId),
        readChapters: prev.readChapters.filter((id) => !removedChapterIds.has(id)),
        masteredChapters: prev.masteredChapters.filter((id) => !removedChapterIds.has(id)),
        unlockedQuotes: prev.unlockedQuotes.filter((id) => !removedQuoteIds.has(id)),
        favoriteQuotes: prev.favoriteQuotes.filter((id) => !removedQuoteIds.has(id)),
      }));

      if (selectedBookId === bookId) {
        setSelectedBookId(BOOKS[0].id);
        setSelectedChapterId(BOOKS[0].chapters[0].id);
      }

      pushToast(`Removed "${targetBook.title}" from your library.`, 'info');
    },
    [customBooks, pushToast, selectedBookId, updatePlayerCore, user.id]
  );

  const regenerateChapterQuiz = useCallback(
    async (bookId: string, chapterId: string): Promise<QuizQuestion[] | null> => {
      const targetBook = customBooks.find((b) => b.id === bookId);
      const targetChapter = targetBook?.chapters.find((c) => c.id === chapterId);
      if (!targetBook || !targetChapter) return null;

      const cleanContent = stripInlineQuoteMarkers(targetChapter.content);
      const allOtherSentences = targetBook.chapters
        .filter((c) => c.id !== chapterId)
        .flatMap((c) => splitSentences(c.content))
        .slice(0, 12);

      const genConfig = playerCoreRef.current.generatorConfig;
      const assets =
        genConfig.mode === 'ai' && genConfig.apiKey?.trim()
          ? await generateAIChapterAssets(
              {
                id: targetChapter.id,
                chapterNumber: targetChapter.chapterNumber,
                title: targetChapter.title,
                content: cleanContent,
              },
              {
                bookId: targetBook.id,
                bookTitle: targetBook.title,
                author: targetBook.author,
                otherChapterSentences: allOtherSentences,
              },
              genConfig
            )
          : generateOfflineChapterAssets(
              {
                id: targetChapter.id,
                chapterNumber: targetChapter.chapterNumber,
                title: targetChapter.title,
                content: cleanContent,
              },
              {
                bookId: targetBook.id,
                bookTitle: targetBook.title,
                author: targetBook.author,
                otherChapterSentences: allOtherSentences,
              }
            );

      const updatedBook: Book = {
        ...targetBook,
        chapters: targetBook.chapters.map((c) =>
          c.id === chapterId ? { ...c, quiz: assets.quiz } : c
        ),
      };

      try {
        await saveCustomBookForUser(updatedBook, user.id);
      } catch {
        pushToast('Updated quiz in memory; could not persist to IndexedDB.', 'info');
      }

      setCustomBooks((prev) =>
        prev.map((b) => (b.id === updatedBook.id ? updatedBook : b))
      );

      if (assets.usedFallback) {
        pushToast(
          `AI unavailable (${assets.errorMessage ?? 'fallback'}) — regenerated conceptual quiz offline.`,
          'info'
        );
      } else {
        pushToast(`Conceptual quiz regenerated for "${targetChapter.title}"!`, 'unlock');
      }

      return assets.quiz;
    },
    [customBooks, pushToast, user.id]
  );

  const updateGeneratorConfig = useCallback(
    (config: GeneratorConfig) => {
      updatePlayerCore((prev) => ({
        ...prev,
        generatorConfig: config,
      }));
    },
    [updatePlayerCore]
  );

  const resetAllProgress = useCallback(() => {
    const fresh = buildInitialPlayerStateForUser(user);
    playerCoreRef.current = fresh;
    setPlayerCore(fresh);
    setCustomBooks([]);
    setSelectedBookId(BOOKS[0].id);
    setSelectedChapterId(BOOKS[0].chapters[0].id);
    localStorage.removeItem(getUserStorageKey(user.id));
    void clearCustomBooksForUser(user.id);
    pushToast('Progress reset to a fresh ledger.', 'info');
  }, [pushToast, user]);

  const activeTheme = useMemo(
    () => BOARD_THEMES.find((t) => t.id === playerCore.activeThemeId) ?? BOARD_THEMES[0],
    [playerCore.activeThemeId]
  );

  const activePersona = useMemo(
    () => LITERARY_PERSONAS.find((p) => p.id === playerCore.activePersonaId) ?? LITERARY_PERSONAS[0],
    [playerCore.activePersonaId]
  );

  const value: GameContextValue = {
    player,
    publicBadge,
    allBooks,
    allQuotes,
    activeTab,
    setActiveTab,
    selectedBookId,
    selectedChapterId,
    pendingJoinRoomCode,
    clearPendingJoinRoomCode,
    openBookChapter,
    activeTheme,
    activePersona,
    profileModalOpen,
    setProfileModalOpen,
    hasLegacyGuestData,
    importLegacyGuestData,
    toasts,
    dismissToast,
    pushToast,
    markChapterRead,
    completeChapterQuiz,
    unlockQuote,
    toggleFavoriteQuote,
    spendInk,
    unlockAndSelectTheme,
    setActiveTheme,
    unlockAndSelectPersona,
    recordChessResult,
    settleMultiplayerMatch,
    recordPuzzleSolved,
    setReaderPreferences,
    updateProfile,
    restoreProfileBackup,
    importCustomBook,
    regenerateChapterQuiz,
    deleteCustomBook,
    updateGeneratorConfig,
    resetAllProgress,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

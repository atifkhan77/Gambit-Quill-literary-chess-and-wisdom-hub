import {
  Chess,
  DEFAULT_POSITION,
  type Color,
  type Move,
  type PieceSymbol,
  type Square,
} from 'chess.js';
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Bot,
  Crown,
  Flag,
  Lightbulb,
  Lock,
  MessageSquareQuote,
  Palette,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Swords,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../context/useGame';
import { LITERARY_PERSONAS } from '../data/personasData';
import { BOARD_THEMES, QUOTES } from '../data/seedData';
import type { LiteraryPersona, PersonaDialogueTrigger } from '../types/game';
import { generateUuid } from '../utils/profileUtils';
import {
  detectActiveOpening,
  evaluateBoard,
  getBestMove,
  getBookMove,
} from '../utils/chessAI';
import {
  focusBoardSquare,
  formatLiveMoveAnnouncement,
  formatSquareAriaLabel,
  getNextSquareFromKey,
} from '../utils/chessA11y';
import { ChessPiece } from './ChessPieces';
import { GameReviewModal } from './GameReviewModal';
import { SanMoveInput } from './SanMoveInput';

const MultiplayerArena = lazy(() =>
  import('./MultiplayerArena').then((m) => ({ default: m.MultiplayerArena }))
);

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const PIECE_ORDER: Record<PieceSymbol, number> = { q: 1, r: 2, b: 3, n: 4, p: 5, k: 6 };
const PIECE_POINTS: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

interface PendingPromotion {
  from: Square;
  to: Square;
}

interface GameOverSummary {
  title: string;
  subtitle: string;
  outcome: 'win' | 'loss' | 'draw';
  inkEarned: number;
  quoteText: string;
  quoteAuthor: string;
  unlockedMilestoneQuote?: string;
}

function pickPersonaLine(persona: LiteraryPersona, trigger: PersonaDialogueTrigger): string {
  const pool = persona.dialogue[trigger];
  if (!pool || pool.length === 0) return '';
  return pool[Math.floor(Math.random() * pool.length)];
}

export function ChessArena() {
  const {
    player,
    allQuotes,
    activeTheme,
    activePersona,
    authorPersonas,
    pendingJoinRoomCode,
    clearPendingJoinRoomCode,
    pendingPositionFen,
    clearPendingPositionFen,
    unlockAndSelectTheme,
    unlockAndSelectPersona,
    spendInk,
    recordChessResult,
    pushToast,
  } = useGame();

  const initialCustomChess = useMemo(() => {
    if (!pendingPositionFen) return null;
    try {
      return new Chess(pendingPositionFen);
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gameRef = useRef<Chess>(initialCustomChess ?? new Chess());
  const [fen, setFen] = useState<string>(() =>
    initialCustomChess ? initialCustomChess.fen() : DEFAULT_POSITION
  );
  const [moveHistory, setMoveHistory] = useState<Move[]>([]);
  const [mode, setMode] = useState<'ai' | 'online' | 'pass-and-play'>(() =>
    pendingJoinRoomCode ? 'online' : 'ai'
  );
  const [playerColor, setPlayerColor] = useState<Color>(() =>
    initialCustomChess ? initialCustomChess.turn() : 'w'
  );
  const [flipped, setFlipped] = useState<boolean>(() =>
    initialCustomChess ? initialCustomChess.turn() === 'b' : false
  );

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [focusedSq, setFocusedSq] = useState<Square>('e2');
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const [draggedFrom, setDraggedFrom] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintMove, setHintMove] = useState<{ from: Square; to: Square; san: string } | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [isAIThinking, setIsAIThinking] = useState<boolean>(false);
  const [resignedBy, setResignedBy] = useState<Color | null>(null);
  const [gameOverModal, setGameOverModal] = useState<GameOverSummary | null>(null);
  const [reviewOpen, setReviewOpen] = useState<boolean>(false);
  const usedUndoRef = useRef<boolean>(false);
  const usedHintRef = useRef<boolean>(false);

  const [commentaryMuted, setCommentaryMuted] = useState<boolean>(false);
  const [speechText, setSpeechText] = useState<string>(() =>
    pickPersonaLine(activePersona, 'gameStart')
  );
  const [detectedOpening, setDetectedOpening] = useState<{ name: string; eco: string } | null>(
    null
  );

  const resultRecordedRef = useRef<boolean>(false);
  const matchRefIdRef = useRef<string>(generateUuid());
  const aiTimerRef = useRef<number | null>(null);

  const clearAITimer = useCallback(() => {
    if (aiTimerRef.current !== null) {
      window.clearTimeout(aiTimerRef.current);
      aiTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (pendingPositionFen) {
      clearPendingPositionFen();
    }
  }, [pendingPositionFen, clearPendingPositionFen]);

  useEffect(() => {
    return () => clearAITimer();
  }, [clearAITimer]);

  const speak = useCallback(
    (persona: LiteraryPersona, trigger: PersonaDialogueTrigger) => {
      const line = pickPersonaLine(persona, trigger);
      if (line) setSpeechText(line);
    },
    []
  );

  // Synchronized Chess state snapshot
  const chessSnapshot = useMemo(() => {
    const g = new Chess(fen);
    return {
      board: g.board(),
      turn: g.turn(),
      inCheck: g.inCheck(),
      isCheckmate: g.isCheckmate(),
      isStalemate: g.isStalemate(),
      isDraw: g.isDraw(),
      isThreefold: g.isThreefoldRepetition(),
      isInsufficient: g.isInsufficientMaterial(),
      isGameOver: g.isGameOver() || resignedBy !== null,
      history: moveHistory,
    };
  }, [fen, moveHistory, resignedBy]);

  const kingInCheckSquare = useMemo<Square | null>(() => {
    if (!chessSnapshot.inCheck) return null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = chessSnapshot.board[r][c];
        if (piece && piece.type === 'k' && piece.color === chessSnapshot.turn) {
          return `${FILES[c]}${RANKS[r]}` as Square;
        }
      }
    }
    return null;
  }, [chessSnapshot]);

  const legalTargets = useMemo<Map<Square, Move>>(() => {
    const map = new Map<Square, Move>();
    if (!selectedSquare || chessSnapshot.isGameOver) return map;
    const g = new Chess(fen);
    const moves = g.moves({ square: selectedSquare, verbose: true });
    for (const m of moves) {
      if (!map.has(m.to)) {
        map.set(m.to, m);
      }
    }
    return map;
  }, [selectedSquare, fen, chessSnapshot.isGameOver]);

  const materialSummary = useMemo(() => {
    const capturedByWhite: PieceSymbol[] = [];
    const capturedByBlack: PieceSymbol[] = [];
    let whiteScore = 0;
    let blackScore = 0;

    for (const m of chessSnapshot.history) {
      if (m.captured) {
        if (m.color === 'w') {
          capturedByWhite.push(m.captured);
          whiteScore += PIECE_POINTS[m.captured];
        } else {
          capturedByBlack.push(m.captured);
          blackScore += PIECE_POINTS[m.captured];
        }
      }
    }

    capturedByWhite.sort((a, b) => PIECE_ORDER[a] - PIECE_ORDER[b]);
    capturedByBlack.sort((a, b) => PIECE_ORDER[a] - PIECE_ORDER[b]);

    return {
      capturedByWhite,
      capturedByBlack,
      diff: whiteScore - blackScore,
    };
  }, [chessSnapshot.history]);

  const finalizeMatch = useCallback(
    (
      outcome: 'win' | 'loss' | 'draw',
      title: string,
      subtitle: string,
      personaForVoice: LiteraryPersona
    ) => {
      if (resultRecordedRef.current) return;
      resultRecordedRef.current = true;

      if (mode === 'ai') {
        if (outcome === 'win') speak(personaForVoice, 'playerWin');
        if (outcome === 'loss') speak(personaForVoice, 'aiWin');
      }

      const { inkEarned, unlockedQuoteIds } = recordChessResult(
        outcome,
        mode === 'ai' ? 'ai' : 'pass-and-play',
        personaForVoice.id,
        matchRefIdRef.current,
        { usedUndo: usedUndoRef.current, usedHint: usedHintRef.current }
      );
      const quotePool = allQuotes.length > 0 ? allQuotes : QUOTES;
      const pickedQuote = quotePool[Math.floor(Math.random() * quotePool.length)];
      const unlockedQuote =
        unlockedQuoteIds.length > 0
          ? allQuotes.find((q) => q.id === unlockedQuoteIds[0])?.text
          : undefined;

      setGameOverModal({
        title,
        subtitle,
        outcome,
        inkEarned,
        quoteText: pickedQuote.text,
        quoteAuthor: pickedQuote.author,
        unlockedMilestoneQuote: unlockedQuote,
      });
    },
    [allQuotes, mode, recordChessResult, speak]
  );

  const checkAndHandleGameOver = useCallback(
    (g: Chess, personaForVoice: LiteraryPersona) => {
      if (!g.isGameOver() || resultRecordedRef.current) return;

      let title = 'Game Over';
      let subtitle = 'The match has concluded.';
      let outcome: 'win' | 'loss' | 'draw' = 'draw';

      if (g.isCheckmate()) {
        const winnerColor: Color = g.turn() === 'w' ? 'b' : 'w';
        if (mode === 'ai') {
          if (winnerColor === playerColor) {
            outcome = 'win';
            title = 'Checkmate — Victory!';
            subtitle = `You outmaneuvered ${personaForVoice.name}.`;
          } else {
            outcome = 'loss';
            title = 'Checkmate — Defeat';
            subtitle = `${personaForVoice.name} claimed the final square.`;
          }
        } else {
          outcome = 'win';
          title = `Checkmate — ${winnerColor === 'w' ? 'White' : 'Black'} Wins!`;
          subtitle = 'A decisive finish across the sixty-four squares.';
        }
      } else if (g.isStalemate()) {
        title = 'Draw by Stalemate';
        subtitle = 'No legal moves remain, yet the king stands unattacked.';
      } else if (g.isThreefoldRepetition()) {
        title = 'Draw by Repetition';
        subtitle = 'The same position has occurred three times.';
      } else if (g.isInsufficientMaterial()) {
        title = 'Draw by Insufficient Material';
        subtitle = 'Neither army holds enough force to deliver checkmate.';
      } else {
        title = 'Draw';
        subtitle = 'The fifty-move rule or mutual exhaustion ends the duel.';
      }

      finalizeMatch(outcome, title, subtitle, personaForVoice);
    },
    [finalizeMatch, mode, playerColor]
  );

  // Trigger AI move asynchronously (checking Opening Book first!)
  useEffect(() => {
    const g = gameRef.current;
    if (mode !== 'ai' || g.isGameOver() || resignedBy !== null) {
      setIsAIThinking(false);
      return;
    }

    const aiColor: Color = playerColor === 'w' ? 'b' : 'w';
    if (g.turn() !== aiColor) {
      setIsAIThinking(false);
      return;
    }

    setIsAIThinking(true);
    clearAITimer();

    const currentFen = g.fen();
    const uciHistory = g.history({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
    const personaSnapshot = activePersona;

    aiTimerRef.current = window.setTimeout(() => {
      // 1. Check Opening Book first (<5ms)
      const bookSuggestion = getBookMove(currentFen, uciHistory, personaSnapshot);
      const chosenMove =
        bookSuggestion ??
        getBestMove(
          currentFen,
          personaSnapshot.depth,
          personaSnapshot.depth === 1,
          personaSnapshot.aggression
        );

      if (chosenMove) {
        try {
          const move = gameRef.current.move({
            from: chosenMove.from,
            to: chosenMove.to,
            promotion: chosenMove.promotion ?? 'q',
          });
          if (move) {
            const updatedHist = gameRef.current.history({ verbose: true });
            const nextUci = updatedHist.map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
            const opening = detectActiveOpening(nextUci, personaSnapshot);
            if (opening) {
              setDetectedOpening(opening);
            } else if (chosenMove.openingName && chosenMove.openingEco) {
              setDetectedOpening({ name: chosenMove.openingName, eco: chosenMove.openingEco });
            }

            setLastMove({ from: move.from, to: move.to });
            setHintMove(null);
            setSelectedSquare(null);
            setFen(gameRef.current.fen());
            setMoveHistory(updatedHist);

            if (!gameRef.current.isGameOver()) {
              if (gameRef.current.inCheck()) {
                speak(personaSnapshot, 'aiCheck');
              } else if (move.captured) {
                speak(personaSnapshot, 'aiCapture');
              }
            }

            checkAndHandleGameOver(gameRef.current, personaSnapshot);
          }
        } catch {
          // Ignore stale timer race
        }
      }
      setIsAIThinking(false);
    }, 280);

    return () => clearAITimer();
  }, [fen, mode, playerColor, activePersona, resignedBy, clearAITimer, checkAndHandleGameOver, speak]);

  const startNewGame = useCallback(
    (
      nextMode: 'ai' | 'online' | 'pass-and-play' = mode,
      nextColor = playerColor,
      personaForGreeting: LiteraryPersona = activePersona
    ) => {
      clearAITimer();
      if (nextMode === 'online') {
        setMode('online');
        return;
      }
      gameRef.current = new Chess();
      resultRecordedRef.current = false;
      usedUndoRef.current = false;
      usedHintRef.current = false;
      matchRefIdRef.current = generateUuid();
      setFen(gameRef.current.fen());
      setMoveHistory([]);
      setSelectedSquare(null);
      setDraggedFrom(null);
      setLastMove(null);
      setHintMove(null);
      setPendingPromotion(null);
      setIsAIThinking(false);
      setResignedBy(null);
      setGameOverModal(null);
      setReviewOpen(false);
      setDetectedOpening(null);
      setMode(nextMode);
      setPlayerColor(nextColor);
      setFlipped(nextMode === 'ai' && nextColor === 'b');
      speak(personaForGreeting, 'gameStart');
    },
    [activePersona, clearAITimer, mode, playerColor, speak]
  );

  const handleSelectOrUnlockPersona = async (persona: LiteraryPersona) => {
    const alreadyUnlocked = player.unlockedPersonaIds.includes(persona.id);
    const ok = await unlockAndSelectPersona(persona.id);
    if (!ok) return;
    if (alreadyUnlocked || persona.id !== activePersona.id) {
      startNewGame('ai', playerColor, persona);
    }
  };

  const attemptMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
      const g = gameRef.current;
      if (g.isGameOver() || resignedBy !== null) return false;
      if (mode === 'ai' && g.turn() !== playerColor) return false;

      const matchingMoves = g.moves({ square: from, verbose: true }).filter((m) => m.to === to);
      if (matchingMoves.length === 0) return false;

      const needsPromotion = matchingMoves.some((m) => Boolean(m.promotion));
      if (needsPromotion && !promotion) {
        setPendingPromotion({ from, to });
        return true;
      }

      const evalBefore = evaluateBoard(g, 1.0);

      try {
        const move = g.move({
          from,
          to,
          promotion: promotion ?? 'q',
        });
        if (!move) return false;

        const updatedHist = g.history({ verbose: true });
        const nextUci = updatedHist.map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
        const opening = detectActiveOpening(nextUci, activePersona);
        if (opening) {
          setDetectedOpening(opening);
        }

        // Check commentary triggers on player move
        if (mode === 'ai' && !g.isGameOver()) {
          const evalAfter = evaluateBoard(g, 1.0);
          const loss = playerColor === 'w' ? evalBefore - evalAfter : evalAfter - evalBefore;
          if (loss >= 220) {
            speak(activePersona, 'playerBlunder');
          } else if (g.inCheck()) {
            speak(activePersona, 'playerCheck');
          } else if (move.captured) {
            speak(activePersona, 'playerCapture');
          }
        }

        setLastMove({ from: move.from, to: move.to });
        setSelectedSquare(null);
        setHintMove(null);
        setPendingPromotion(null);
        setFen(g.fen());
        setMoveHistory(updatedHist);
        checkAndHandleGameOver(g, activePersona);
        return true;
      } catch {
        return false;
      }
    },
    [activePersona, checkAndHandleGameOver, mode, playerColor, resignedBy, speak]
  );

  const handleSquareClick = (sq: Square) => {
    if (isAIThinking || chessSnapshot.isGameOver || pendingPromotion) return;
    if (mode === 'ai' && chessSnapshot.turn !== playerColor) return;

    const g = gameRef.current;
    const pieceOnSq = g.get(sq);

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargets.has(sq)) {
        attemptMove(selectedSquare, sq);
        return;
      }
      if (pieceOnSq && pieceOnSq.color === g.turn()) {
        setSelectedSquare(sq);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (pieceOnSq && pieceOnSq.color === g.turn()) {
      setSelectedSquare(sq);
    }
  };

  const handleDragStart = (sq: Square) => {
    if (isAIThinking || chessSnapshot.isGameOver || pendingPromotion) return;
    const g = gameRef.current;
    if (mode === 'ai' && g.turn() !== playerColor) return;
    const piece = g.get(sq);
    if (!piece || piece.color !== g.turn()) return;
    setDraggedFrom(sq);
    setSelectedSquare(sq);
  };

  const handleDropOnSquare = (targetSq: Square) => {
    if (!draggedFrom) return;
    if (draggedFrom !== targetSq) {
      attemptMove(draggedFrom, targetSq);
    }
    setDraggedFrom(null);
  };

  // Tactical Hint Power-Up (15 Ink)
  const handleUseHint = async () => {
    if (isAIThinking || chessSnapshot.isGameOver) return;
    if (mode === 'ai' && chessSnapshot.turn !== playerColor) return;

    if (hintMove) {
      pushToast(`Hint already shown: ${hintMove.from} → ${hintMove.to} (${hintMove.san})`, 'info');
      return;
    }

    const best = getBestMove(gameRef.current.fen(), 3, false);
    if (!best) return;

    const paid = await spendInk(15, 'Tactical Hint', 'consumable:hint');
    if (!paid) return;
    usedHintRef.current = true;

    setHintMove({
      from: best.from as Square,
      to: best.to as Square,
      san: best.san,
    });
    setSelectedSquare(best.from as Square);
    if (mode === 'ai') {
      speak(activePersona, 'hintUsed');
    }
  };

  // Undo Move Power-Up (10 Ink)
  const canUndo = useMemo(() => {
    if (isAIThinking || chessSnapshot.isGameOver) return false;
    if (mode === 'ai') {
      return chessSnapshot.history.length >= 2;
    }
    return chessSnapshot.history.length >= 1;
  }, [chessSnapshot.history.length, chessSnapshot.isGameOver, isAIThinking, mode]);

  const handleUndoMove = async () => {
    if (!canUndo) return;
    const paid = await spendInk(10, 'Undo Last Move', 'consumable:undo');
    if (!paid) return;
    usedUndoRef.current = true;

    const g = gameRef.current;
    if (mode === 'ai') {
      g.undo();
      g.undo();
    } else {
      g.undo();
    }

    const remainingHistory = g.history({ verbose: true });
    const prevLast = remainingHistory[remainingHistory.length - 1];
    setLastMove(prevLast ? { from: prevLast.from, to: prevLast.to } : null);
    setSelectedSquare(null);
    setHintMove(null);
    setFen(g.fen());
    setMoveHistory(remainingHistory);
  };

  const handleResign = () => {
    if (chessSnapshot.isGameOver || isAIThinking) return;
    clearAITimer();
    const resigningSide = mode === 'ai' ? playerColor : chessSnapshot.turn;
    setResignedBy(resigningSide);

    if (mode === 'ai') {
      finalizeMatch(
        'loss',
        'Match Resigned',
        `You resigned against ${activePersona.name}. Open Game Review to inspect key moments.`,
        activePersona
      );
    } else {
      const winnerLabel = resigningSide === 'w' ? 'Black' : 'White';
      finalizeMatch(
        'win',
        `${winnerLabel} Wins by Resignation`,
        `${resigningSide === 'w' ? 'White' : 'Black'} resigned the duel.`,
        activePersona
      );
    }
  };

  const displayedRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayedFiles = flipped ? [...FILES].reverse() : FILES;

  const movePairs = useMemo(() => {
    const pairs: { moveNumber: number; white: string; black?: string }[] = [];
    const hist = chessSnapshot.history;
    for (let i = 0; i < hist.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: hist[i].san,
        black: hist[i + 1]?.san,
      });
    }
    return pairs;
  }, [chessSnapshot.history]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      {/* Top Arena Mode Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-center">
        <div className="inline-flex rounded-2xl border border-amber-900/15 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => startNewGame('ai', playerColor, activePersona)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${mode === 'ai'
                ? 'bg-stone-900 text-amber-50 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
              }`}
          >
            <Bot className="h-4 w-4" />
            Vs. Literary AI
          </button>
          <button
            type="button"
            onClick={() => {
              clearAITimer();
              setMode('online');
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${mode === 'online'
                ? 'bg-amber-800 text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
              }`}
          >
            <Users className="h-4 w-4" />
            Play a Friend
          </button>
          <button
            type="button"
            onClick={() => startNewGame('pass-and-play', 'w', activePersona)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition cursor-pointer ${mode === 'pass-and-play'
                ? 'bg-stone-900 text-amber-50 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
              }`}
          >
            <Swords className="h-4 w-4" />
            Pass &amp; Play
          </button>
        </div>
      </div>

      {mode === 'online' ? (
        <Suspense
          fallback={
            <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
              Loading multiplayer arena...
            </div>
          }
        >
          <MultiplayerArena
            initialJoinCode={pendingJoinRoomCode}
            onSwitchOfflineMode={(target) => {
              clearPendingJoinRoomCode();
              startNewGame(target, 'w', activePersona);
            }}
          />
        </Suspense>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_370px] xl:grid-cols-[minmax(0,1fr)_400px]">
            {/* Left: Chessboard Stage */}
            <div className="flex flex-col items-center">
              {/* Top Opponent Bar */}
              <div className="mb-2 flex w-full max-w-[580px] items-center justify-between gap-3 rounded-2xl border border-amber-900/15 bg-white px-4 py-2.5 shadow-sm">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-amber-50 shadow-xs"
                    style={{
                      backgroundColor: mode === 'ai' ? activePersona.avatarAccent : '#1c1917',
                    }}
                  >
                    {mode === 'ai' ? <Bot className="h-5 w-5" /> : <Users className="h-5 w-5" />}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-stone-900">
                      {mode === 'ai'
                        ? `${activePersona.name} (${activePersona.elo})`
                        : `Pass & Play (${flipped ? 'White' : 'Black'} Top)`}
                    </p>
                    <p className="text-xs text-stone-500">
                      {mode === 'ai'
                        ? `${activePersona.title} • Depth ${activePersona.depth} (+${activePersona.rewardInk} Ink)`
                        : 'Local 2-Player Match'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {mode === 'ai' && (
                    <button
                      type="button"
                      onClick={() => setCommentaryMuted((m) => !m)}
                      title={commentaryMuted ? 'Unmute commentary' : 'Mute commentary'}
                      aria-label={commentaryMuted ? 'Unmute commentary' : 'Mute commentary'}
                      className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-50 cursor-pointer"
                    >
                      {commentaryMuted ? (
                        <VolumeX className="h-4 w-4" />
                      ) : (
                        <Volume2 className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  {isAIThinking ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-amber-700" />
                      Thinking...
                    </span>
                  ) : chessSnapshot.isGameOver ? (
                    <span className="rounded-full bg-stone-900 px-3 py-1 text-xs font-semibold text-amber-200">
                      Match Ended
                    </span>
                  ) : (
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${chessSnapshot.turn === 'w'
                          ? 'bg-stone-100 text-stone-800 border border-stone-300'
                          : 'bg-stone-800 text-amber-50'
                        }`}
                    >
                      {chessSnapshot.turn === 'w' ? 'White to Move' : 'Black to Move'}
                    </span>
                  )}
                </div>
              </div>

              {/* Live Persona Speech Bubble */}
              {mode === 'ai' && !commentaryMuted && speechText && (
                <div
                  data-testid="persona-speech-bubble"
                  className="mb-3 flex w-full max-w-[580px] items-start gap-2.5 rounded-2xl border border-amber-900/15 bg-[#fffcf5] px-4 py-2.5 text-xs shadow-xs"
                >
                  <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <p className="font-serif italic leading-relaxed text-stone-700">“{speechText}”</p>
                </div>
              )}

              {/* Captured Pieces (Top) */}
              <div className="mb-2 flex min-h-[24px] w-full max-w-[580px] items-center justify-between px-1 text-xs text-stone-600">
                <div className="flex items-center gap-0.5">
                  {(flipped ? materialSummary.capturedByWhite : materialSummary.capturedByBlack).map(
                    (p, idx) => (
                      <div key={idx} className="h-5 w-5">
                        <ChessPiece type={p} color={flipped ? 'b' : 'w'} />
                      </div>
                    )
                  )}
                </div>
                {materialSummary.diff !== 0 && (
                  <span className="font-semibold text-stone-700">
                    {(flipped && materialSummary.diff > 0) || (!flipped && materialSummary.diff < 0)
                      ? `+${Math.abs(materialSummary.diff)}`
                      : ''}
                  </span>
                )}
              </div>

              {/* 8x8 Chessboard */}
              <div
                ref={boardContainerRef}
                role="group"
                aria-label="Chess board"
                className="relative w-full max-w-[580px] aspect-square select-none overflow-hidden rounded-2xl border-[6px] shadow-2xl"
                style={{ borderColor: activeTheme.borderColor }}
              >
                <div className="grid h-full w-full grid-cols-8 grid-rows-8">
                  {displayedRanks.map((rank, rVisIdx) =>
                    displayedFiles.map((file, fVisIdx) => {
                      const sq = `${file}${rank}` as Square;
                      const boardRow = 8 - Number(rank);
                      const boardCol = FILES.indexOf(file);
                      const isLightSquare = (boardRow + boardCol) % 2 === 0;
                      const piece = chessSnapshot.board[boardRow][boardCol];

                      const isSelected = selectedSquare === sq;
                      const isLegalTarget = legalTargets.has(sq);
                      const isLastMoveSq = lastMove?.from === sq || lastMove?.to === sq;
                      const isCheckSq = kingInCheckSquare === sq;
                      const isHintSq = hintMove?.from === sq || hintMove?.to === sq;

                      const baseBg = isLightSquare
                        ? activeTheme.lightSquare
                        : activeTheme.darkSquare;

                      return (
                        <div
                          key={sq}
                          data-square={sq}
                          role="button"
                          tabIndex={focusedSq === sq ? 0 : -1}
                          aria-label={formatSquareAriaLabel('Square', sq, piece, {
                            selected: isSelected,
                            legalTarget: isLegalTarget,
                            isCheck: isCheckSq,
                          })}
                          onFocus={() => setFocusedSq(sq)}
                          onClick={() => handleSquareClick(sq)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSquareClick(sq);
                              return;
                            }
                            const nextSq = getNextSquareFromKey(sq, e.key, flipped);
                            if (nextSq) {
                              e.preventDefault();
                              setFocusedSq(nextSq);
                              focusBoardSquare(boardContainerRef.current, nextSq);
                            }
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleDropOnSquare(sq);
                          }}
                          style={{ backgroundColor: baseBg }}
                          className={`relative flex items-center justify-center cursor-pointer transition-colors ${isHintSq ? 'animate-hint-square z-10' : ''
                            }`}
                        >
                          {isLastMoveSq && !isSelected && (
                            <div className="pointer-events-none absolute inset-0 bg-amber-400/35" />
                          )}

                          {isSelected && (
                            <div className="pointer-events-none absolute inset-0 bg-amber-500/45 ring-2 ring-inset ring-amber-700" />
                          )}

                          {isCheckSq && (
                            <div
                              className="pointer-events-none absolute inset-0"
                              style={{
                                background:
                                  'radial-gradient(circle, rgba(220,38,38,0.8) 0%, rgba(220,38,38,0.35) 55%, transparent 75%)',
                              }}
                            />
                          )}

                          {fVisIdx === 0 && (
                            <span
                              className="pointer-events-none absolute left-1 top-0.5 text-[10px] font-bold opacity-70"
                              style={{
                                color: isLightSquare
                                  ? activeTheme.darkSquare
                                  : activeTheme.lightSquare,
                              }}
                            >
                              {rank}
                            </span>
                          )}

                          {rVisIdx === 7 && (
                            <span
                              className="pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-bold opacity-70"
                              style={{
                                color: isLightSquare
                                  ? activeTheme.darkSquare
                                  : activeTheme.lightSquare,
                              }}
                            >
                              {file}
                            </span>
                          )}

                          {isLegalTarget && !piece && (
                            <div className="pointer-events-none z-10 h-[28%] w-[28%] rounded-full bg-stone-900/25" />
                          )}
                          {isLegalTarget && piece && (
                            <div className="pointer-events-none absolute inset-1 z-10 rounded-full border-[4px] border-stone-900/30" />
                          )}

                          {piece && (
                            <div
                              draggable={
                                !isAIThinking &&
                                !chessSnapshot.isGameOver &&
                                piece.color === chessSnapshot.turn &&
                                (mode === 'pass-and-play' || piece.color === playerColor)
                              }
                              onDragStart={() => handleDragStart(sq)}
                              onDragEnd={() => setDraggedFrom(null)}
                              className="relative z-10 h-[84%] w-[84%] transition-transform hover:scale-105 active:scale-95"
                            >
                              <ChessPiece type={piece.type} color={piece.color} />
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Pawn Promotion Modal Overlay */}
                {pendingPromotion && (
                  <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/60 backdrop-blur-xs p-4">
                    <div className="w-full max-w-xs rounded-2xl border border-amber-900/20 bg-[#fffcf5] p-5 text-center shadow-2xl">
                      <h3 className="font-display text-lg font-bold text-stone-900">
                        Promote Pawn
                      </h3>
                      <p className="mt-1 text-xs text-stone-500">
                        Choose a piece for square {pendingPromotion.to}
                      </p>
                      <div className="mt-4 grid grid-cols-4 gap-2">
                        {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((promoPiece) => (
                          <button
                            key={promoPiece}
                            type="button"
                            onClick={() =>
                              attemptMove(pendingPromotion.from, pendingPromotion.to, promoPiece)
                            }
                            className="flex flex-col items-center gap-1 rounded-xl border border-stone-200 bg-white p-2.5 transition hover:border-amber-600 hover:bg-amber-50 cursor-pointer"
                          >
                            <div className="h-10 w-10">
                              <ChessPiece type={promoPiece} color={chessSnapshot.turn} />
                            </div>
                            <span className="text-[11px] font-semibold uppercase text-stone-700">
                              {promoPiece === 'q'
                                ? 'Queen'
                                : promoPiece === 'r'
                                  ? 'Rook'
                                  : promoPiece === 'b'
                                    ? 'Bishop'
                                    : 'Knight'}
                            </span>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingPromotion(null);
                          setSelectedSquare(null);
                        }}
                        className="mt-3 text-xs font-medium text-stone-500 hover:text-stone-800 cursor-pointer"
                      >
                        Cancel Move
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Captured Pieces (Bottom) + Hint Banner */}
              <div className="mt-2 flex min-h-[26px] w-full max-w-[580px] items-center justify-between px-1 text-xs text-stone-600">
                <div className="flex items-center gap-0.5">
                  {(flipped ? materialSummary.capturedByBlack : materialSummary.capturedByWhite).map(
                    (p, idx) => (
                      <div key={idx} className="h-5 w-5">
                        <ChessPiece type={p} color={flipped ? 'w' : 'b'} />
                      </div>
                    )
                  )}
                </div>
                {materialSummary.diff !== 0 && (
                  <span className="font-semibold text-stone-700">
                    {(!flipped && materialSummary.diff > 0) || (flipped && materialSummary.diff < 0)
                      ? `+${Math.abs(materialSummary.diff)}`
                      : ''}
                  </span>
                )}
              </div>

              {hintMove && (
                <div className="mt-2 flex w-full max-w-[580px] items-center justify-between rounded-xl border border-amber-400 bg-amber-50 px-4 py-2 text-sm text-amber-950 shadow-sm">
                  <div className="flex items-center gap-2 font-medium">
                    <Lightbulb className="h-4 w-4 text-amber-600" />
                    <span>
                      Tactical Hint: Play{' '}
                      <strong className="font-mono">
                        {hintMove.from} → {hintMove.to}
                      </strong>{' '}
                      ({hintMove.san})
                    </span>
                  </div>
                </div>
              )}

              <div className="sr-only" aria-live="polite" data-testid="chess-live-announcer">
                {formatLiveMoveAnnouncement(
                  chessSnapshot.history[chessSnapshot.history.length - 1],
                  {
                    inCheck: chessSnapshot.inCheck,
                    isCheckmate: chessSnapshot.isCheckmate,
                    isDraw: chessSnapshot.isDraw,
                  }
                )}
              </div>

              <SanMoveInput
                fen={fen}
                disabled={
                  isAIThinking ||
                  chessSnapshot.isGameOver ||
                  (mode === 'ai' && chessSnapshot.turn !== playerColor)
                }
                onSubmitMove={(from, to, promo) => attemptMove(from, to, promo)}
              />
            </div>

            {/* Right: Controls, Personas, Power-Ups, Themes & Move Log */}
            <aside className="space-y-4">
              {/* Ink Power-Ups Card */}
              <div className="rounded-2xl border border-amber-900/15 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-stone-900 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-amber-700" />
                    Ink Power-Ups
                  </h2>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                    {player.ink} Ink
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleUseHint}
                    disabled={
                      isAIThinking ||
                      chessSnapshot.isGameOver ||
                      (mode === 'ai' && chessSnapshot.turn !== playerColor) ||
                      player.ink < 15
                    }
                    className="flex flex-col items-start gap-1 rounded-xl border border-amber-300 bg-amber-50/70 p-3 text-left transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between">
                      <Lightbulb className="h-4 w-4 text-amber-700" />
                      <span className="text-[11px] font-bold text-amber-900">15 Ink</span>
                    </div>
                    <span className="text-xs font-bold text-stone-900">Tactical Hint</span>
                    <span className="text-[11px] text-stone-600">Highlight best move</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUndoMove}
                    disabled={!canUndo || player.ink < 10}
                    className="flex flex-col items-start gap-1 rounded-xl border border-stone-200 bg-stone-50 p-3 text-left transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between">
                      <RotateCcw className="h-4 w-4 text-stone-700" />
                      <span className="text-[11px] font-bold text-stone-700">10 Ink</span>
                    </div>
                    <span className="text-xs font-bold text-stone-900">Undo Move</span>
                    <span className="text-[11px] text-stone-600">
                      {mode === 'ai' ? 'Revert turn pair' : 'Revert last move'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Match Configuration & Literary Personas */}
              <div className="rounded-2xl border border-amber-900/15 bg-white p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-stone-900 flex items-center gap-2">
                    <Swords className="h-4 w-4 text-amber-800" />
                    Match Settings
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFlipped((f) => !f)}
                      title="Flip Board"
                      className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-50 cursor-pointer"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                    </button>
                    {!chessSnapshot.isGameOver && chessSnapshot.history.length > 0 && (
                      <button
                        type="button"
                        onClick={handleResign}
                        title="Resign Match"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Flag className="h-3.5 w-3.5" />
                        Resign
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => startNewGame()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      New Game
                    </button>
                  </div>
                </div>

                {/* Mode Switch */}
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1">
                  <button
                    type="button"
                    onClick={() => startNewGame('ai', playerColor, activePersona)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${mode === 'ai'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                      }`}
                  >
                    <Bot className="h-3.5 w-3.5" />
                    Literary Opponents
                  </button>
                  <button
                    type="button"
                    onClick={() => startNewGame('pass-and-play', 'w', activePersona)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${mode === 'pass-and-play'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                      }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Pass &amp; Play
                  </button>
                </div>

                {mode === 'ai' && (
                  <>
                    <div className="space-y-2">
                      <span className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                        Choose Literary Opponent
                      </span>
                      <div className="grid grid-cols-1 gap-2">
                        {[...LITERARY_PERSONAS, ...authorPersonas].map((persona) => {
                          const unlocked =
                            persona.id.startsWith('author:') ||
                            player.unlockedPersonaIds.includes(persona.id);
                          const isActive = activePersona.id === persona.id;
                          const canAfford = player.ink >= persona.unlockCost;

                          return (
                            <button
                              key={persona.id}
                              type="button"
                              onClick={() => handleSelectOrUnlockPersona(persona)}
                              disabled={!unlocked && !canAfford}
                              className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${isActive
                                  ? 'border-amber-700 bg-amber-50/80 ring-1 ring-amber-700/25'
                                  : 'border-stone-200 bg-white hover:bg-stone-50'
                                }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                                  style={{ backgroundColor: persona.avatarAccent }}
                                >
                                  {persona.name
                                    .split(' ')
                                    .map((w) => w[0])
                                    .join('')
                                    .slice(0, 2)}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-stone-900">
                                    {persona.name}{' '}
                                    <span className="font-normal text-stone-500">
                                      ({persona.elo})
                                    </span>
                                  </p>
                                  <p className="truncate text-[11px] text-stone-500">
                                    {persona.title}
                                  </p>
                                </div>
                              </div>

                              <div className="shrink-0 text-right">
                                {isActive ? (
                                  <span className="rounded-full bg-amber-800 px-2 py-0.5 text-[10px] font-bold text-white">
                                    Active
                                  </span>
                                ) : unlocked ? (
                                  <span className="text-[11px] font-semibold text-amber-800">
                                    +{persona.rewardInk} Ink
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-2 py-0.5 text-[10px] font-bold text-stone-800">
                                    <Lock className="h-2.5 w-2.5" />
                                    {persona.unlockCost} Ink
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="font-semibold uppercase tracking-wider text-stone-500">
                        Play As
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => startNewGame('ai', 'w', activePersona)}
                          className={`rounded-lg border px-3 py-1 font-semibold cursor-pointer ${playerColor === 'w'
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-200 bg-white text-stone-700'
                            }`}
                        >
                          White
                        </button>
                        <button
                          type="button"
                          onClick={() => startNewGame('ai', 'b', activePersona)}
                          className={`rounded-lg border px-3 py-1 font-semibold cursor-pointer ${playerColor === 'b'
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-200 bg-white text-stone-700'
                            }`}
                        >
                          Black
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Theme Selector */}
              <div className="rounded-2xl border border-amber-900/15 bg-white p-5 shadow-sm">
                <h2 className="font-display text-base font-bold text-stone-900 flex items-center gap-2 mb-3">
                  <Palette className="h-4 w-4 text-amber-700" />
                  Board Theme
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  {BOARD_THEMES.map((theme) => {
                    const unlocked = player.unlockedThemes.includes(theme.id);
                    const active = player.activeThemeId === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => void unlockAndSelectTheme(theme.id)}
                        className={`flex items-center gap-2 rounded-xl border p-2 text-left transition cursor-pointer ${active
                            ? 'border-amber-700 bg-amber-50/70'
                            : 'border-stone-200 hover:bg-stone-50'
                          }`}
                      >
                        <div
                          className="grid h-7 w-7 shrink-0 grid-cols-2 grid-rows-2 overflow-hidden rounded border"
                          style={{ borderColor: theme.borderColor }}
                        >
                          <div style={{ backgroundColor: theme.lightSquare }} />
                          <div style={{ backgroundColor: theme.darkSquare }} />
                          <div style={{ backgroundColor: theme.darkSquare }} />
                          <div style={{ backgroundColor: theme.lightSquare }} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-stone-900">{theme.name}</p>
                          <p className="text-[10px] text-stone-500">
                            {active ? (
                              'Active'
                            ) : unlocked ? (
                              'Owned'
                            ) : (
                              <span className="inline-flex items-center gap-0.5 text-amber-800 font-semibold">
                                <Lock className="h-2.5 w-2.5" /> {theme.cost} Ink
                              </span>
                            )}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opening Badge + Move Notation Ledger */}
              <div className="rounded-2xl border border-amber-900/15 bg-white p-5 shadow-sm">
                {detectedOpening && (
                  <div
                    data-testid="opening-badge"
                    className="mb-3 inline-flex w-full items-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-950"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                    <span className="truncate">
                      {detectedOpening.name} ({detectedOpening.eco})
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between mb-2">
                  <h2 className="font-display text-base font-bold text-stone-900">Move Ledger</h2>
                  <div className="flex items-center gap-2">
                    {chessSnapshot.history.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setReviewOpen(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        <BarChart3 className="h-3 w-3" />
                        Game Review
                      </button>
                    )}
                    <span className="text-xs text-stone-500">
                      {chessSnapshot.history.length} plies
                    </span>
                  </div>
                </div>
                {movePairs.length === 0 ? (
                  <p className="py-4 text-center font-serif text-xs italic text-stone-600">
                    Make your opening move to record notation.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto pr-1 text-xs">
                    <div className="grid grid-cols-[32px_1fr_1fr] gap-y-1 font-mono">
                      {movePairs.map((pair) => (
                        <div key={pair.moveNumber} className="contents">
                          <span className="text-stone-600">{pair.moveNumber}.</span>
                          <span className="font-semibold text-stone-800">{pair.white}</span>
                          <span className="font-semibold text-stone-600">{pair.black ?? ''}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>

          {/* Game Over Modal */}
          {gameOverModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs">
              <div className="relative w-full max-w-md rounded-3xl border border-amber-900/20 bg-[#fffcf5] p-6 shadow-2xl sm:p-7">
                <button
                  type="button"
                  onClick={() => setGameOverModal(null)}
                  className="absolute right-4 top-4 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl ${gameOverModal.outcome === 'win'
                        ? 'bg-emerald-900 text-amber-200'
                        : gameOverModal.outcome === 'loss'
                          ? 'bg-stone-900 text-stone-200'
                          : 'bg-amber-900 text-amber-100'
                      }`}
                  >
                    <Crown className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-2xl font-bold text-stone-900">
                      {gameOverModal.title}
                    </h2>
                    <p className="text-xs text-stone-600">{gameOverModal.subtitle}</p>
                  </div>
                </div>

                {gameOverModal.inkEarned > 0 && (
                  <div className="mt-4 flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <span className="text-sm font-semibold text-emerald-950">Match Reward</span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                      <Sparkles className="h-3.5 w-3.5" />+{gameOverModal.inkEarned} Ink
                    </span>
                  </div>
                )}

                {gameOverModal.unlockedMilestoneQuote && (
                  <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                    <strong className="block font-semibold">New Quote Unlocked in Vault:</strong>
                    <span className="italic">“{gameOverModal.unlockedMilestoneQuote}”</span>
                  </div>
                )}

                <div className="mt-5 rounded-2xl border border-stone-200 bg-white p-4">
                  <p className="font-serif text-sm italic leading-relaxed text-stone-700">
                    “{gameOverModal.quoteText}”
                  </p>
                  <p className="mt-2 text-xs font-semibold text-stone-500">
                    — {gameOverModal.quoteAuthor}
                  </p>
                </div>

                <div className="mt-6 flex flex-wrap gap-2.5">
                  {chessSnapshot.history.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setGameOverModal(null);
                        setReviewOpen(true);
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-900 cursor-pointer"
                    >
                      <BarChart3 className="h-4 w-4" />
                      Game Review
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startNewGame()}
                    className="flex-1 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
                  >
                    Play Again
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Post-Game Review Modal */}
          {reviewOpen && (
            <GameReviewModal moves={chessSnapshot.history} onClose={() => setReviewOpen(false)} />
          )}
        </>
      )}
    </div>
  );
}

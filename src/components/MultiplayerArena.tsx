import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import {
  BarChart3,
  Check,
  Clock,
  Copy,
  Crown,
  Edit3,
  Flag,
  Handshake,
  Loader2,
  LogOut,
  MessageSquare,
  Quote as QuoteIcon,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useGame } from '../context/useGame';
import { useMultiplayerGame } from '../hooks/useMultiplayerGame';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getInviteLink, parseJoinRoomCode } from '../multiplayer/peerTransport';
import {
  TIME_CONTROL_PRESETS,
  type HostColorPreference,
  type TimeControlPreset,
} from '../types/multiplayer';
import {
  focusBoardSquare,
  formatLiveMoveAnnouncement,
  formatSquareAriaLabel,
  getNextSquareFromKey,
} from '../utils/chessA11y';
import { AvatarIcon } from './AvatarIcon';
import { ChessPiece } from './ChessPieces';
import { GameReviewModal } from './GameReviewModal';
import { SanMoveInput } from './SanMoveInput';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

function formatClock(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < 10_000) {
    const secs = (safe / 1000).toFixed(1);
    return `0:0${secs}`.replace('0:010', '0:10');
  }
  const totalSec = Math.ceil(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface MultiplayerArenaProps {
  initialJoinCode?: string;
  onSwitchOfflineMode: (targetMode: 'ai' | 'pass-and-play') => void;
}

export function MultiplayerArena({
  initialJoinCode = '',
  onSwitchOfflineMode,
}: MultiplayerArenaProps) {
  const {
    player,
    publicBadge,
    allQuotes,
    activeTheme,
    setProfileModalOpen,
    pushToast,
  } = useGame();
  const isOnline = useOnlineStatus();

  const isLocalTestTransport =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('transport') === 'local';

  const {
    gameState,
    moveHistory,
    chatMessages,
    pingMs,
    errorMessage,
    isHost,
    activeScholarQuestion,
    scholarFeedback,
    answerScholarQuestion,
    displayClocks,
    createOnlineRoom,
    joinOnlineRoom,
    makeLocalMove,
    sendChatMessage,
    offerDraw,
    respondDraw,
    requestTakeback,
    respondTakeback,
    resignMatch,
    offerRematch,
    acceptRematch,
    leaveRoom,
  } = useMultiplayerGame();

  const [selectedTimeControl, setSelectedTimeControl] = useState<TimeControlPreset>(
    TIME_CONTROL_PRESETS[1]
  );
  const [hostColorPref, setHostColorPref] = useState<HostColorPreference>('random');
  const [scholarsClock, setScholarsClock] = useState<boolean>(false);
  const [joinInput, setJoinInput] = useState<string>(() => parseJoinRoomCode(initialJoinCode));
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [focusedSq, setFocusedSq] = useState<Square>('e2');
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const [draggedFrom, setDraggedFrom] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(
    null
  );
  const [sidebarTab, setSidebarTab] = useState<'moves' | 'chat'>('moves');
  const [chatInput, setChatInput] = useState('');
  const [quotePickerOpen, setQuotePickerOpen] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [dismissedEndModal, setDismissedEndModal] = useState(false);

  const chessSnapshot = useMemo(() => {
    const g = new Chess(gameState.fen);
    return {
      board: g.board(),
      turn: g.turn(),
      inCheck: g.inCheck(),
    };
  }, [gameState.fen]);

  const legalTargets = useMemo(() => {
    const map = new Map<Square, Move>();
    if (!selectedSq || gameState.status !== 'playing') return map;
    if (chessSnapshot.turn !== gameState.localColor) return map;
    const g = new Chess(gameState.fen);
    for (const m of g.moves({ square: selectedSq, verbose: true })) {
      if (!map.has(m.to)) map.set(m.to, m);
    }
    return map;
  }, [chessSnapshot.turn, gameState.fen, gameState.localColor, gameState.status, selectedSq]);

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

  const attemptMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (gameState.status !== 'playing' || chessSnapshot.turn !== gameState.localColor) return false;
    const g = new Chess(gameState.fen);
    const matching = g.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (matching.length === 0) return false;

    if (matching.some((m) => Boolean(m.promotion)) && !promotion) {
      setPendingPromotion({ from, to });
      return true;
    }

    const ok = makeLocalMove(from, to, promotion);
    if (ok) {
      setSelectedSq(null);
      setPendingPromotion(null);
      setDismissedEndModal(false);
    }
    return ok;
  };

  const handleSquareClick = (sq: Square) => {
    if (gameState.status !== 'playing' || pendingPromotion) return;
    if (chessSnapshot.turn !== gameState.localColor) return;

    const g = new Chess(gameState.fen);
    const pieceOnSq = g.get(sq);

    if (selectedSq) {
      if (selectedSq === sq) {
        setSelectedSq(null);
        return;
      }
      if (legalTargets.has(sq)) {
        attemptMove(selectedSq, sq);
        return;
      }
      if (pieceOnSq && pieceOnSq.color === gameState.localColor) {
        setSelectedSq(sq);
        return;
      }
      setSelectedSq(null);
      return;
    }

    if (pieceOnSq && pieceOnSq.color === gameState.localColor) {
      setSelectedSq(sq);
    }
  };

  const unlockedQuotesList = useMemo(
    () => allQuotes.filter((q) => player.unlockedQuotes.includes(q.id)),
    [allQuotes, player.unlockedQuotes]
  );

  const movePairs = useMemo(() => {
    const pairs: { moveNumber: number; white: string; black?: string }[] = [];
    for (let i = 0; i < moveHistory.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: moveHistory[i].san,
        black: moveHistory[i + 1]?.san,
      });
    }
    return pairs;
  }, [moveHistory]);

  const handleCopyInvite = async () => {
    const link = getInviteLink(gameState.roomCode);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedInvite(true);
      pushToast('Invite link copied to clipboard!', 'info');
      window.setTimeout(() => setCopiedInvite(false), 2200);
    } catch {
      pushToast(`Share code: ${gameState.roomCode}`, 'info');
    }
  };

  // 1. LOBBY / CONNECTING VIEW
  if (gameState.status === 'lobby' || gameState.status === 'connecting') {
    const showOfflineWarning = !isOnline && !isLocalTestTransport;

    return (
      <div className="space-y-6">
        {showOfflineWarning && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <div className="flex items-start gap-2.5">
              <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
              <p>
                You are currently offline. Online Friend Matches require an internet
                connection—switch to <strong>Vs. Literary AI</strong> or{' '}
                <strong>Pass &amp; Play</strong> on this device to keep playing offline!
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onSwitchOfflineMode('ai')}
                className="rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Vs. Literary AI
              </button>
              <button
                type="button"
                onClick={() => onSwitchOfflineMode('pass-and-play')}
                className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 cursor-pointer"
              >
                Pass &amp; Play
              </button>
            </div>
          </div>
        )}

        {errorMessage && (
          <div
            data-testid="mp-error-banner"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900"
          >
            {errorMessage}
          </div>
        )}

        {/* Bound Player Profile Card */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-900/15 bg-white p-5 shadow-xs">
          <div>
            <h2 className="font-display text-xl font-bold text-stone-900">
              Play a Friend Online
            </h2>
            <p className="text-xs text-stone-500">
              P2P rooms with verified Ink rewards for signed-in accounts (+15 Win / +10 Draw / +5 Loss after ≥10 moves).
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-amber-900/15 bg-amber-50/60 px-3.5 py-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 text-amber-100">
              <AvatarIcon avatarId={publicBadge.avatarId} className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-stone-900">
                {publicBadge.username}{' '}
                <span className="font-normal text-stone-500">({publicBadge.rating})</span>
              </p>
              <p className="text-[11px] text-amber-900/80">{publicBadge.literaryTitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="ml-2 inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              <Edit3 className="h-3 w-3" />
              Edit Profile
            </button>
          </div>
        </div>

        {/* Two Side-by-Side Cards: Create Match & Join Match */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Create Match Card */}
          <div className="flex flex-col justify-between rounded-3xl border border-amber-900/15 bg-white p-6 shadow-sm">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-amber-800" />
                <h3 className="font-display text-lg font-bold text-stone-900">Create Match</h3>
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                  Time Control
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {TIME_CONTROL_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedTimeControl(preset)}
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${selectedTimeControl.id === preset.id
                          ? 'border-amber-700 bg-amber-50 text-amber-950'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                        }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                  Your Side
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['white', 'random', 'black'] as HostColorPreference[]).map((pref) => (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => setHostColorPref(pref)}
                      className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition cursor-pointer ${hostColorPref === pref
                          ? 'border-stone-900 bg-stone-900 text-white'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                        }`}
                    >
                      {pref}
                    </button>
                  ))}
                </div>
              </div>
              <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="scholars-clock-toggle"
                  checked={scholarsClock}
                  onChange={(e) => setScholarsClock(e.target.checked)}
                  className="mt-0.5 rounded border-stone-300"
                />
                <span>
                  <strong className="block text-stone-900">
                    Scholar&apos;s Clock (Casual Variant)
                  </strong>
                  <span className="text-stone-600">
                    Every 6 plies, a literary question appears for +10s bonus clock time. Unrated,
                    0 Ink.
                  </span>
                </span>
              </label>
            </div>

            <button
              type="button"
              disabled={showOfflineWarning || gameState.status === 'connecting'}
              onClick={() => createOnlineRoom(hostColorPref, selectedTimeControl, scholarsClock)}
              className="mt-6 w-full rounded-xl bg-stone-900 px-5 py-3 text-sm font-semibold text-amber-50 transition hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
            >
              Create Room
            </button>
          </div>

          {/* Join Match Card */}
          <div className="flex flex-col justify-between rounded-3xl border border-amber-900/15 bg-white p-6 shadow-sm">
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-amber-800" />
                <h3 className="font-display text-lg font-bold text-stone-900">Join Match</h3>
              </div>
              <p className="text-xs leading-relaxed text-stone-600">
                Enter your friend’s 6-character Room Code or paste the full invite link.
              </p>
              <div>
                <label
                  htmlFor="mp-room-code-input"
                  className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1.5"
                >
                  Room Code or Invite URL
                </label>
                <input
                  id="mp-room-code-input"
                  type="text"
                  value={joinInput}
                  onChange={(e) => setJoinInput(parseJoinRoomCode(e.target.value))}
                  placeholder="e.g. K7P3QM"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 font-mono text-lg font-bold tracking-widest uppercase text-stone-900 placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-stone-400"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={
                showOfflineWarning ||
                gameState.status === 'connecting' ||
                joinInput.length !== 6
              }
              onClick={() => joinOnlineRoom(joinInput)}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-800 px-5 py-3 text-sm font-semibold text-white transition hover:bg-amber-900 disabled:opacity-40 cursor-pointer"
            >
              {gameState.status === 'connecting' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Connecting to {gameState.roomCode}...</span>
                </>
              ) : (
                <span>Join Room</span>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. WAITING ROOM VIEW
  if (gameState.status === 'waiting_for_guest') {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-amber-900/15 bg-white p-8 text-center shadow-md">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-800">
          <Loader2 className="h-7 w-7 animate-spin" />
        </div>
        <h2 className="mt-4 font-display text-2xl font-bold text-stone-900">
          Waiting for Friend to Join...
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Share this Room Code or Invite Link. Time control:{' '}
          <strong>{gameState.timeControl.label}</strong>
        </p>

        <div className="mt-6 rounded-2xl border border-amber-300 bg-amber-50/70 p-5">
          <span className="text-[11px] font-bold uppercase tracking-widest text-amber-900">
            Room Code
          </span>
          <div
            data-testid="room-code-display"
            className="mt-1 font-mono text-4xl font-bold tracking-[0.25em] text-stone-900"
          >
            {gameState.roomCode}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
          >
            {copiedInvite ? (
              <>
                <Check className="h-4 w-4 text-emerald-400" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                <span>Copy Invite Link</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={leaveRoom}
            className="rounded-xl border border-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            Cancel Room
          </button>
        </div>
      </div>
    );
  }

  // 3. LIVE MATCH VIEW
  const flipped = gameState.localColor === 'b';
  const displayedRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayedFiles = flipped ? [...FILES].reverse() : FILES;

  const opponentColor: 'w' | 'b' = gameState.localColor === 'w' ? 'b' : 'w';
  const myProfileBadge = isHost ? gameState.hostProfile : gameState.guestProfile;
  const oppProfileBadge = isHost ? gameState.guestProfile : gameState.hostProfile;

  const topClockMs = opponentColor === 'w' ? displayClocks.w : displayClocks.b;
  const bottomClockMs = gameState.localColor === 'w' ? displayClocks.w : displayClocks.b;
  const isTimed = gameState.timeControl.initialMs > 0;
  const isTopTicking =
    isTimed && gameState.status === 'playing' && gameState.activeTurn === opponentColor;
  const isBottomTicking =
    isTimed && gameState.status === 'playing' && gameState.activeTurn === gameState.localColor;

  const pingBadgeColor =
    pingMs === null
      ? 'text-stone-500'
      : pingMs < 80
        ? 'text-emerald-600'
        : pingMs < 180
          ? 'text-amber-600'
          : 'text-rose-600';

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      {/* Left: Clocks & Board */}
      <div className="flex flex-col items-center">
        {/* Opponent Header + Top Clock */}
        <div className="mb-3 flex w-full max-w-[580px] items-center justify-between gap-3 rounded-2xl border border-amber-900/15 bg-white px-4 py-2.5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-800 text-amber-100">
              <AvatarIcon avatarId={oppProfileBadge.avatarId} className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-stone-900">
                {oppProfileBadge.username} ({oppProfileBadge.rating}) •{' '}
                {opponentColor === 'w' ? 'White' : 'Black'}
              </p>
              <p className="inline-flex items-center gap-1.5 text-[11px] text-stone-500">
                <Wifi className={`h-3 w-3 ${pingBadgeColor}`} />
                <span>{oppProfileBadge.literaryTitle}</span>
                <span>• {pingMs !== null ? `${pingMs} ms` : `Room ${gameState.roomCode}`}</span>
              </p>
            </div>
          </div>

          {isTimed ? (
            <div
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-mono text-base font-bold tabular-nums ${isTopTicking && topClockMs < 10_000
                  ? 'animate-pulse bg-rose-600 text-white'
                  : isTopTicking
                    ? 'bg-emerald-700 text-white'
                    : 'bg-stone-100 text-stone-800'
                }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatClock(topClockMs)}</span>
            </div>
          ) : (
            <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-600">
              Casual
            </span>
          )}
        </div>

        {/* Reconnecting Notice Banner */}
        {gameState.opponentReconnecting && (
          <div
            data-testid="opponent-reconnecting-banner"
            className="mb-3 flex w-full max-w-[580px] items-center justify-between gap-3 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-2 text-xs text-amber-950"
          >
            <span className="font-semibold">
              Connection interrupted — waiting briefly for opponent to reconnect...
            </span>
          </div>
        )}

        {/* Scholar's Clock Live Trivia Banner */}
        {activeScholarQuestion && (
          <div
            data-testid="scholars-clock-banner"
            className="mb-3 w-full max-w-[580px] rounded-2xl border border-amber-400 bg-amber-50 p-3.5 text-xs shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold uppercase tracking-wider text-amber-900">
                Scholar&apos;s Clock (+10s) •{' '}
                {activeScholarQuestion.forColor === gameState.localColor
                  ? 'Your Question'
                  : 'Opponent Answering...'}
              </span>
            </div>
            <p className="mt-1.5 font-semibold text-stone-900">{activeScholarQuestion.prompt}</p>
            {activeScholarQuestion.forColor === gameState.localColor && (
              <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {activeScholarQuestion.options.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    data-testid={`scholar-opt-${idx}`}
                    onClick={() => answerScholarQuestion(idx)}
                    className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-left font-medium text-stone-800 hover:bg-amber-100 cursor-pointer"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {scholarFeedback && !activeScholarQuestion && (
          <div
            data-testid="scholars-clock-feedback"
            className="mb-3 w-full max-w-[580px] rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900"
          >
            {scholarFeedback}
          </div>
        )}

        {/* Incoming Draw / Takeback Offer Banner */}
        {gameState.pendingDrawOfferFrom &&
          gameState.pendingDrawOfferFrom !== gameState.localColor && (
            <div className="mb-3 flex w-full max-w-[580px] items-center justify-between gap-3 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-xs">
              <span className="font-bold text-amber-950">Your opponent offers a Draw.</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => respondDraw(true)}
                  className="rounded-lg bg-emerald-700 px-3 py-1 font-semibold text-white cursor-pointer"
                >
                  Accept Draw
                </button>
                <button
                  type="button"
                  onClick={() => respondDraw(false)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1 font-semibold text-stone-700 cursor-pointer"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

        {gameState.pendingTakebackFrom &&
          gameState.pendingTakebackFrom !== gameState.localColor && (
            <div className="mb-3 flex w-full max-w-[580px] items-center justify-between gap-3 rounded-2xl border border-amber-400 bg-amber-50 px-4 py-2.5 text-xs">
              <span className="font-bold text-amber-950">
                Your opponent requests a Takeback.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => respondTakeback(true)}
                  className="rounded-lg bg-stone-900 px-3 py-1 font-semibold text-white cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => respondTakeback(false)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1 font-semibold text-stone-700 cursor-pointer"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

        {/* 8x8 Online Board */}
        <div
          ref={boardContainerRef}
          role="group"
          aria-label="Online chess board"
          data-testid="multiplayer-board"
          className="relative w-full max-w-[580px] aspect-square select-none overflow-hidden rounded-2xl border-[6px] shadow-2xl"
          style={{ borderColor: activeTheme.borderColor }}
        >
          <div className="grid h-full w-full grid-cols-8 grid-rows-8">
            {displayedRanks.map((rank, rVisIdx) =>
              displayedFiles.map((file, fVisIdx) => {
                const sq = `${file}${rank}` as Square;
                const boardRow = 8 - Number(rank);
                const boardCol = FILES.indexOf(file);
                const isLight = (boardRow + boardCol) % 2 === 0;
                const piece = chessSnapshot.board[boardRow][boardCol];

                const isSelected = selectedSq === sq;
                const isLegalTarget = legalTargets.has(sq);
                const isLastMoveSq =
                  gameState.lastMove?.from === sq || gameState.lastMove?.to === sq;
                const isCheckSq = kingInCheckSquare === sq;

                return (
                  <div
                    key={sq}
                    data-square={sq}
                    role="button"
                    tabIndex={focusedSq === sq ? 0 : -1}
                    aria-label={formatSquareAriaLabel('Online Square', sq, piece, {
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
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggedFrom && draggedFrom !== sq) {
                        attemptMove(draggedFrom, sq);
                      }
                      setDraggedFrom(null);
                    }}
                    style={{
                      backgroundColor: isLight
                        ? activeTheme.lightSquare
                        : activeTheme.darkSquare,
                    }}
                    className="relative flex items-center justify-center cursor-pointer"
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
                          color: isLight ? activeTheme.darkSquare : activeTheme.lightSquare,
                        }}
                      >
                        {rank}
                      </span>
                    )}
                    {rVisIdx === 7 && (
                      <span
                        className="pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-bold opacity-70"
                        style={{
                          color: isLight ? activeTheme.darkSquare : activeTheme.lightSquare,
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
                          gameState.status === 'playing' &&
                          piece.color === gameState.localColor &&
                          chessSnapshot.turn === gameState.localColor
                        }
                        onDragStart={() => {
                          setDraggedFrom(sq);
                          setSelectedSq(sq);
                        }}
                        onDragEnd={() => setDraggedFrom(null)}
                        className="relative z-10 h-[84%] w-[84%]"
                      >
                        <ChessPiece type={piece.type} color={piece.color} />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Promotion Modal */}
          {pendingPromotion && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-stone-950/60 p-4">
              <div className="w-full max-w-xs rounded-2xl bg-[#fffcf5] p-5 text-center shadow-2xl">
                <h3 className="font-display text-lg font-bold text-stone-900">Promote Pawn</h3>
                <div className="mt-4 grid grid-cols-4 gap-2">
                  {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => attemptMove(pendingPromotion.from, pendingPromotion.to, p)}
                      className="rounded-xl border border-stone-200 bg-white p-2 hover:bg-amber-50 cursor-pointer"
                    >
                      <div className="h-10 w-10 mx-auto">
                        <ChessPiece type={p} color={gameState.localColor} />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Player Bar + Bottom Clock */}
        <div className="mt-3 flex w-full max-w-[580px] items-center justify-between gap-3 rounded-2xl border border-amber-900/15 bg-white px-4 py-2.5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-800 text-amber-50">
              <AvatarIcon avatarId={myProfileBadge.avatarId} className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-bold text-stone-900">
                {myProfileBadge.username} ({myProfileBadge.rating}) •{' '}
                {gameState.localColor === 'w' ? 'White' : 'Black'}
              </p>
              <p className="text-[11px] text-stone-500">
                {gameState.status === 'ended'
                  ? 'Match Ended'
                  : chessSnapshot.turn === gameState.localColor
                    ? 'Your turn to move'
                    : 'Waiting for opponent...'}
              </p>
            </div>
          </div>

          {isTimed ? (
            <div
              className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-mono text-base font-bold tabular-nums ${isBottomTicking && bottomClockMs < 10_000
                  ? 'animate-pulse bg-rose-600 text-white'
                  : isBottomTicking
                    ? 'bg-emerald-700 text-white'
                    : 'bg-stone-100 text-stone-800'
                }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatClock(bottomClockMs)}</span>
            </div>
          ) : (
            <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-600">
              {gameState.timeControl.label}
            </span>
          )}
        </div>

        <div className="sr-only" aria-live="polite" data-testid="mp-live-announcer">
          {formatLiveMoveAnnouncement(moveHistory[moveHistory.length - 1], {
            inCheck: chessSnapshot.inCheck,
            isCheckmate: gameState.gameOverReason === 'checkmate',
            isDraw: gameState.status === 'ended' && gameState.winner === 'draw',
          })}
        </div>

        <SanMoveInput
          fen={gameState.fen}
          disabled={
            gameState.status !== 'playing' || chessSnapshot.turn !== gameState.localColor
          }
          onSubmitMove={attemptMove}
        />
      </div>

      {/* Right Sidebar (Moves | Chat & Quotes) */}
      <aside className="rounded-2xl border border-amber-900/15 bg-white p-5 shadow-sm flex flex-col justify-between min-h-[460px]">
        <div>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-stone-100 p-1 mb-4">
            <button
              type="button"
              onClick={() => setSidebarTab('moves')}
              className={`rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${sidebarTab === 'moves'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
                }`}
            >
              Moves ({moveHistory.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('chat')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition cursor-pointer ${sidebarTab === 'chat'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
                }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chat &amp; Quotes ({chatMessages.length})
            </button>
          </div>

          {sidebarTab === 'moves' ? (
            <div className="space-y-4">
              <div className="h-56 overflow-y-auto rounded-xl border border-stone-100 bg-stone-50/70 p-3 text-xs">
                {movePairs.length === 0 ? (
                  <p className="py-12 text-center font-serif italic text-stone-400">
                    Waiting for 1. e4 or opening move...
                  </p>
                ) : (
                  <div className="grid grid-cols-[32px_1fr_1fr] gap-y-1 font-mono">
                    {movePairs.map((pair) => (
                      <div key={pair.moveNumber} className="contents">
                        <span className="text-stone-400">{pair.moveNumber}.</span>
                        <span className="font-semibold text-stone-800">{pair.white}</span>
                        <span className="font-semibold text-stone-600">{pair.black ?? ''}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {gameState.status === 'playing' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={offerDraw}
                    disabled={gameState.pendingDrawOfferFrom === gameState.localColor}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                  >
                    <Handshake className="h-3.5 w-3.5" />
                    {gameState.pendingDrawOfferFrom === gameState.localColor
                      ? 'Draw Offered'
                      : 'Offer Draw'}
                  </button>
                  <button
                    type="button"
                    onClick={requestTakeback}
                    disabled={
                      moveHistory.length === 0 ||
                      gameState.pendingTakebackFrom === gameState.localColor
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {gameState.pendingTakebackFrom === gameState.localColor
                      ? 'Requested...'
                      : 'Request Takeback'}
                  </button>

                  {!confirmResign ? (
                    <button
                      type="button"
                      onClick={() => setConfirmResign(true)}
                      className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      Resign Match
                    </button>
                  ) : (
                    <div className="col-span-2 flex items-center justify-between rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs">
                      <span className="font-bold text-rose-900">Confirm resign?</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            resignMatch();
                            setConfirmResign(false);
                          }}
                          className="rounded-lg bg-rose-700 px-2.5 py-1 font-semibold text-white cursor-pointer"
                        >
                          Yes, Resign
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmResign(false)}
                          className="rounded-lg bg-white px-2 py-1 font-semibold text-stone-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {gameState.status === 'ended' && (
                <div className="flex flex-col gap-2">
                  {moveHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setReviewOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-900 cursor-pointer"
                    >
                      <BarChart3 className="h-4 w-4" />
                      Analyze Match
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={
                      gameState.pendingRematchFrom === opponentColor
                        ? acceptRematch
                        : offerRematch
                    }
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4" />
                    {gameState.pendingRematchFrom === opponentColor
                      ? 'Accept Rematch (Swap Sides)'
                      : gameState.pendingRematchFrom === gameState.localColor
                        ? 'Rematch Requested...'
                        : 'Rematch (Swap Sides)'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col space-y-3">
              <div className="h-52 overflow-y-auto rounded-xl border border-stone-100 bg-stone-50/70 p-3 space-y-2 text-xs">
                {chatMessages.length === 0 ? (
                  <p className="py-12 text-center font-serif italic text-stone-400">
                    Say hello or share a favorite literary quote!
                  </p>
                ) : (
                  chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-xl px-3 py-2 ${msg.isLocal
                          ? 'ml-6 bg-stone-900 text-amber-50'
                          : 'mr-6 border border-stone-200 bg-white text-stone-800'
                        }`}
                    >
                      <span className="block text-[10px] font-bold opacity-70">
                        {msg.senderName}
                      </span>
                      <p className={msg.quoteAuthor ? 'font-serif italic mt-0.5' : 'mt-0.5'}>
                        {msg.quoteAuthor ? `“${msg.text}”` : msg.text}
                      </p>
                      {msg.quoteAuthor && (
                        <span className="block text-[10px] opacity-70 mt-0.5">
                          — {msg.quoteAuthor}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendChatMessage(chatInput);
                  setChatInput('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="rounded-xl bg-stone-900 px-3 py-2 text-amber-50 hover:bg-stone-800 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>

              <div>
                <button
                  type="button"
                  onClick={() => setQuotePickerOpen((o) => !o)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
                >
                  <QuoteIcon className="h-3.5 w-3.5 text-amber-700" />
                  Send Unlocked Quote
                </button>

                {quotePickerOpen && (
                  <div className="mt-2 max-h-36 overflow-y-auto rounded-xl border border-stone-200 bg-white p-2 space-y-1">
                    {unlockedQuotesList.map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          sendChatMessage(q.text, q.author);
                          setQuotePickerOpen(false);
                        }}
                        className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] text-stone-700 hover:bg-amber-50 cursor-pointer"
                      >
                        <span className="line-clamp-2 font-serif italic">“{q.text}”</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={leaveRoom}
          className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-50 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Leave Room
        </button>
      </aside>

      {/* Post-Game Modal */}
      {gameState.status === 'ended' && !dismissedEndModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs">
          <div className="relative w-full max-w-md rounded-3xl border border-amber-900/20 bg-[#fffcf5] p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setDismissedEndModal(true)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 cursor-pointer"
              aria-label="Close match summary"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-stone-900 text-amber-200">
                <Crown className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-stone-900">
                  {gameState.winner === 'draw'
                    ? 'Match Drawn'
                    : gameState.winner === gameState.localColor
                      ? 'Victory!'
                      : 'Match Concluded'}
                </h2>
                <p className="text-xs capitalize text-stone-600">
                  Reason: {(gameState.gameOverReason ?? 'completed').replace(/_/g, ' ')}
                </p>
              </div>
            </div>

            {gameState.settledNote && (
              <div
                data-testid="settled-ink-banner"
                className={`mt-4 flex items-center justify-between rounded-2xl border px-4 py-3 ${(gameState.inkAwarded ?? 0) > 0
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : 'border-amber-200 bg-amber-50 text-amber-950'
                  }`}
              >
                <span className="text-xs font-semibold">{gameState.settledNote}</span>
                {(gameState.inkAwarded ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                    <Sparkles className="h-3.5 w-3.5" />+{gameState.inkAwarded} Ink
                  </span>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={
                  gameState.pendingRematchFrom === opponentColor ? acceptRematch : offerRematch
                }
                className="flex-1 rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
              >
                {gameState.pendingRematchFrom === opponentColor
                  ? 'Accept Rematch (Swap Sides)'
                  : 'Rematch (Swap Sides)'}
              </button>
              {moveHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setDismissedEndModal(true);
                    setReviewOpen(true);
                  }}
                  className="flex-1 rounded-xl bg-amber-800 px-4 py-2.5 text-xs font-semibold text-white hover:bg-amber-900 cursor-pointer"
                >
                  Analyze Match
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {reviewOpen && (
        <GameReviewModal moves={moveHistory} onClose={() => setReviewOpen(false)} />
      )}
    </div>
  );
}

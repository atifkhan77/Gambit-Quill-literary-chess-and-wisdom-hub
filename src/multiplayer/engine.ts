import { Chess, DEFAULT_POSITION, type Move, type PieceSymbol } from 'chess.js';
import type {
  HostColorPreference,
  MultiplayerGameState,
  PublicPlayerBadge,
  RoomSettings,
  WireMessage,
} from '../types/multiplayer';
import { generateUuid } from '../utils/profileUtils';

export function resolveHostColor(
  pref: HostColorPreference,
  rng: () => number = Math.random
): 'w' | 'b' {
  if (pref === 'white') return 'w';
  if (pref === 'black') return 'b';
  return rng() < 0.5 ? 'w' : 'b';
}

export function createInitialPlayingState(
  settings: RoomSettings,
  guestProfile: PublicPlayerBadge,
  hostColor: 'w' | 'b',
  matchId = generateUuid(),
  nowMs = Date.now()
): MultiplayerGameState {
  return {
    status: 'playing',
    matchId,
    roomCode: settings.roomCode,
    localColor: hostColor,
    hostProfile: settings.hostProfile,
    guestProfile,
    fen: DEFAULT_POSITION,
    lastMove: null,
    whiteTimeMs: settings.timeControl.initialMs,
    blackTimeMs: settings.timeControl.initialMs,
    activeTurn: 'w',
    lastTickTimestamp: nowMs,
    timeControl: settings.timeControl,
    scholarsClock: Boolean(settings.scholarsClock),
    pendingDrawOfferFrom: null,
    pendingTakebackFrom: null,
    pendingRematchFrom: null,
  };
}

export interface HostMoveOutcome {
  accepted: boolean;
  move?: Move;
  nextState?: MultiplayerGameState;
  stateSync?: Extract<WireMessage, { type: 'STATE_SYNC' }>;
  gameOver?: Extract<WireMessage, { type: 'GAME_OVER' }>;
}

/**
 * Authoritative Host move validator & clock updater.
 * Rejects illegal moves cleanly and computes increment + game-over conditions.
 */
export function applyAuthoritativeHostMove(
  chess: Chess,
  state: MultiplayerGameState,
  req: { from: string; to: string; promotion?: string },
  nowMs = Date.now()
): HostMoveOutcome {
  if (state.status !== 'playing') return { accepted: false };

  const moverColor = chess.turn();
  let move: Move;
  try {
    move = chess.move({
      from: req.from,
      to: req.to,
      promotion: (req.promotion as PieceSymbol | undefined) ?? 'q',
    });
  } catch {
    return { accepted: false };
  }
  if (!move) return { accepted: false };

  // Update clocks if timed
  let nextWhiteMs = state.whiteTimeMs;
  let nextBlackMs = state.blackTimeMs;

  if (state.timeControl.initialMs > 0) {
    const elapsed = Math.max(0, nowMs - state.lastTickTimestamp);
    if (moverColor === 'w') {
      nextWhiteMs = Math.max(0, nextWhiteMs - elapsed) + state.timeControl.incrementMs;
    } else {
      nextBlackMs = Math.max(0, nextBlackMs - elapsed) + state.timeControl.incrementMs;
    }
  }

  const lastMove = { from: move.from, to: move.to, san: move.san };
  const nextTurn = chess.turn();
  const nextFen = chess.fen();

  let gameOverReason: MultiplayerGameState['gameOverReason'];
  let winner: MultiplayerGameState['winner'];

  if (chess.isCheckmate()) {
    gameOverReason = 'checkmate';
    winner = moverColor;
  } else if (chess.isStalemate()) {
    gameOverReason = 'stalemate';
    winner = 'draw';
  } else if (chess.isInsufficientMaterial()) {
    gameOverReason = 'insufficient_material';
    winner = 'draw';
  } else if (chess.isDraw()) {
    gameOverReason = 'draw_agreed';
    winner = 'draw';
  }

  const nextStatus: MultiplayerGameState['status'] = gameOverReason ? 'ended' : 'playing';

  const nextState: MultiplayerGameState = {
    ...state,
    status: nextStatus,
    fen: nextFen,
    lastMove,
    whiteTimeMs: nextWhiteMs,
    blackTimeMs: nextBlackMs,
    activeTurn: nextTurn,
    lastTickTimestamp: nowMs,
    gameOverReason,
    winner,
    pendingDrawOfferFrom: null,
    pendingTakebackFrom: null,
  };

  const stateSync: Extract<WireMessage, { type: 'STATE_SYNC' }> = {
    type: 'STATE_SYNC',
    fen: nextFen,
    lastMove,
    whiteTimeMs: nextWhiteMs,
    blackTimeMs: nextBlackMs,
    activeTurn: nextTurn,
    serverTimestamp: nowMs,
  };

  const gameOver: Extract<WireMessage, { type: 'GAME_OVER' }> | undefined =
    gameOverReason && winner
      ? {
          type: 'GAME_OVER',
          matchId: state.matchId,
          reason: gameOverReason,
          winner,
          fen: nextFen,
        }
      : undefined;

  return {
    accepted: true,
    move,
    nextState,
    stateSync,
    gameOver,
  };
}

/**
 * Reverts 1 or 2 plies on `chess` so it returns to `requesterColor`'s turn.
 */
export function applyTakebackOnGame(
  chess: Chess,
  state: MultiplayerGameState,
  requesterColor: 'w' | 'b',
  nowMs = Date.now()
): MultiplayerGameState {
  const history = chess.history();
  if (history.length === 0) return state;

  if (chess.turn() !== requesterColor) {
    // Requester moved most recently -> undo 1 ply
    chess.undo();
  } else if (history.length >= 2) {
    // Opponent already replied -> undo 2 plies
    chess.undo();
    chess.undo();
  } else {
    chess.undo();
  }

  const remaining = chess.history({ verbose: true });
  const prev = remaining[remaining.length - 1];
  const lastMove = prev ? { from: prev.from, to: prev.to, san: prev.san } : null;

  return {
    ...state,
    fen: chess.fen(),
    lastMove,
    activeTurn: chess.turn(),
    lastTickTimestamp: nowMs,
    pendingTakebackFrom: null,
  };
}

/**
 * Builds a fresh rematch state swapping White <-> Black colors.
 */
export function buildRematchState(
  prevState: MultiplayerGameState,
  nextMatchId = generateUuid(),
  nowMs = Date.now()
): MultiplayerGameState {
  return {
    ...prevState,
    status: 'playing',
    matchId: nextMatchId,
    localColor: prevState.localColor === 'w' ? 'b' : 'w',
    fen: DEFAULT_POSITION,
    lastMove: null,
    whiteTimeMs: prevState.timeControl.initialMs,
    blackTimeMs: prevState.timeControl.initialMs,
    activeTurn: 'w',
    lastTickTimestamp: nowMs,
    gameOverReason: undefined,
    winner: undefined,
    inkAwarded: undefined,
    settledNote: undefined,
    pendingDrawOfferFrom: null,
    pendingTakebackFrom: null,
    pendingRematchFrom: null,
  };
}

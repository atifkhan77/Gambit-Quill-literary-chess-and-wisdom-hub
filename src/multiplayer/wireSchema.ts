import { Chess } from 'chess.js';
import { z } from 'zod';
import type { WireMessage } from '../types/multiplayer';

export const MAX_WIRE_MESSAGE_BYTES = 65_536; // 64 KB
export const MAX_WIRE_MESSAGES_PER_SEC = 20;

const SquareSchema = z.string().regex(/^[a-h][1-8]$/);
const PromotionSchema = z.enum(['q', 'r', 'b', 'n']).optional();

const PublicPlayerBadgeSchema = z.object({
  playerId: z.string().min(1).max(120),
  username: z.string().min(1).max(24),
  avatarId: z.enum(['quill', 'knight', 'owl', 'crown', 'lantern', 'rook']),
  rating: z.number().finite().min(100).max(4000),
  literaryTitle: z.string().min(1).max(64),
  title: z.string().min(1).max(32).optional(),
});

const TimeControlPresetSchema = z.object({
  id: z.enum(['bullet_1', 'blitz_3_2', 'rapid_10', 'untimed']),
  label: z.string().min(1).max(60),
  initialMs: z.number().finite().min(0).max(86_400_000),
  incrementMs: z.number().finite().min(0).max(600_000),
});

const LastMoveSchema = z
  .object({
    from: SquareSchema,
    to: SquareSchema,
    san: z.string().min(1).max(20),
  })
  .nullable();

const GameOverReasonSchema = z.enum([
  'checkmate',
  'timeout',
  'resignation',
  'draw_agreed',
  'stalemate',
  'insufficient_material',
  'opponent_disconnected',
]);

const MultiplayerGameStateSchema = z.object({
  status: z.enum(['lobby', 'connecting', 'waiting_for_guest', 'playing', 'ended']),
  matchId: z.string().max(120),
  roomCode: z.string().min(1).max(12),
  localColor: z.enum(['w', 'b']),
  hostProfile: PublicPlayerBadgeSchema,
  guestProfile: PublicPlayerBadgeSchema,
  fen: z.string().min(10).max(200),
  lastMove: LastMoveSchema,
  whiteTimeMs: z.number().finite().min(0).max(86_400_000),
  blackTimeMs: z.number().finite().min(0).max(86_400_000),
  activeTurn: z.enum(['w', 'b']),
  lastTickTimestamp: z.number().finite().nonnegative(),
  timeControl: TimeControlPresetSchema,
  scholarsClock: z.boolean().optional(),
  gameOverReason: GameOverReasonSchema.optional(),
  winner: z.enum(['w', 'b', 'draw']).optional(),
  inkAwarded: z.number().finite().min(0).max(1000).optional(),
  settledNote: z.string().max(200).optional(),
  pendingDrawOfferFrom: z.enum(['w', 'b']).nullable().optional(),
  pendingTakebackFrom: z.enum(['w', 'b']).nullable().optional(),
  pendingRematchFrom: z.enum(['w', 'b']).nullable().optional(),
  opponentReconnecting: z.boolean().optional(),
});

const WireMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('HELLO'),
    guestProfile: PublicPlayerBadgeSchema,
    reconnectToken: z.string().min(8).max(128).optional(),
  }),
  z.object({
    type: z.literal('SEAT_GRANTED'),
    reconnectToken: z.string().min(8).max(128),
  }),
  z.object({
    type: z.literal('ROOM_FULL'),
  }),
  z.object({
    type: z.literal('START_GAME'),
    state: MultiplayerGameStateSchema,
    pgn: z.string().max(20_000).optional(),
  }),
  z.object({
    type: z.literal('MOVE'),
    from: SquareSchema,
    to: SquareSchema,
    promotion: PromotionSchema,
    clientSentAt: z.number().finite().nonnegative(),
  }),
  z.object({
    type: z.literal('STATE_SYNC'),
    fen: z.string().min(10).max(200),
    lastMove: LastMoveSchema,
    whiteTimeMs: z.number().finite().min(0).max(86_400_000),
    blackTimeMs: z.number().finite().min(0).max(86_400_000),
    activeTurn: z.enum(['w', 'b']),
    serverTimestamp: z.number().finite().nonnegative(),
  }),
  z.object({
    type: z.literal('CHAT_OR_QUOTE'),
    senderName: z.string().min(1).max(24),
    text: z.string().min(1).max(500),
    quoteAuthor: z.string().max(80).optional(),
    timestamp: z.number().finite().nonnegative(),
  }),
  z.object({ type: z.literal('OFFER_DRAW') }),
  z.object({ type: z.literal('RESPOND_DRAW'), accept: z.boolean() }),
  z.object({ type: z.literal('REQUEST_TAKEBACK') }),
  z.object({ type: z.literal('RESPOND_TAKEBACK'), accept: z.boolean() }),
  z.object({ type: z.literal('RESIGN') }),
  z.object({ type: z.literal('OFFER_REMATCH') }),
  z.object({ type: z.literal('ACCEPT_REMATCH'), matchId: z.string().min(1).max(120) }),
  z.object({
    type: z.literal('GAME_OVER'),
    matchId: z.string().min(1).max(120),
    reason: GameOverReasonSchema.optional(),
    winner: z.enum(['w', 'b', 'draw']),
    fen: z.string().min(10).max(200),
  }),
  z.object({
    type: z.literal('SCHOLAR_QUESTION'),
    id: z.string().min(1).max(80),
    prompt: z.string().min(1).max(320),
    options: z.array(z.string().min(1).max(200)).min(2).max(4),
    forColor: z.enum(['w', 'b']),
    issuedAt: z.number().finite().nonnegative(),
  }),
  z.object({
    type: z.literal('SCHOLAR_ANSWER'),
    id: z.string().min(1).max(80),
    optionIndex: z.number().int().min(0).max(3),
  }),
  z.object({
    type: z.literal('SCHOLAR_OUTCOME'),
    id: z.string().min(1).max(80),
    forColor: z.enum(['w', 'b']),
    correct: z.boolean(),
    bonusMs: z.number().finite().min(0).max(60_000),
  }),
  z.object({ type: z.literal('PING'), ts: z.number().finite().nonnegative() }),
  z.object({ type: z.literal('PONG'), ts: z.number().finite().nonnegative() }),
]);

const GUEST_TO_HOST_ALLOWED = new Set<WireMessage['type']>([
  'HELLO',
  'MOVE',
  'OFFER_DRAW',
  'RESPOND_DRAW',
  'REQUEST_TAKEBACK',
  'RESPOND_TAKEBACK',
  'RESIGN',
  'OFFER_REMATCH',
  'ACCEPT_REMATCH',
  'SCHOLAR_ANSWER',
  'CHAT_OR_QUOTE',
  'PING',
  'PONG',
]);

const HOST_TO_GUEST_ALLOWED = new Set<WireMessage['type']>([
  'SEAT_GRANTED',
  'ROOM_FULL',
  'START_GAME',
  'STATE_SYNC',
  'GAME_OVER',
  'OFFER_DRAW',
  'RESPOND_DRAW',
  'REQUEST_TAKEBACK',
  'RESPOND_TAKEBACK',
  'RESIGN',
  'OFFER_REMATCH',
  'ACCEPT_REMATCH',
  'SCHOLAR_QUESTION',
  'SCHOLAR_OUTCOME',
  'CHAT_OR_QUOTE',
  'PING',
  'PONG',
]);

export function isAllowedGuestToHostMessage(type: WireMessage['type']): boolean {
  return GUEST_TO_HOST_ALLOWED.has(type);
}

export function isAllowedHostToGuestMessage(type: WireMessage['type']): boolean {
  return HOST_TO_GUEST_ALLOWED.has(type);
}

function isValidFenString(fen: string): boolean {
  try {
    new Chess(fen);
    return true;
  } catch {
    return false;
  }
}

export function parseWireMessage(raw: unknown): WireMessage | null {
  if (!raw || typeof raw !== 'object') return null;

  try {
    const serialized = JSON.stringify(raw);
    if (!serialized || serialized.length > MAX_WIRE_MESSAGE_BYTES) {
      return null;
    }
  } catch {
    return null;
  }

  const parsed = WireMessageSchema.safeParse(raw);
  if (!parsed.success) return null;

  const msg = parsed.data as WireMessage;

  if (msg.type === 'STATE_SYNC') {
    if (!isValidFenString(msg.fen)) return null;
  } else if (msg.type === 'START_GAME') {
    if (!isValidFenString(msg.state.fen)) return null;
  } else if (msg.type === 'GAME_OVER') {
    if (!isValidFenString(msg.fen)) return null;
  }

  return msg;
}

export function createSlidingRateLimiter(limitPerSec = MAX_WIRE_MESSAGES_PER_SEC) {
  const buckets = new Map<string, number[]>();

  return {
    allowMessage(connectionKey: string, now = Date.now()): boolean {
      const prev = buckets.get(connectionKey) ?? [];
      const windowStart = now - 1_000;
      const recent = prev.filter((ts) => ts >= windowStart);
      if (recent.length >= limitPerSec) {
        buckets.set(connectionKey, recent);
        return false;
      }
      recent.push(now);
      buckets.set(connectionKey, recent);
      return true;
    },
    clear(connectionKey: string): void {
      buckets.delete(connectionKey);
    },
  };
}

const SEAT_STORAGE_PREFIX = 'gq_mp_seat_token_v1:';

export function readGuestSeatToken(roomCode: string): string | undefined {
  if (typeof window === 'undefined' || !roomCode) return undefined;
  try {
    return window.sessionStorage.getItem(`${SEAT_STORAGE_PREFIX}${roomCode.toUpperCase()}`) ?? undefined;
  } catch {
    return undefined;
  }
}

export function saveGuestSeatToken(roomCode: string, token: string): void {
  if (typeof window === 'undefined' || !roomCode || !token) return;
  try {
    window.sessionStorage.setItem(`${SEAT_STORAGE_PREFIX}${roomCode.toUpperCase()}`, token);
  } catch {
    // Ignore storage restriction
  }
}

export function clearGuestSeatToken(roomCode: string): void {
  if (typeof window === 'undefined' || !roomCode) return;
  try {
    window.sessionStorage.removeItem(`${SEAT_STORAGE_PREFIX}${roomCode.toUpperCase()}`);
  } catch {
    // Ignore
  }
}

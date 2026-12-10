import { Chess, DEFAULT_POSITION } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  applyAuthoritativeHostMove,
  applyTakebackOnGame,
  buildRematchState,
  createInitialPlayingState,
} from '../engine';
import {
  TIME_CONTROL_PRESETS,
  type PublicPlayerBadge,
  type RoomSettings,
} from '../../types/multiplayer';
import {
  createSlidingRateLimiter,
  isAllowedGuestToHostMessage,
  isAllowedHostToGuestMessage,
  parseWireMessage,
} from '../wireSchema';

const HOST_BADGE: PublicPlayerBadge = {
  playerId: 'host-1',
  username: 'HostPlayer',
  avatarId: 'crown',
  rating: 1300,
  literaryTitle: 'Keeper of Gambits',
};

const GUEST_BADGE: PublicPlayerBadge = {
  playerId: 'guest-1',
  username: 'GuestPlayer',
  avatarId: 'knight',
  rating: 1220,
  literaryTitle: 'Studious Tactician',
};

describe('Multiplayer Wire Schema, Role Authorization, Rate Limiter & Engine', () => {
  it('validates legal wire messages and rejects oversized, invalid-FEN, or malformed frames', () => {
    const okMove = parseWireMessage({
      type: 'MOVE',
      from: 'e2',
      to: 'e4',
      clientSentAt: Date.now(),
    });
    expect(okMove?.type).toBe('MOVE');

    const okFull = parseWireMessage({
      type: 'ROOM_FULL',
      reason: 'Room already occupied',
    });
    expect(okFull?.type).toBe('ROOM_FULL');

    // Invalid square format rejected
    expect(
      parseWireMessage({
        type: 'MOVE',
        from: 'z9',
        to: 'e4',
        clientSentAt: Date.now(),
      })
    ).toBeNull();

    // Oversized string frame (>16 KB) rejected
    expect(
      parseWireMessage({
        type: 'CHAT_OR_QUOTE',
        senderName: 'Guest',
        text: 'a'.repeat(20_000),
        timestamp: Date.now(),
      })
    ).toBeNull();

    // Invalid FEN in STATE_SYNC rejected
    expect(
      parseWireMessage({
        type: 'STATE_SYNC',
        fen: 'not-a-valid-fen',
        lastMove: null,
        whiteTimeMs: 5000,
        blackTimeMs: 5000,
        activeTurn: 'w',
        serverTimestamp: Date.now(),
      })
    ).toBeNull();

    // Negative clock time rejected
    expect(
      parseWireMessage({
        type: 'STATE_SYNC',
        fen: DEFAULT_POSITION,
        lastMove: null,
        whiteTimeMs: -100,
        blackTimeMs: 5000,
        activeTurn: 'w',
        serverTimestamp: Date.now(),
      })
    ).toBeNull();
  });

  it('enforces directional message authorization between host and guest', () => {
    expect(isAllowedGuestToHostMessage('MOVE')).toBe(true);
    expect(isAllowedGuestToHostMessage('HELLO')).toBe(true);
    expect(isAllowedGuestToHostMessage('RESIGN')).toBe(true);

    // Guest MUST NOT spoof authoritative host messages
    expect(isAllowedGuestToHostMessage('GAME_OVER')).toBe(false);
    expect(isAllowedGuestToHostMessage('STATE_SYNC')).toBe(false);
    expect(isAllowedGuestToHostMessage('START_GAME')).toBe(false);
    expect(isAllowedGuestToHostMessage('SEAT_GRANTED')).toBe(false);
    expect(isAllowedGuestToHostMessage('ROOM_FULL')).toBe(false);

    // Host-to-guest direction
    expect(isAllowedHostToGuestMessage('STATE_SYNC')).toBe(true);
    expect(isAllowedHostToGuestMessage('START_GAME')).toBe(true);
    expect(isAllowedHostToGuestMessage('HELLO')).toBe(false);
  });

  it('throttles spam frames above the sliding window threshold', () => {
    const limiter = createSlidingRateLimiter(5);
    const t0 = 1_000_000;

    for (let i = 0; i < 5; i++) {
      expect(limiter.allowMessage('conn-1', t0 + i * 50)).toBe(true);
    }
    expect(limiter.allowMessage('conn-1', t0 + 300)).toBe(false);
    // Different connection has independent quota
    expect(limiter.allowMessage('conn-2', t0 + 300)).toBe(true);

    // Resets once 1,000ms window slides past
    expect(limiter.allowMessage('conn-1', t0 + 1_100)).toBe(true);
  });

  it('validates moves, applies clock increments, supports takeback rollback, and swaps colors on rematch', () => {
    const blitz = TIME_CONTROL_PRESETS[1]; // 3 | 2
    const settings: RoomSettings = {
      roomCode: 'AB12CD',
      hostProfile: HOST_BADGE,
      hostColorPref: 'white',
      timeControl: blitz,
    };
    const startTs = 100_000;
    const init = createInitialPlayingState(settings, GUEST_BADGE, 'w', 'match-1', startTs);
    const chess = new Chess();

    // Reject illegal white move e2 -> e5
    const illegal = applyAuthoritativeHostMove(chess, init, { from: 'e2', to: 'e5' }, startTs + 1000);
    expect(illegal.accepted).toBe(false);

    // Play legal 1. e4 by white after 3s
    const move1 = applyAuthoritativeHostMove(chess, init, { from: 'e2', to: 'e4' }, startTs + 3_000);
    expect(move1.accepted).toBe(true);
    expect(move1.nextState?.activeTurn).toBe('b');
    expect(move1.nextState?.whiteTimeMs).toBe(blitz.initialMs - 3_000 + blitz.incrementMs);

    // Play 1... e5 by black after 2s
    const move2 = applyAuthoritativeHostMove(
      chess,
      move1.nextState!,
      { from: 'e7', to: 'e5' },
      startTs + 5_000
    );
    expect(move2.accepted).toBe(true);

    // Takeback by White reverts 2 plies (returning to White's turn with starting position)
    const rolledBack = applyTakebackOnGame(chess, move2.nextState!, 'w', startTs + 6_000);
    expect(chess.history()).toHaveLength(0);
    expect(rolledBack.activeTurn).toBe('w');

    // Rematch swaps colors and issues a distinct matchId
    const rematch = buildRematchState(move2.nextState!);
    expect(rematch.localColor).toBe('b');
    expect(rematch.matchId).not.toBe(init.matchId);
    expect(rematch.fen).toBe(DEFAULT_POSITION);
  });
});

import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { TIME_CONTROL_PRESETS, type PublicPlayerBadge } from '../../types/multiplayer';
import {
  applyAuthoritativeHostMove,
  applyTakebackOnGame,
  buildRematchState,
  createInitialPlayingState,
  resolveHostColor,
} from '../engine';
import {
  generateRoomCode,
  parseJoinRoomCode,
  ROOM_CODE_ALPHABET,
} from '../peerTransport';

const HOST_BADGE: PublicPlayerBadge = {
  playerId: 'host-uuid-1',
  username: 'Alice',
  avatarId: 'quill',
  rating: 1200,
  literaryTitle: 'Apprentice Scribe',
};

const GUEST_BADGE: PublicPlayerBadge = {
  playerId: 'guest-uuid-2',
  username: 'Bob',
  avatarId: 'knight',
  rating: 1220,
  literaryTitle: 'Studious Tactician',
};

describe('Multiplayer Protocol & Authoritative Host Engine', () => {
  it('generates unambiguous 6-character room codes and parses ?join= URLs', () => {
    for (let i = 0; i < 25; i++) {
      const code = generateRoomCode();
      expect(code).toHaveLength(6);
      for (const ch of code) {
        expect(ROOM_CODE_ALPHABET.includes(ch)).toBe(true);
      }
      expect(code).not.toMatch(/[01OI]/);
    }

    expect(parseJoinRoomCode('k7p3qm')).toBe('K7P3QM');
    expect(parseJoinRoomCode('https://gambitquill.app/?join=ab29cd')).toBe('AB29CD');
    expect(parseJoinRoomCode('?room=xy78zw')).toBe('XY78ZW');
  });

  it('rejects illegal moves and updates legal moves + clock increments on Host', () => {
    const blitz = TIME_CONTROL_PRESETS[1]; // 3 | 2 (180_000ms, +2_000ms)
    const settings = {
      roomCode: 'AB23CD',
      hostProfile: HOST_BADGE,
      hostColorPref: 'white' as const,
      timeControl: blitz,
    };
    const hostColor = resolveHostColor(settings.hostColorPref);
    expect(hostColor).toBe('w');

    const chess = new Chess();
    const state = createInitialPlayingState(settings, GUEST_BADGE, hostColor, 'match-1', 1000);

    // Illegal move (e2 -> e5) must be rejected
    const illegal = applyAuthoritativeHostMove(chess, state, { from: 'e2', to: 'e5' }, 3000);
    expect(illegal.accepted).toBe(false);
    expect(chess.turn()).toBe('w');

    // Legal move (e2 -> e4) after 5s elapsed: 180_000 - 5_000 + 2_000 = 177_000ms
    const legal = applyAuthoritativeHostMove(chess, state, { from: 'e2', to: 'e4' }, 6000);
    expect(legal.accepted).toBe(true);
    expect(legal.nextState?.activeTurn).toBe('b');
    expect(legal.nextState?.whiteTimeMs).toBe(177_000);
    expect(legal.nextState?.blackTimeMs).toBe(180_000);
    expect(legal.stateSync?.lastMove?.san).toBe('e4');
  });

  it('swaps colors cleanly on rematch and rolls back plies on takeback', () => {
    const casual = TIME_CONTROL_PRESETS[3];
    const settings = {
      roomCode: 'ZX98YQ',
      hostProfile: HOST_BADGE,
      hostColorPref: 'white' as const,
      timeControl: casual,
    };
    const chess = new Chess();
    let state = createInitialPlayingState(settings, GUEST_BADGE, 'w', 'match-1', 1000);

    // 1. e4 e5
    state = applyAuthoritativeHostMove(chess, state, { from: 'e2', to: 'e4' }, 2000).nextState!;
    state = applyAuthoritativeHostMove(chess, state, { from: 'e7', to: 'e5' }, 3000).nextState!;
    expect(chess.history()).toHaveLength(2);

    // White requests takeback when it's White's turn -> rolls back 2 plies
    const afterTakeback = applyTakebackOnGame(chess, state, 'w', 4000);
    expect(chess.history()).toHaveLength(0);
    expect(afterTakeback.activeTurn).toBe('w');
    expect(afterTakeback.lastMove).toBeNull();

    // Rematch swaps localColor ('w' <-> 'b') and assigns a new matchId
    const rematch = buildRematchState(afterTakeback, 'match-2', 5000);
    expect(rematch.localColor).toBe('b');
    expect(rematch.matchId).toBe('match-2');
    expect(rematch.status).toBe('playing');
    expect(rematch.activeTurn).toBe('w');
  });
});

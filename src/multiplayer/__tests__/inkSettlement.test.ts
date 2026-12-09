import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import type { PlayerState } from '../../types/game';
import type { PublicPlayerBadge } from '../../types/multiplayer';
import {
  createDefaultProfile,
  exportProfileBackupJson,
  parseAndMergeProfileBackup,
  settleMultiplayerMatchInState,
} from '../../utils/profileUtils';

function makeBaseState(username = 'GrandmasterAtif'): PlayerState {
  return {
    ink: 25,
    readChapters: [],
    masteredChapters: [],
    unlockedQuotes: ['q-strat-default'],
    favoriteQuotes: [],
    unlockedThemes: ['classic-wood'],
    activeThemeId: 'classic-wood',
    unlockedPersonaIds: ['aurelius', 'holmes'],
    activePersonaId: 'aurelius',
    solvedPuzzleIds: [],
    tacticsRating: 800,
    chessStats: { wins: 0, losses: 0, draws: 0 },
    readerPreferences: { fontSize: 'medium', paperTheme: 'sepia' },
    customBooks: [],
    customQuotes: [],
    generatorConfig: {
      mode: 'auto',
      webLlmModel: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
      geminiApiKey: '',
      questionCount: 4,
    },
    profile: createDefaultProfile(username),
  };
}

const OPPONENT: PublicPlayerBadge = {
  playerId: 'opp-123',
  username: 'Challenger',
  avatarId: 'knight',
  rating: 1200,
  literaryTitle: 'Apprentice Scribe',
};

function makeFourPlyPgn(): string {
  const g = new Chess();
  g.move('e4');
  g.move('e5');
  g.move('Nf3');
  g.move('Nc6');
  return g.pgn();
}

describe('Multiplayer Ink Settlement & Profile Backup', () => {
  it('awards +15 Ink for win, +10 for draw, +5 for loss and logs to inkLedger', () => {
    const pgn = makeFourPlyPgn();
    const s0 = makeBaseState();

    const winRes = settleMultiplayerMatchInState(s0, {
      matchId: 'match-win',
      result: 'win',
      reason: 'checkmate',
      opponentProfile: OPPONENT,
      playerColor: 'w',
      pgn,
    });
    expect(winRes.inkAwarded).toBe(15);
    expect(winRes.nextState.ink).toBe(40);
    expect(winRes.nextState.profile.inkLedger[0].amount).toBe(15);
    expect(winRes.nextState.profile.recentMatches[0].matchId).toBe('match-win');

    const drawRes = settleMultiplayerMatchInState(winRes.nextState, {
      matchId: 'match-draw',
      result: 'draw',
      reason: 'draw_agreed',
      opponentProfile: OPPONENT,
      playerColor: 'b',
      pgn,
    });
    expect(drawRes.inkAwarded).toBe(10);
    expect(drawRes.nextState.ink).toBe(50);

    const lossRes = settleMultiplayerMatchInState(drawRes.nextState, {
      matchId: 'match-loss',
      result: 'loss',
      reason: 'resignation',
      opponentProfile: OPPONENT,
      playerColor: 'w',
      pgn,
    });
    expect(lossRes.inkAwarded).toBe(5);
    expect(lossRes.nextState.ink).toBe(55);
    expect(lossRes.nextState.profile.inkLedger).toHaveLength(3);
  });

  it('is idempotent per matchId (prevents duplicate Ink payouts)', () => {
    const pgn = makeFourPlyPgn();
    const s0 = makeBaseState();

    const first = settleMultiplayerMatchInState(s0, {
      matchId: 'unique-match-1',
      result: 'win',
      reason: 'resignation',
      opponentProfile: OPPONENT,
      playerColor: 'w',
      pgn,
    });
    expect(first.inkAwarded).toBe(15);
    expect(first.alreadySettled).toBe(false);

    const duplicate = settleMultiplayerMatchInState(first.nextState, {
      matchId: 'unique-match-1',
      result: 'win',
      reason: 'resignation',
      opponentProfile: OPPONENT,
      playerColor: 'w',
      pgn,
    });
    expect(duplicate.inkAwarded).toBe(0);
    expect(duplicate.alreadySettled).toBe(true);
    expect(duplicate.nextState.ink).toBe(40);
    expect(duplicate.nextState.profile.inkLedger).toHaveLength(1);
  });

  it('enforces the <4 plies anti-farm guard by awarding 0 Ink', () => {
    const g = new Chess();
    g.move('e4');
    g.move('e5'); // only 2 plies
    const shortPgn = g.pgn();

    const s0 = makeBaseState();
    const res = settleMultiplayerMatchInState(s0, {
      matchId: 'short-match-1',
      result: 'win',
      reason: 'resignation',
      opponentProfile: OPPONENT,
      playerColor: 'w',
      pgn: shortPgn,
    });

    expect(res.tooShort).toBe(true);
    expect(res.inkAwarded).toBe(0);
    expect(res.nextState.ink).toBe(25);
    expect(res.nextState.profile.settledMatchIds).toContain('short-match-1');
  });

  it('exports and restores profile JSON backups accurately', () => {
    const pgn = makeFourPlyPgn();
    const s0 = makeBaseState('ArchivistPrime');
    const settled = settleMultiplayerMatchInState(s0, {
      matchId: 'backup-match-99',
      result: 'win',
      reason: 'checkmate',
      opponentProfile: OPPONENT,
      playerColor: 'w',
      pgn,
    }).nextState;

    const json = exportProfileBackupJson(settled);
    const freshDeviceState = makeBaseState('NewDevicePlayer');
    const restored = parseAndMergeProfileBackup(json, freshDeviceState);

    expect(restored.ink).toBe(40);
    expect(restored.profile.username).toBe('ArchivistPrime');
    expect(restored.profile.settledMatchIds).toContain('backup-match-99');
    expect(restored.profile.recentMatches).toHaveLength(1);
  });
});

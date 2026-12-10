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

function makeTwentyPlyPgn(): string {
  const g = new Chess();
  const moves = [
    'e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7',
    'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O', 'h3', 'Nb8', 'd4', 'Nbd7',
  ];
  for (const m of moves) {
    g.move(m);
  }
  return g.pgn();
}

describe('Multiplayer Ink Settlement & Profile Backup', () => {
  it('awards +15 Ink for win, +10 for draw, +5 for loss when >= 20 plies and signed in', () => {
    const pgn = makeTwentyPlyPgn();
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

  it('withholds online Ink rewards for guest / local profiles', () => {
    const pgn = makeTwentyPlyPgn();
    const s0 = makeBaseState();

    const guestRes = settleMultiplayerMatchInState(
      s0,
      {
        matchId: 'guest-match-1',
        result: 'win',
        reason: 'checkmate',
        opponentProfile: OPPONENT,
        playerColor: 'w',
        pgn,
      },
      { isGuestOrLocal: true }
    );

    expect(guestRes.guestRestricted).toBe(true);
    expect(guestRes.inkAwarded).toBe(0);
    expect(guestRes.nextState.ink).toBe(25);
    expect(guestRes.nextState.profile.settledMatchIds).toContain('guest-match-1');
  });

  it('is idempotent per matchId (prevents duplicate Ink payouts)', () => {
    const pgn = makeTwentyPlyPgn();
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

  it('enforces the <20 plies anti-farm guard by awarding 0 Ink', () => {
    const g = new Chess();
    g.move('e4');
    g.move('e5');
    g.move('Nf3');
    g.move('Nc6'); // 4 plies (< 20 plies)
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

  it('restores full state onto a fresh local profile and strips secrets from backups', () => {
    const pgn = makeTwentyPlyPgn();
    const s0 = makeBaseState('ArchivistPrime');
    const stateWithInjectedSecret = {
      ...s0,
      generatorConfig: {
        ...s0.generatorConfig,
        geminiApiKey: 'AIza-secret-should-never-export',
      } as PlayerState['generatorConfig'],
    };

    const settled = settleMultiplayerMatchInState(stateWithInjectedSecret, {
      matchId: 'backup-match-99',
      result: 'win',
      reason: 'checkmate',
      opponentProfile: OPPONENT,
      playerColor: 'w',
      pgn,
    }).nextState;

    const json = exportProfileBackupJson(settled);
    expect(json).not.toContain('AIza-secret-should-never-export');

    const freshDeviceState = makeBaseState('NewDevicePlayer');
    const restored = parseAndMergeProfileBackup(json, freshDeviceState);

    expect(restored.ink).toBe(40);
    expect(restored.profile.username).toBe('ArchivistPrime');
    expect(restored.profile.settledMatchIds).toContain('backup-match-99');
    expect(restored.profile.recentMatches).toHaveLength(1);
    expect(restored.profile.restoredFromBackup).toBe(true);
  });

  it('blocks Ink and unlock inflation on existing or cloud profiles while merging reading progress', () => {
    const sSource = makeBaseState('ForgedSource');
    sSource.ink = 9_999;
    sSource.readChapters = ['ch-1', 'ch-2'];
    sSource.masteredChapters = ['ch-1'];
    sSource.unlockedThemes = ['classic-wood', 'royal-parchment', 'obsidian-marble'];
    sSource.unlockedPersonaIds = ['aurelius', 'holmes', 'moriarty'];
    sSource.profile.inkLedger = [
      { id: 'tx-1', timestamp: Date.now(), amount: 500, reason: 'Forged' },
    ];
    const backupJson = exportProfileBackupJson(sSource);

    // Case A: Existing local profile (already has an inkLedger entry)
    const existingLocal = makeBaseState('ExistingLocal');
    existingLocal.profile.inkLedger = [
      { id: 'local-1', timestamp: Date.now(), amount: 10, reason: 'Real earn' },
    ];
    const mergedLocal = parseAndMergeProfileBackup(backupJson, existingLocal);
    expect(mergedLocal.ink).toBe(25);
    expect(mergedLocal.unlockedThemes).toEqual(['classic-wood']);
    expect(mergedLocal.unlockedPersonaIds).toEqual(['aurelius', 'holmes']);
    expect(mergedLocal.readChapters).toEqual(['ch-1', 'ch-2']);
    expect(mergedLocal.masteredChapters).toEqual(['ch-1']);

    // Case B: Cloud account (always ignores incoming economy even when inkLedger is empty)
    const freshCloud = makeBaseState('CloudUser');
    const mergedCloud = parseAndMergeProfileBackup(backupJson, freshCloud, {
      isCloudAccount: true,
    });
    expect(mergedCloud.ink).toBe(25);
    expect(mergedCloud.unlockedThemes).toEqual(['classic-wood']);
    expect(mergedCloud.readChapters).toEqual(['ch-1', 'ch-2']);
  });

  it('rejects malformed, negative-Ink, or unparseable backup JSON', () => {
    const base = makeBaseState('Target');
    expect(() => parseAndMergeProfileBackup('not-json', base)).toThrow(/could not parse JSON/i);
    expect(() => parseAndMergeProfileBackup('{"schemaVersion":2,"state":{}}', base)).toThrow(
      /malformed/i
    );

    const validJson = exportProfileBackupJson(base);
    const tampered = JSON.parse(validJson) as { state: { ink: number } };
    tampered.state.ink = -50;
    expect(() => parseAndMergeProfileBackup(JSON.stringify(tampered), base)).toThrow(
      /malformed/i
    );
  });
});

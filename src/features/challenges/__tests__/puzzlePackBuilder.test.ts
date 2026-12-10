import { describe, expect, it } from 'vitest';
import {
  buildBalancedPuzzlePack,
  pickPrimaryTheme,
  withBuiltInPuzzles,
} from '../../../../scripts/build-puzzle-pack';
import { CHAPTER_CHALLENGES, pickChallengePuzzle } from '../../../data/chapterChallenges';
import { TACTICS_PUZZLES } from '../../../data/puzzlesData';
import type { TacticsPuzzle } from '../../../types/game';

const ROW =
  '00sHx,q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17,e8d7 a2e6 d7d8 f7f8,1760,80,90,100,mate mateIn2 middlegame short,https://lichess.org/test,';

function lichessPuzzle(id: string, themes: string[]): TacticsPuzzle {
  return {
    id: `lichess:${id}`,
    title: 'x',
    theme: themes[0],
    themes,
    fen: '8/8/8/8/8/8/8/K6k w - - 0 1',
    solutionUci: ['a1a2'],
    rating: 1200,
    rewardInk: 5,
    explanation: 'x',
  };
}

describe('puzzle pack builder', () => {
  it('labels puzzles by tactical motif, not by the alphabetically-first theme', () => {
    expect(pickPrimaryTheme(['advantage', 'fork', 'middlegame', 'short'])).toBe('fork');
    expect(pickPrimaryTheme(['crushing', 'endgame', 'skewer'])).toBe('skewer');
    expect(pickPrimaryTheme(['advantage', 'long'])).toBe('advantage');
  });

  it('builds a pack from CSV text and skips the header and bad rows', () => {
    const csv = ['PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags', ROW, 'garbage'].join('\n');
    const pack = buildBalancedPuzzlePack(csv, 10);
    expect(pack.map((p) => p.id)).toEqual(['lichess:00sHx']);
    expect(pack[0].theme).toBe('Mate In2');
  });

  it('always keeps the built-in puzzles, without duplicates', () => {
    const merged = withBuiltInPuzzles([lichessPuzzle('a', ['fork']), TACTICS_PUZZLES[0]]);
    for (const p of TACTICS_PUZZLES) expect(merged.some((m) => m.id === p.id)).toBe(true);
    expect(merged.length).toBe(TACTICS_PUZZLES.length + 1);
  });
});

describe('pickChallengePuzzle', () => {
  const challenge = CHAPTER_CHALLENGES[0];

  it('falls back to the curated built-in puzzle when no themed Lichess puzzle exists', () => {
    expect(pickChallengePuzzle(challenge, TACTICS_PUZZLES)?.id).toBe(challenge.puzzleId);
  });

  it('prefers the Lichess puzzle sharing the most theme tags, deterministically', () => {
    const pool = [
      ...TACTICS_PUZZLES,
      lichessPuzzle('one-tag', [challenge.themeTags[0]]),
      ...(challenge.themeTags.length > 1
        ? [lichessPuzzle('all-tags', [...challenge.themeTags])]
        : []),
      lichessPuzzle('unrelated', ['zugzwang']),
    ];
    const first = pickChallengePuzzle(challenge, pool);
    const second = pickChallengePuzzle(challenge, [...pool].reverse());
    expect(first?.id).toBe(second?.id);
    expect(first?.id).toBe(challenge.themeTags.length > 1 ? 'lichess:all-tags' : 'lichess:one-tag');
  });

  it('spreads chapters across different puzzles when many match', () => {
    const pool = Array.from({ length: 200 }, (_, i) =>
      lichessPuzzle(`p${String(i).padStart(3, '0')}`, Array.from(new Set(CHAPTER_CHALLENGES.flatMap((c) => c.themeTags))))
    );
    const picked = new Set(CHAPTER_CHALLENGES.map((c) => pickChallengePuzzle(c, pool)?.id));
    expect(picked.size).toBeGreaterThanOrEqual(CHAPTER_CHALLENGES.length - 2);
  });
});

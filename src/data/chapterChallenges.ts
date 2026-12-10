export interface ChapterChallengeSpec {
  bookId: string;
  chapterId: string;
  puzzleId: string;
  themeTags: string[];
  linkSentence: string;
}

export const CHAPTER_CHALLENGES: ChapterChallengeSpec[] = [
  {
    bookId: 'book-quiet-strategy',
    chapterId: 'strat-ch1',
    puzzleId: 'pz-scholar-mate-1',
    themeTags: ['mateIn1', 'kingsideAttack'],
    linkSentence: 'Quietly aiming both Queen and Bishop at the weakest square mirrors patient positional pressure.',
  },
  {
    bookId: 'book-quiet-strategy',
    chapterId: 'strat-ch2',
    puzzleId: 'pz-knight-fork-1',
    themeTags: ['fork', 'knight'],
    linkSentence: 'Centralizing a knight turns a calm outpost into a double attack that wins material.',
  },
  {
    bookId: 'book-quiet-strategy',
    chapterId: 'strat-ch3',
    puzzleId: 'pz-skewer-1',
    themeTags: ['skewer', 'endgame'],
    linkSentence: 'Endgame geometry rewards patient rook alignment along an open file.',
  },
  {
    bookId: 'book-stoic-mind',
    chapterId: 'stoic-ch1',
    puzzleId: 'pz-back-rank-1',
    themeTags: ['mateIn1', 'backRankMate'],
    linkSentence: 'Discipline on the eighth rank punishes an unguarded king before panic sets in.',
  },
  {
    bookId: 'book-stoic-mind',
    chapterId: 'stoic-ch2',
    puzzleId: 'pz-royal-fork-check',
    themeTags: ['fork', 'royalFork'],
    linkSentence: 'Acting with clarity at the decisive moment forces the opponent to surrender a rook.',
  },
  {
    bookId: 'book-stoic-mind',
    chapterId: 'stoic-ch3',
    puzzleId: 'pz-smothered-2',
    themeTags: ['mateIn1', 'arabianMate'],
    linkSentence: 'Even two pieces working in stoic harmony can seal a cornered king.',
  },
  {
    bookId: 'book-clockwork-detective',
    chapterId: 'clock-ch1',
    puzzleId: 'pz-knight-fork-1',
    themeTags: ['fork', 'knight'],
    linkSentence: 'Every loose piece on the board is a clue waiting for a fork.',
  },
  {
    bookId: 'book-clockwork-detective',
    chapterId: 'clock-ch2',
    puzzleId: 'pz-royal-fork-check',
    themeTags: ['fork', 'royalFork'],
    linkSentence: 'Eliminate the king’s safe squares and the rook falls by deduction.',
  },
  {
    bookId: 'book-clockwork-detective',
    chapterId: 'clock-ch3',
    puzzleId: 'pz-back-rank-1',
    themeTags: ['mateIn1', 'backRankMate'],
    linkSentence: 'Inspect the back rank carefully—locked pawns often conceal a fatal motive.',
  },
  {
    bookId: 'book-immortal-games',
    chapterId: 'immortal-ch-1',
    puzzleId: 'pz-smothered-2',
    themeTags: ['mateIn1', 'arabianMate'],
    linkSentence: 'Like Anderssen’s light pieces, rook and knight coordinate to weave a mating net.',
  },
  {
    bookId: 'book-immortal-games',
    chapterId: 'immortal-ch-2',
    puzzleId: 'pz-scholar-mate-1',
    themeTags: ['mateIn1', 'kingsideAttack'],
    linkSentence: 'Seize the initiative on the f7 focal point before the defender can consolidate.',
  },
  {
    bookId: 'book-immortal-games',
    chapterId: 'immortal-ch-3',
    puzzleId: 'pz-skewer-1',
    themeTags: ['skewer', 'endgame'],
    linkSentence: 'Morphy’s open-file mastery lives on in this clean eighth-rank skewer.',
  },
];

export function getChapterChallenge(
  bookId: string,
  chapterId: string
): ChapterChallengeSpec | undefined {
  return CHAPTER_CHALLENGES.find((c) => c.bookId === bookId && c.chapterId === chapterId);
}

/** Small deterministic string hash (FNV-1a), so a chapter always gets the same puzzle. */
function hashString(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Picks the puzzle for a chapter challenge.
 * Prefers a Lichess pack puzzle that shares the most theme tags with the challenge,
 * chosen deterministically per chapter. Falls back to the curated built-in puzzle,
 * then to the first puzzle, so the card always has something to show.
 */
export function pickChallengePuzzle<T extends { id: string; themes?: string[] }>(
  challenge: ChapterChallengeSpec,
  puzzles: T[]
): T | undefined {
  let bestScore = 0;
  let candidates: T[] = [];
  for (const p of puzzles) {
    if (!p.id.startsWith('lichess:') || !p.themes) continue;
    const score = challenge.themeTags.filter((tag) => p.themes!.includes(tag)).length;
    if (score > bestScore) {
      bestScore = score;
      candidates = [p];
    } else if (score > 0 && score === bestScore) {
      candidates.push(p);
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return candidates[hashString(`${challenge.bookId}:${challenge.chapterId}`) % candidates.length];
  }
  return puzzles.find((p) => p.id === challenge.puzzleId) ?? puzzles[0];
}

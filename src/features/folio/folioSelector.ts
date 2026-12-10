import type { Book, Quote, TacticsPuzzle } from '../../types/game';

export const FOLIO_EPOCH = '2026-12-01';
export const FOLIO_PUZZLE_CYCLE_DAYS = 60;

export interface DailyFolio {
  folioNumber: number;
  dateISO: string;
  passage: {
    bookId: string;
    chapterId: string;
    quoteId: string;
  };
  puzzleId: string;
  question: {
    bookId: string;
    chapterId: string;
    questionId: string;
  };
}

export interface DailyFolioSources {
  books: Book[];
  quotes: Quote[];
  puzzles: TacticsPuzzle[];
}

export function getLocalDateISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Deterministic 53-bit string hash (cyrb53) for reproducible date-based selection.
 */
export function cyrb53(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/**
 * Deterministic PRNG (mulberry32) seeded from a 32-bit integer.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseUtcDayIndex(dateISO: string): number {
  const [yStr, mStr, dStr] = dateISO.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const [ey, em, ed] = FOLIO_EPOCH.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return 0;
  }
  const targetUtc = Date.UTC(y, m - 1, d);
  const epochUtc = Date.UTC(ey, em - 1, ed);
  return Math.floor((targetUtc - epochUtc) / 86_400_000);
}

function deterministicShuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Returns the deterministic Daily Folio for `localDateISO` (YYYY-MM-DD) using
 * built-in seed content only, so every player sees the same tasks on a given date.
 */
export function getFolioForDate(
  localDateISO: string,
  sources: DailyFolioSources
): DailyFolio {
  const dayIndex = parseUtcDayIndex(localDateISO);
  const folioNumber = dayIndex >= 0 ? dayIndex + 1 : dayIndex;
  const seed = cyrb53(`gq-folio-v1:${localDateISO}`);
  const rng = mulberry32(seed);

  const seedBooks = sources.books.filter((b) => b.source !== 'custom');
  const seedBookMap = new Map(seedBooks.map((b) => [b.id, b]));

  // 1. Featured Passage
  const passagePool = sources.quotes
    .filter((q) => !q.isCustom && seedBookMap.has(q.bookId))
    .map((q) => {
      const book = seedBookMap.get(q.bookId)!;
      const chapterId =
        q.chapterId && book.chapters.some((c) => c.id === q.chapterId)
          ? q.chapterId
          : (book.chapters[0]?.id ?? '');
      return { bookId: q.bookId, chapterId, quoteId: q.id };
    })
    .filter((p) => p.chapterId.length > 0);

  const passage =
    passagePool.length > 0
      ? passagePool[Math.floor(rng() * passagePool.length)]
      : {
          bookId: seedBooks[0]?.id ?? '',
          chapterId: seedBooks[0]?.chapters[0]?.id ?? '',
          quoteId: '',
        };

  // 2. Puzzle (no repeat within pool.length days >= 60 when pool >= 60)
  const puzzlePool = sources.puzzles;
  const poolRng = mulberry32(cyrb53('gq-folio-puzzle-pool-v1'));
  const shuffledPuzzles = deterministicShuffle(puzzlePool, poolRng);
  const puzzleSlot =
    shuffledPuzzles.length > 0
      ? ((dayIndex % shuffledPuzzles.length) + shuffledPuzzles.length) % shuffledPuzzles.length
      : 0;
  const pickedPuzzle = shuffledPuzzles[puzzleSlot];

  // 3. Conceptual MCQ question from seed chapters
  const questionPool: Array<{ bookId: string; chapterId: string; questionId: string }> = [];
  for (const book of seedBooks) {
    for (const ch of book.chapters) {
      for (const q of ch.quiz) {
        if (q.type === 'conceptual_mcq' || !q.type) {
          questionPool.push({
            bookId: book.id,
            chapterId: ch.id,
            questionId: q.id,
          });
        }
      }
    }
  }

  const question =
    questionPool.length > 0
      ? questionPool[Math.floor(rng() * questionPool.length)]
      : {
          bookId: seedBooks[0]?.id ?? '',
          chapterId: seedBooks[0]?.chapters[0]?.id ?? '',
          questionId: '',
        };

  return {
    folioNumber,
    dateISO: localDateISO,
    passage,
    puzzleId: pickedPuzzle?.id ?? '',
    question,
  };
}

export function buildFolioShareText(
  folio: DailyFolio,
  status: {
    passageDone: boolean;
    puzzleResult: 'solved' | 'failed' | null;
    questionResult: 'correct' | 'wrong' | null;
  },
  streak: number
): string {
  const pIcon = status.passageDone ? '✅' : '⬜';
  const zIcon =
    status.puzzleResult === 'solved' ? '✅' : status.puzzleResult === 'failed' ? '❌' : '⬜';
  const qIcon =
    status.questionResult === 'correct' ? '✅' : status.questionResult === 'wrong' ? '❌' : '⬜';
  return `Gambit & Quill · Folio #${folio.folioNumber}\n📖${pIcon} ♞${zIcon} 🧠${qIcon}   🔥 ${streak}-day streak`;
}

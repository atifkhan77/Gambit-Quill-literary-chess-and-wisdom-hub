import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Chess, type Square } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { convertLichessRowToPuzzle, parseLichessPuzzleCsvLine } from '../../../../scripts/build-puzzle-pack';
import { BOOKS, QUOTES } from '../../../data/seedData';
import type { Book, Quote, TacticsPuzzle } from '../../../types/game';
import { buildFolioShareText, getFolioForDate } from '../folioSelector';
import { buildEmptyFolioRecord, computeFolioStreaks, isFolioAttempted } from '../folioStore';

describe('Phase 1: Puzzle Pack & Daily Folio', () => {
  it('validates every puzzle in public/puzzles/pack-v1.json loads in chess.js with legal solution moves', () => {
    const raw = readFileSync(resolve(process.cwd(), 'public/puzzles/pack-v1.json'), 'utf-8');
    const pack = JSON.parse(raw) as TacticsPuzzle[];
    expect(pack.length).toBeGreaterThanOrEqual(6);

    for (const puzzle of pack) {
      const chess = new Chess(puzzle.fen);
      expect(puzzle.solutionUci.length).toBeGreaterThan(0);
      for (const uci of puzzle.solutionUci) {
        const move = chess.move({
          from: uci.slice(0, 2) as Square,
          to: uci.slice(2, 4) as Square,
          promotion: uci.length > 4 ? uci[4] : undefined,
        });
        expect(move, `Illegal move ${uci} in puzzle ${puzzle.id}`).toBeTruthy();
      }
    }
  });

  it('converts a Lichess CSV row by applying opponent opening move before solutionUci', () => {
    const csvLine =
      '00sHx,q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17,e8d7 a2e6 d7d8 f7f8,1760,80,90,100,mate mateIn2 middlegame short,https://lichess.org/test,';
    const parsed = parseLichessPuzzleCsvLine(csvLine);
    expect(parsed).not.toBeNull();
    const converted = convertLichessRowToPuzzle(parsed!);
    expect(converted).not.toBeNull();
    expect(converted!.id).toBe('lichess:00sHx');
    expect(converted!.solutionUci).toEqual(['a2e6', 'd7d8', 'f7f8']);
    expect(converted!.themes).toContain('mateIn2');

    // Verify converted.fen is after e8d7 (White to move)
    const chess = new Chess(converted!.fen);
    expect(chess.turn()).toBe('w');
  });

  it('produces identical DailyFolio for a given date and ignores custom user books', () => {
    const raw = readFileSync(resolve(process.cwd(), 'public/puzzles/pack-v1.json'), 'utf-8');
    const pack = JSON.parse(raw) as TacticsPuzzle[];

    const f1 = getFolioForDate('2026-12-10', { books: BOOKS, quotes: QUOTES, puzzles: pack });

    const customBook: Book = {
      ...BOOKS[0],
      id: 'custom-book-user-1',
      source: 'custom',
      chapters: [
        {
          ...BOOKS[0].chapters[0],
          id: 'custom-ch-1',
        },
      ],
    };
    const customQuote: Quote = {
      ...QUOTES[0],
      id: 'custom-quote-1',
      bookId: 'custom-book-user-1',
      isCustom: true,
    };

    const f2 = getFolioForDate('2026-12-10', {
      books: [...BOOKS, customBook],
      quotes: [...QUOTES, customQuote],
      puzzles: pack,
    });

    expect(f1).toEqual(f2);
    expect(f1.folioNumber).toBe(10);
    expect(f1.passage.bookId).not.toBe('custom-book-user-1');
    expect(f1.question.bookId).not.toBe('custom-book-user-1');
  });

  it('never repeats a puzzle within any 60-day window across 365 days when pool >= 60', () => {
    const pool: TacticsPuzzle[] = Array.from({ length: 75 }, (_, i) => ({
      id: `pz-pool-${i}`,
      title: `Puzzle ${i}`,
      theme: 'Tactic',
      fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
      solutionUci: ['d1d8'],
      rating: 1000,
      rewardInk: 5,
      explanation: 'Rd8#',
    }));

    const seenInWindow: string[] = [];
    const baseMs = Date.UTC(2026, 11, 1);

    for (let day = 0; day < 365; day++) {
      const dateISO = new Date(baseMs + day * 86_400_000).toISOString().slice(0, 10);
      const folio = getFolioForDate(dateISO, { books: BOOKS, quotes: QUOTES, puzzles: pool });
      const recent60 = seenInWindow.slice(-59);
      expect(recent60, `Puzzle ${folio.puzzleId} repeated within 60 days at day ${day}`).not.toContain(
        folio.puzzleId
      );
      seenInWindow.push(folio.puzzleId);
    }
  });

  it('computes folio streaks and formats spoiler-free share text', () => {
    const r1 = {
      ...buildEmptyFolioRecord('u1', '2026-12-08'),
      passageDone: true,
      puzzleResult: 'solved' as const,
      questionResult: 'wrong' as const,
    };
    const r2 = {
      ...buildEmptyFolioRecord('u1', '2026-12-09'),
      passageDone: true,
      puzzleResult: 'failed' as const,
      questionResult: 'correct' as const,
    };
    const r3 = {
      ...buildEmptyFolioRecord('u1', '2026-12-10'),
      passageDone: true,
      puzzleResult: 'solved' as const,
      questionResult: 'wrong' as const,
    };

    expect(isFolioAttempted(r1)).toBe(true);
    expect(computeFolioStreaks([r1, r2, r3], '2026-12-10')).toEqual({
      streak: 3,
      bestStreak: 3,
    });

    const folio = getFolioForDate('2026-12-10', {
      books: BOOKS,
      quotes: QUOTES,
      puzzles: JSON.parse(
        readFileSync(resolve(process.cwd(), 'public/puzzles/pack-v1.json'), 'utf-8')
      ) as TacticsPuzzle[],
    });
    const share = buildFolioShareText(folio, r3, 3);
    expect(share).toBe('Gambit & Quill · Folio #10\n📖✅ ♞✅ 🧠❌   🔥 3-day streak');
  });
});

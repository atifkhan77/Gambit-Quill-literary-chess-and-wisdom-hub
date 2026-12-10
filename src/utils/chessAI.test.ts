import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { LITERARY_PERSONAS } from '../data/personasData';
import { TACTICS_PUZZLES } from '../data/puzzlesData';
import { BOARD_THEMES, BOOKS, QUOTES } from '../data/seedData';
import {
  analyzeGameHistory,
  detectActiveOpening,
  evaluateBoard,
  getBestMove,
  getBookMove,
} from './chessAI';

describe('Chess AI & Rules', () => {
  it('detects checkmate and evaluates it decisively', () => {
    // Fool's mate: 1. f3 e5 2. g4 Qh4#
    const chess = new Chess();
    chess.move('f3');
    chess.move('e5');
    chess.move('g4');
    chess.move('Qh4');
    expect(chess.isCheckmate()).toBe(true);
    expect(evaluateBoard(chess)).toBe(-100000);
  });

  it('detects stalemate and evaluates it as 0', () => {
    // Black king on a8, White queen on b6, White king on c6 -> Black to move is stalemate
    const chess = new Chess('k7/8/1QK5/8/8/8/8/8 b - - 0 1');
    expect(chess.isStalemate()).toBe(true);
    expect(chess.isDraw()).toBe(true);
    expect(evaluateBoard(chess)).toBe(0);
  });

  it('finds mate-in-1 with getBestMove', () => {
    // White Queen on h5, Bishop on c4, Black King on e8 -> Qxf7#
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    const best = getBestMove(fen, 2, false);
    expect(best).not.toBeNull();
    expect(best?.from).toBe('h5');
    expect(best?.to).toBe('f7');
    expect(best?.san).toBe('Qxf7#');
  });

  it('supports pawn promotion moves', () => {
    const chess = new Chess('7k/4P3/8/8/8/8/8/4K3 w - - 0 1');
    const best = getBestMove(chess.fen(), 2, false);
    expect(best).not.toBeNull();
    expect(best?.from).toBe('e7');
    expect(best?.to).toBe('e8');
    expect(best?.promotion).toBe('q');
  });

  it('computes depth 3 opening response within reasonable latency', () => {
    const chess = new Chess();
    chess.move('e4');
    const start = performance.now();
    const best = getBestMove(chess.fen(), 3, false);
    const elapsed = performance.now() - start;
    expect(best).not.toBeNull();
    expect(elapsed).toBeLessThan(2000);
  });

  it('validates all Literary AI Persona opening lines and returns book moves', () => {
    for (const persona of LITERARY_PERSONAS) {
      for (const line of persona.openings) {
        const sim = new Chess();
        for (const uci of line.moves) {
          const from = uci.slice(0, 2);
          const to = uci.slice(2, 4);
          const promotion = uci.length > 4 ? uci[4] : undefined;
          const m = sim.move({ from, to, promotion });
          expect(m).not.toBeNull();
        }
      }
    }

    const holmes = LITERARY_PERSONAS.find((p) => p.id === 'holmes')!;
    const afterE4 = new Chess();
    afterE4.move('e4');
    const bookMove = getBookMove(afterE4.fen(), ['e2e4'], holmes);
    expect(bookMove).not.toBeNull();
    expect(['e7e5', 'c7c5']).toContain(`${bookMove?.from}${bookMove?.to}`);

    const active = detectActiveOpening(['e2e4', 'c7c5'], holmes);
    expect(active?.name).toBe('Sicilian Najdorf');
    expect(active?.eco).toBe('B90');
  });

  it('validates all Tactics Puzzles have legal solutions and analyzes game history', () => {
    for (const pz of TACTICS_PUZZLES) {
      const sim = new Chess(pz.fen);
      for (const uci of pz.solutionUci) {
        const m = sim.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? uci[4] : 'q',
        });
        expect(m).not.toBeNull();
      }
    }

    const game = new Chess();
    game.move('e4');
    game.move('e5');
    game.move('Qh5');
    game.move('Nc6');
    const review = analyzeGameHistory(game.history({ verbose: true }));
    expect(review.plies).toHaveLength(4);
    expect(review.whiteAccuracy).toBeGreaterThan(0);
    expect(review.blackAccuracy).toBeGreaterThan(0);
  });
});

describe('Seed Content Integrity', () => {
  it('provides 4 books with 3 chapters each and valid quizzes', () => {
    expect(BOOKS).toHaveLength(4);
    for (const book of BOOKS) {
      expect(book.chapters).toHaveLength(3);
      for (const ch of book.chapters) {
        const minQuestions = book.kind === 'chess' ? 2 : 3;
        expect(ch.quiz.length).toBeGreaterThanOrEqual(minQuestions);
        for (const q of ch.quiz) {
          expect((q.prompt || q.question || '').length).toBeGreaterThan(5);
          expect((q.prompt || q.question || '')).not.toContain('_______');
          if (q.type === 'sequence_order') {
            expect(q.items.length).toBeGreaterThanOrEqual(3);
          } else if (q.type === 'concept_match') {
            expect(q.pairs).toHaveLength(3);
          } else if (q.type === 'find_move') {
            expect(q.acceptedUci.length).toBeGreaterThanOrEqual(1);
          } else {
            expect(q.options).toHaveLength(4);
            expect(q.correctIndex).toBeGreaterThanOrEqual(0);
            expect(q.correctIndex).toBeLessThan(q.options.length);
          }
        }
      }
    }
  });

  it('links all inline and featured quote IDs to valid quotes', () => {
    const quoteIds = new Set(QUOTES.map((q) => q.id));
    expect(QUOTES.length).toBeGreaterThanOrEqual(15);

    for (const book of BOOKS) {
      for (const ch of book.chapters) {
        for (const fid of ch.featuredQuoteIds) {
          expect(quoteIds.has(fid)).toBe(true);
        }
        const inlineMatches = ch.content.matchAll(/\[\[quote:([^|\]]+)\|([^\]]+)\]\]/g);
        for (const match of inlineMatches) {
          expect(quoteIds.has(match[1])).toBe(true);
        }
      }
    }
  });

  it('includes 4 distinct board themes starting with a free Classic Wood theme', () => {
    expect(BOARD_THEMES).toHaveLength(4);
    expect(BOARD_THEMES[0].cost).toBe(0);
  });
});

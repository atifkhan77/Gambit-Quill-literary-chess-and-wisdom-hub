import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { validateGeneratedQuiz } from '../../../ai/quizValidator';
import { THREE_IMMORTAL_GAMES_BOOK } from '../../../data/immortalGamesBook';
import type { Chapter } from '../../../types/game';
import { isChapterEligibleForInk } from '../../../utils/bookParser';
import { parsePgnTextToBook } from '../../../utils/pgnParser';
import { evaluateFindMove, isFindMoveQuestion } from '../../../utils/quizScoring';
import { generateFindMoveQuestions } from '../findMoveGenerator';

describe('Phase 2: Chess Books', () => {
  it('THREE_IMMORTAL_GAMES_BOOK loads cleanly in chess.js, ends in checkmate 1-0, and passes quiz validation', () => {
    expect(THREE_IMMORTAL_GAMES_BOOK.kind).toBe('chess');
    expect(THREE_IMMORTAL_GAMES_BOOK.chapters).toHaveLength(3);

    for (const chapter of THREE_IMMORTAL_GAMES_BOOK.chapters) {
      expect(chapter.game).toBeDefined();
      const game = chapter.game!;
      expect(game.result).toBe('1-0');

      const chess = new Chess();
      chess.loadPgn(game.pgn);
      expect(chess.history().length).toBeGreaterThanOrEqual(20);
      expect(chess.isCheckmate()).toBe(true);

      const findMoves = chapter.quiz.filter(isFindMoveQuestion);
      expect(findMoves.length).toBeGreaterThanOrEqual(1);
      expect(isChapterEligibleForInk(chapter)).toBe(true);

      const validated = validateGeneratedQuiz(chapter.quiz, chapter.content);
      expect(validated.rejected).toHaveLength(0);
      expect(validated.valid.length).toBe(chapter.quiz.length);
    }
  });

  it('parsePgnTextToBook splits multi-game PGN, skips invalid games, and extracts comments', () => {
    const pgn = [
      '[Event "Sample Game 1"]',
      '[White "Alpha"]',
      '[Black "Beta"]',
      '[Result "1-0"]',
      '',
      '1. e4 {A classical opening.} e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Na5 10. Bc2 c5 1-0',
      '',
      '[Event "Broken Game"]',
      '[White "Broken"]',
      '[Black "Invalid"]',
      '[Result "*"]',
      '',
      '1. e4 e5 2. Qh5?? INVALID_MOVE_XYZ 1-0',
      '',
      '[Event "Sample Game 2"]',
      '[White "Gamma"]',
      '[Black "Delta"]',
      '[Result "0-1"]',
      '',
      '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 Nbd7 7. Rc1 c6 8. Bd3 dxc4 9. Bxc4 Nd5 10. Bxe7 Qxe7 0-1',
    ].join('\n');

    const parsed = parsePgnTextToBook(pgn, 'sample_collection.pgn');
    expect(parsed.kind).toBe('chess');
    expect(parsed.chapters).toHaveLength(2);
    expect(parsed.importSummary).toBe('Imported 2 of 3 games (1 invalid)');
    expect(parsed.chapters[0].content).toContain('A classical opening.');
    expect(parsed.chapters[0].content).toContain('[[board:ply=1]]');
    expect(parsed.chapters[1].content).toContain('[[board:ply=10]]');
  });

  it('isChapterEligibleForInk enforces >=20 plies and >=1 find_move question for chess chapters', () => {
    const shortGame = THREE_IMMORTAL_GAMES_BOOK.chapters[0].game!;
    const shortChapter: Chapter = {
      id: 'short-chess',
      chapterNumber: 1,
      title: 'Short',
      content: 'Short',
      featuredQuoteIds: [],
      wordCount: 5,
      game: { ...shortGame, pgn: '1. e4 e5 2. Nf3 Nc6 1-0' },
      quiz: THREE_IMMORTAL_GAMES_BOOK.chapters[0].quiz,
    };
    expect(isChapterEligibleForInk(shortChapter)).toBe(false);

    const noFindMoveChapter: Chapter = {
      id: 'no-find-move',
      chapterNumber: 1,
      title: 'No Find Move',
      content: 'Short',
      featuredQuoteIds: [],
      wordCount: 5,
      game: shortGame,
      quiz: [],
    };
    expect(isChapterEligibleForInk(noFindMoveChapter)).toBe(false);
  });

  it('generateFindMoveQuestions and evaluateFindMove produce and score legal moves', async () => {
    const game = THREE_IMMORTAL_GAMES_BOOK.chapters[2].game!;
    const questions = await generateFindMoveQuestions(game, 'test-ch');
    expect(questions.length).toBeGreaterThanOrEqual(1);
    expect(questions.length).toBeLessThanOrEqual(4);

    for (const q of questions) {
      expect(q.type).toBe('find_move');
      expect(q.acceptedUci.length).toBeGreaterThanOrEqual(1);
      expect(q.acceptedUci.length).toBeLessThanOrEqual(3);
      const chess = new Chess(q.fen);
      for (const uci of q.acceptedUci) {
        const clone = new Chess(chess.fen());
        const move = clone.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length === 5 ? uci[4] : undefined,
        });
        expect(move).not.toBeNull();
      }
    }

    const first = questions[0];
    expect(evaluateFindMove(first, first.acceptedUci[0]).isCorrect).toBe(true);
    expect(evaluateFindMove(first, 'a1a1').isCorrect).toBe(false);
  });
});

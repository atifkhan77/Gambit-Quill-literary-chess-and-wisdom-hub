import { Chess } from 'chess.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getChapterChallenge } from '../../../data/chapterChallenges';
import { TACTICS_PUZZLES } from '../../../data/puzzlesData';
import { BOOKS } from '../../../data/seedData';
import type { TacticsPuzzle } from '../../../types/game';
import { analyzeGameHistory } from '../../../utils/chessAI';
import { validateChronicleDraft } from '../chronicleGenerator';
import { formatChronicleContent, generateTemplateChronicle } from '../chronicleTemplate';

const SAMPLE_PGN = `1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 1-0`;

describe('Phase 4: Game Chronicles & Chapter Challenges', () => {
  it('generates a 4-6 paragraph offline template chronicle with board markers', () => {
    const chess = new Chess();
    chess.loadPgn(SAMPLE_PGN);
    const moves = chess.history({ verbose: true });
    const review = analyzeGameHistory(moves);

    const draft = generateTemplateChronicle({
      pgn: SAMPLE_PGN,
      whiteName: 'Atif',
      blackName: 'Sherlock Holmes',
      result: '1-0',
      openingName: 'Ruy Lopez',
      review,
    });

    expect(draft.paragraphs.length).toBeGreaterThanOrEqual(4);
    expect(draft.paragraphs.length).toBeLessThanOrEqual(6);
    for (const p of draft.paragraphs) {
      expect(p.length).toBeGreaterThan(0);
      expect(p.length).toBeLessThanOrEqual(600);
    }

    const content = formatChronicleContent(draft, moves.length);
    expect(content).toContain(`[[board:ply=${draft.keyPly}]]`);
    expect(content).toContain(`[[board:ply=${moves.length}]]`);

    // Template output must itself pass strict SAN validation
    expect(validateChronicleDraft(draft, SAMPLE_PGN)).not.toBeNull();
  });

  it('rejects LLM chronicle drafts with invented moves, wrong move numbers, or invalid bounds', () => {
    const inventedMove = {
      title: 'Invented Mate',
      keyPly: 4,
      paragraphs: [
        'White opened cleanly with 1. e4 e5 and developed with 2. Nf3 Nc6.',
        'Suddenly White played 5. Qxf7# to win on the spot.',
        'Black resigned immediately after the stunning tactic.',
      ],
    };
    expect(validateChronicleDraft(inventedMove, SAMPLE_PGN)).toBeNull();

    const wrongMoveNumber = {
      title: 'Wrong Move Number',
      keyPly: 4,
      paragraphs: [
        'White started with 1. Nf3 instead of a central pawn.',
        'The game continued with 2. Nf3 Nc6.',
        'White held a steady edge through the opening.',
      ],
    };
    expect(validateChronicleDraft(wrongMoveNumber, SAMPLE_PGN)).toBeNull();

    const tooLongParagraph = {
      title: 'Too Long',
      keyPly: 4,
      paragraphs: [
        'A'.repeat(601),
        'White played 1. e4 and built a solid center.',
        'The contest concluded cleanly.',
      ],
    };
    expect(validateChronicleDraft(tooLongParagraph, SAMPLE_PGN)).toBeNull();
  });

  it('maps every seed chapter to a valid puzzle in the pack', () => {
    const packPath = path.resolve(process.cwd(), 'public/puzzles/pack-v1.json');
    const pack = JSON.parse(fs.readFileSync(packPath, 'utf-8')) as TacticsPuzzle[];
    const packIds = new Set(pack.map((p) => p.id));
    const seedIds = new Set(TACTICS_PUZZLES.map((p) => p.id));

    for (const book of BOOKS) {
      for (const ch of book.chapters) {
        const challenge = getChapterChallenge(book.id, ch.id);
        expect(challenge, `Missing challenge for ${book.id}:${ch.id}`).toBeDefined();
        expect(packIds.has(challenge!.puzzleId)).toBe(true);
        expect(seedIds.has(challenge!.puzzleId)).toBe(true);
        expect(challenge!.linkSentence.trim().length).toBeGreaterThan(10);
      }
    }
  });
});

import { Chess } from 'chess.js';
import type { Book } from '../types/game';

function deriveFenAtPly(pgn: string, ply: number): string {
  const full = new Chess();
  full.loadPgn(pgn);
  const history = full.history({ verbose: true });
  const replay = new Chess();
  const limit = Math.min(ply, history.length);
  for (let i = 0; i < limit; i++) {
    replay.move(history[i]);
  }
  return replay.fen();
}

const IMMORTAL_GAME_PGN = `[Event "London Casual"]
[Site "London"]
[Date "1851.06.21"]
[White "Adolf Anderssen"]
[Black "Lionel Kieseritzky"]
[Result "1-0"]

1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0`;

const EVERGREEN_GAME_PGN = `[Event "Berlin Casual"]
[Site "Berlin"]
[Date "1852.??.??"]
[White "Adolf Anderssen"]
[Black "Jean Dufresne"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. b4 Bxb4 5. c3 Ba5 6. d4 exd4 7. O-O d3 8. Qb3 Qf6 9. e5 Qg6 10. Re1 Nge7 11. Ba3 b5 12. Qxb5 Rb8 13. Qa4 Bb6 14. Nbd2 Bb7 15. Ne4 Qf5 16. Bxd3 Qh5 17. Nf6+ gxf6 18. exf6 Rg8 19. Rad1 Qxf3 20. Rxe7+ Nxe7 21. Qxd7+ Kxd7 22. Bf5+ Ke8 23. Bd7+ Kf8 24. Bxe7# 1-0`;

const OPERA_GAME_PGN = `[Event "Paris Opera"]
[Site "Paris"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke of Brunswick and Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

export const THREE_IMMORTAL_GAMES_BOOK: Book = {
  id: 'book-immortal-games',
  title: 'Three Immortal Games',
  author: 'Adolf Anderssen & Paul Morphy',
  coverAccentColor: '#581c87',
  genre: 'Classic Annotated Games',
  description:
    'Three celebrated nineteenth-century attacking masterpieces with interactive boards and find-the-move challenges.',
  kind: 'chess',
  source: 'builtin',
  chapters: [
    {
      id: 'immortal-ch-1',
      chapterNumber: 1,
      title: 'The Immortal Game (London, 1851)',
      wordCount: 165,
      featuredQuoteIds: [],
      game: {
        pgn: IMMORTAL_GAME_PGN,
        white: 'Adolf Anderssen',
        black: 'Lionel Kieseritzky',
        event: 'London Casual',
        date: '1851.06.21',
        result: '1-0',
      },
      content: [
        'In the King’s Gambit, White invites Black to chase material on the edge of the board while White’s minor pieces race toward the center. After 11. Rg1 and 18. Bd6, Anderssen leaves both rooks en prise so that Black’s queen and bishop wander far from the king.',
        '[[board:ply=35]]',
        'Once 19. e5 closes the long diagonal against the white king and 21. Nxg7+ drives the monarch to d8, every remaining white minor piece converges on e7. Only a final queen sacrifice clears the bishop’s path for checkmate.',
        '[[board:ply=43]]',
        'Three light pieces deliver checkmate while almost the entire black army watches from the queenside—a lasting reminder that active harmony outweighs static material.',
        '[[board:ply=45]]',
      ].join('\n\n'),
      quiz: [
        {
          id: 'immortal-q-1',
          type: 'find_move',
          cognitiveLevel: 'Application',
          prompt: 'Move 22 (White to play): Find the decisive queen sacrifice that forces checkmate.',
          fen: deriveFenAtPly(IMMORTAL_GAME_PGN, 42),
          acceptedUci: ['f3f6'],
          explanation:
            '22. Qf6+ forces 22... Nxf6, clearing the way for 23. Be7#.',
          sourceExcerpt: 'Only a final queen sacrifice clears the bishop’s path for checkmate.',
        },
        {
          id: 'immortal-q-2',
          type: 'conceptual_mcq',
          cognitiveLevel: 'Analysis',
          prompt: 'Why could White afford to leave both rooks undefended in the middlegame?',
          options: [
            'Black’s queen was lured offside while White’s minor pieces surrounded the uncastled king.',
            'White had already won back the material on the queenside.',
            'Black had no legal moves available with any pawn.',
            'The rooks were pinned and could not be captured legally.',
          ],
          correctIndex: 0,
          explanation:
            'Capturing the rooks cost Black vital tempi, leaving the king defenseless against White’s minor pieces.',
          sourceExcerpt: 'Anderssen leaves both rooks en prise so that Black’s queen and bishop wander far from the king.',
        },
      ],
    },
    {
      id: 'immortal-ch-2',
      chapterNumber: 2,
      title: 'The Evergreen Game (Berlin, 1852)',
      wordCount: 165,
      featuredQuoteIds: [],
      game: {
        pgn: EVERGREEN_GAME_PGN,
        white: 'Adolf Anderssen',
        black: 'Jean Dufresne',
        event: 'Berlin Casual',
        date: '1852',
        result: '1-0',
      },
      content: [
        'Out of a sharp Evans Gambit, Anderssen builds a central bind with c3, d4, and a rook on e1. When Black’s counterplay threatens mate on g2 after 19... Qxf3, the natural-looking defensive moves lose immediately.',
        '[[board:ply=38]]',
        'Instead of retreating, White counterattacks with 20. Rxe7+ and then unleashes 21. Qxd7+, dragging the black king onto the open d-file under a lethal double check.',
        '[[board:ply=41]]',
        'Two consecutive bishop checks drive the king to f8, finishing the attack with 24. Bxe7#.',
        '[[board:ply=47]]',
      ].join('\n\n'),
      quiz: [
        {
          id: 'evergreen-q-1',
          type: 'find_move',
          cognitiveLevel: 'Application',
          prompt: 'Move 21 (White to play): Find the stunning queen sacrifice that opens the mating net.',
          fen: deriveFenAtPly(EVERGREEN_GAME_PGN, 40),
          acceptedUci: ['a4d7'],
          explanation:
            '21. Qxd7+! forces 21... Kxd7, walking directly into the discovered double check 22. Bf5+.',
          sourceExcerpt: 'Instead of retreating, White counterattacks with 20. Rxe7+ and then unleashes 21. Qxd7+.',
        },
        {
          id: 'evergreen-q-2',
          type: 'conceptual_mcq',
          cognitiveLevel: 'Comprehension',
          prompt: 'What lesson does White’s 20th move illustrate when facing a mate threat on g2?',
          options: [
            'Checking counter-tactics can seize the initiative and neutralize an opponent’s attack.',
            'A queen must always stay on the back rank for defense.',
            'Rooks should never be traded for knights in open positions.',
            'Pawn chains are stronger when the king remains in the center.',
          ],
          correctIndex: 0,
          explanation:
            'By answering Black’s mate threat with forcing checks, White dictated every move until checkmate.',
          sourceExcerpt: 'Instead of retreating, White counterattacks with 20. Rxe7+ and then unleashes 21. Qxd7+.',
        },
      ],
    },
    {
      id: 'immortal-ch-3',
      chapterNumber: 3,
      title: 'The Opera Game (Paris, 1858)',
      wordCount: 165,
      featuredQuoteIds: [],
      game: {
        pgn: OPERA_GAME_PGN,
        white: 'Paul Morphy',
        black: 'Duke of Brunswick and Count Isouard',
        event: 'Paris Opera',
        date: '1858',
        result: '1-0',
      },
      content: [
        'Paul Morphy demonstrates textbook rapid development: every single tempo brings a new piece into play while Black’s kingside stays asleep. With 10. Nxb5 and 12. O-O-O, Morphy turns a modest lead in development into an unstoppable pin along the d-file.',
        '[[board:ply=24]]',
        'After trading one rook on d7 and immediately replacing it with 14. Rd1, White’s final rook and bishop coordinate for a decisive deflection on the back rank.',
        '[[board:ply=30]]',
        '16. Qb8+ forces the defending knight away from d7, allowing 17. Rd8#—a model illustration of development and back-rank geometry.',
        '[[board:ply=33]]',
      ].join('\n\n'),
      quiz: [
        {
          id: 'opera-q-1',
          type: 'find_move',
          cognitiveLevel: 'Application',
          prompt: 'Move 16 (White to play): Find the deflecting queen sacrifice that wins on the spot.',
          fen: deriveFenAtPly(OPERA_GAME_PGN, 30),
          acceptedUci: ['b3b8'],
          explanation:
            '16. Qb8+! forces 16... Nxb8, removing the knight from d7 so 17. Rd8# delivers checkmate.',
          sourceExcerpt: '16. Qb8+ forces the defending knight away from d7, allowing 17. Rd8#—a model illustration of development and back-rank geometry.',
        },
        {
          id: 'opera-q-2',
          type: 'conceptual_mcq',
          cognitiveLevel: 'Analysis',
          prompt: 'Which strategic principle decided the Opera Game before the final combination?',
          options: [
            'Superior piece development and open files created pins that crippled Black’s defense.',
            'White pushed flank pawns early to lock the position.',
            'Black castled too early and ran out of pawn breaks.',
            'White avoided trading pieces at all costs.',
          ],
          correctIndex: 0,
          explanation:
            'Morphy mobilized every piece rapidly and castled queenside to pin Black along the d-file.',
          sourceExcerpt: 'Morphy turns a modest lead in development into an unstoppable pin along the d-file.',
        },
      ],
    },
  ],
};

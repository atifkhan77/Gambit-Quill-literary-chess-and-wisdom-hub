import type { TacticsPuzzle } from '../types/game';

export const TACTICS_PUZZLES: TacticsPuzzle[] = [
  {
    id: 'pz-scholar-mate-1',
    title: 'The Quiet Diagonal Strike',
    theme: 'Mate in 1',
    fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solutionUci: ['h5f7'],
    rating: 800,
    rewardInk: 5,
    explanation:
      'Qxf7# delivers immediate checkmate because the Queen is protected by the Bishop on c4 and the Black King has no escape square.',
  },
  {
    id: 'pz-back-rank-1',
    title: 'Back-Rank Reckoning',
    theme: 'Mate in 1',
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solutionUci: ['d1d8'],
    rating: 900,
    rewardInk: 5,
    explanation:
      'Rd8# exploits the trapped Black King behind its unmoved f7/g7/h7 pawns.',
  },
  {
    id: 'pz-knight-fork-1',
    title: 'The Royal Knight Fork',
    theme: 'Knight Fork',
    fen: '4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1',
    solutionUci: ['c3d5'],
    rating: 950,
    rewardInk: 5,
    explanation:
      'Nxd5 captures the undefended Queen cleanly while keeping your Knight centralized.',
  },
  {
    id: 'pz-royal-fork-check',
    title: 'Fork of Crown and Castle',
    theme: 'Royal Fork',
    fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
    solutionUci: ['d5c7'],
    rating: 1100,
    rewardInk: 5,
    explanation:
      'Nc7+ forks the Black King on e8 and the Rook on a8, winning the Rook on the next move.',
  },
  {
    id: 'pz-smothered-2',
    title: 'Arabian Corner',
    theme: 'Mate in 1',
    fen: '7k/5N1p/6R1/8/8/8/8/6K1 w - - 0 1',
    solutionUci: ['g6g8'],
    rating: 1150,
    rewardInk: 5,
    explanation:
      'Rg8# is protected by the Knight on f7, delivering a classic Arabian Mate.',
  },
  {
    id: 'pz-skewer-1',
    title: 'Sunlight Through the File',
    theme: 'Skewer',
    fen: '4k2q/8/8/8/8/8/8/R3K3 w - - 0 1',
    solutionUci: ['a1a8'],
    rating: 1200,
    rewardInk: 5,
    explanation:
      'Ra8+ skewers the Black King on e8 against the Queen on h8 along the eighth rank.',
  },
];

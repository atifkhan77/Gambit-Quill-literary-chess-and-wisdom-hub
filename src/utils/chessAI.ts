import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type { LiteraryPersona } from '../types/game';

export interface SuggestedMove {
  from: string;
  to: string;
  promotion?: PieceSymbol;
  san: string;
  score: number;
  openingName?: string;
  openingEco?: string;
}

export type MoveClassification = 'Best' | 'Good' | 'Inaccuracy' | 'Mistake' | 'Blunder';

export interface ReviewedPly {
  plyIndex: number;
  moveNumber: number;
  color: 'w' | 'b';
  san: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalCp: number; // From White's perspective, clamped to [-1500, 1500] for bar display (or +-100000 for mate)
  cpLoss: number;
  classification: MoveClassification;
}

export interface GameReviewSummary {
  plies: ReviewedPly[];
  whiteAccuracy: number;
  blackAccuracy: number;
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const PAWN_PST = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5,  5, 10, 25, 25, 10,  5,  5],
  [0,  0,  0, 22, 22,  0,  0,  0],
  [5, -5,-10,  0,  0,-10, -5,  5],
  [5, 10, 10,-20,-20, 10, 10,  5],
  [0,  0,  0,  0,  0,  0,  0,  0],
];

const KNIGHT_PST = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 10, 15, 15, 10,  0,-30],
  [-30,  5, 15, 20, 20, 15,  5,-30],
  [-30,  0, 15, 20, 20, 15,  0,-30],
  [-30,  5, 10, 15, 15, 10,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50],
];

const BISHOP_PST = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5, 10, 10,  5,  0,-10],
  [-10,  5,  5, 10, 10,  5,  5,-10],
  [-10,  0, 10, 10, 10, 10,  0,-10],
  [-10, 10, 10, 10, 10, 10, 10,-10],
  [-10,  5,  0,  0,  0,  0,  5,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20],
];

const ROOK_PST = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [5, 10, 10, 10, 10, 10, 10,  5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [0,  0,  0,  5,  5,  0,  0,  0],
];

const QUEEN_PST = [
  [-20,-10,-10, -5, -5,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5,  5,  5,  5,  0,-10],
  [-5,   0,  5,  5,  5,  5,  0, -5],
  [0,    0,  5,  5,  5,  5,  0, -5],
  [-10,  5,  5,  5,  5,  5,  0,-10],
  [-10,  0,  5,  0,  0,  0,  0,-10],
  [-20,-10,-10, -5, -5,-10,-10,-20],
];

const KING_MID_PST = [
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-20,-30,-30,-40,-40,-30,-30,-20],
  [-10,-20,-20,-20,-20,-20,-20,-10],
  [20,  20,  0,  0,  0,  0, 20, 20],
  [20,  30, 10,  0,  0, 10, 30, 20],
];

const KING_END_PST = [
  [-50,-40,-30,-20,-20,-30,-40,-50],
  [-30,-20,-10,  0,  0,-10,-20,-30],
  [-30,-10, 20, 30, 30, 20,-10,-30],
  [-30,-10, 30, 40, 40, 30,-10,-30],
  [-30,-10, 30, 40, 40, 30,-10,-30],
  [-30,-10, 20, 30, 30, 20,-10,-30],
  [-30,-30,  0,  0,  0,  0,-30,-30],
  [-50,-30,-30,-30,-30,-30,-30,-50],
];

function getPstValue(
  piece: PieceSymbol,
  row: number,
  col: number,
  isWhite: boolean,
  isEndgame: boolean
): number {
  const r = isWhite ? row : 7 - row;
  switch (piece) {
    case 'p':
      return PAWN_PST[r][col];
    case 'n':
      return KNIGHT_PST[r][col];
    case 'b':
      return BISHOP_PST[r][col];
    case 'r':
      return ROOK_PST[r][col];
    case 'q':
      return QUEEN_PST[r][col];
    case 'k':
      return isEndgame ? KING_END_PST[r][col] : KING_MID_PST[r][col];
  }
}

export function evaluateBoard(chess: Chess, aggression = 1.0): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -100000 : 100000;
  }
  if (
    chess.isDraw() ||
    chess.isStalemate() ||
    chess.isThreefoldRepetition() ||
    chess.isInsufficientMaterial()
  ) {
    return 0;
  }

  const board = chess.board();
  let nonKingMaterial = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (sq && sq.type !== 'k') {
        nonKingMaterial += PIECE_VALUES[sq.type];
      }
    }
  }

  const isEndgame = nonKingMaterial <= 2600;
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      const isWhite = sq.color === 'w';
      const pst = getPstValue(sq.type, r, c, isWhite, isEndgame);
      // Higher aggression values forward piece activity slightly more
      const weightedPst = Math.round(pst * (aggression > 1 ? 1 + (aggression - 1) * 0.45 : 1));
      const val = PIECE_VALUES[sq.type] + weightedPst;
      score += isWhite ? val : -val;
    }
  }

  if (chess.inCheck()) {
    const checkBonus = Math.round(25 * aggression);
    score += chess.turn() === 'w' ? -checkBonus : checkBonus;
  }

  return score;
}

function scoreMoveForOrdering(move: Move, aggression = 1.0): number {
  let score = 0;
  if (move.captured) {
    score += (10 * PIECE_VALUES[move.captured] - PIECE_VALUES[move.piece]) * aggression;
  }
  if (move.promotion) {
    score += PIECE_VALUES[move.promotion];
  }
  if (move.san.includes('+')) {
    score += 45 * aggression;
  }
  if (move.to === 'd4' || move.to === 'd5' || move.to === 'e4' || move.to === 'e5') {
    score += 15;
  }
  return score;
}

function orderMoves(moves: Move[], aggression = 1.0): Move[] {
  return moves.sort((a, b) => scoreMoveForOrdering(b, aggression) - scoreMoveForOrdering(a, aggression));
}

interface SearchContext {
  deadlineMs: number;
  aborted: boolean;
  nodes: number;
  aggression: number;
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
  ctx: SearchContext
): number {
  ctx.nodes++;
  if ((ctx.nodes & 255) === 0 && performance.now() > ctx.deadlineMs) {
    ctx.aborted = true;
    return evaluateBoard(chess, ctx.aggression);
  }

  if (depth === 0 || chess.isGameOver()) {
    const evalScore = evaluateBoard(chess, ctx.aggression);
    if (evalScore >= 90000) return evalScore + depth * 10;
    if (evalScore <= -90000) return evalScore - depth * 10;
    return evalScore;
  }

  const moves = orderMoves(chess.moves({ verbose: true }), ctx.aggression);

  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const evaluation = minimax(chess, depth - 1, alpha, beta, false, ctx);
      chess.undo();
      if (ctx.aborted) return maxEval === -Infinity ? evaluation : maxEval;
      if (evaluation > maxEval) maxEval = evaluation;
      if (evaluation > alpha) alpha = evaluation;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const evaluation = minimax(chess, depth - 1, alpha, beta, true, ctx);
      chess.undo();
      if (ctx.aborted) return minEval === Infinity ? evaluation : minEval;
      if (evaluation < minEval) minEval = evaluation;
      if (evaluation < beta) beta = evaluation;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

/**
 * Checks if the game's UCI move history matches a prefix of any OpeningLine in the persona's repertoire.
 */
export function detectActiveOpening(
  uciHistory: string[],
  persona: LiteraryPersona
): { name: string; eco: string } | null {
  if (uciHistory.length === 0) return null;
  for (const line of persona.openings) {
    if (uciHistory.length <= line.moves.length) {
      const matches = uciHistory.every((uci, idx) => line.moves[idx] === uci);
      if (matches) {
        return { name: line.name, eco: line.eco };
      }
    }
  }
  return null;
}

/**
 * Returns an instant (<5ms) opening book move if `uciHistory` matches a prefix of any OpeningLine for `persona`.
 */
export function getBookMove(
  fen: string,
  uciHistory: string[],
  persona: LiteraryPersona
): SuggestedMove | null {
  const candidates: { uci: string; name: string; eco: string }[] = [];

  for (const line of persona.openings) {
    if (uciHistory.length < line.moves.length) {
      const prefixMatches = uciHistory.every((uci, idx) => line.moves[idx] === uci);
      if (prefixMatches) {
        candidates.push({
          uci: line.moves[uciHistory.length],
          name: line.name,
          eco: line.eco,
        });
      }
    }
  }

  if (candidates.length === 0) return null;

  const picked = candidates[Math.floor(Math.random() * candidates.length)];
  const chess = new Chess(fen);
  const from = picked.uci.slice(0, 2);
  const to = picked.uci.slice(2, 4);
  const promotion = picked.uci.length > 4 ? (picked.uci[4] as PieceSymbol) : undefined;

  try {
    const move = chess.move({ from, to, promotion });
    if (!move) return null;
    return {
      from: move.from,
      to: move.to,
      promotion: move.promotion,
      san: move.san,
      score: 0,
      openingName: picked.name,
      openingEco: picked.eco,
    };
  } catch {
    return null;
  }
}

/**
 * Computes the best legal move for the side to move using iterative-deepening Alpha-Beta Minimax.
 */
export function getBestMove(
  fen: string,
  depth: number,
  allowHumanVariety = false,
  aggression = 1.0
): SuggestedMove | null {
  const chess = new Chess(fen);
  const legalMoves = orderMoves(chess.moves({ verbose: true }), aggression);
  if (legalMoves.length === 0) return null;

  const isWhiteTurn = chess.turn() === 'w';
  const maxDepth = Math.max(1, depth);
  const deadlineMs = performance.now() + (maxDepth >= 4 ? 420 : 1500);

  let bestResult: SuggestedMove | null = null;

  // Iterative deepening from depth 1 so a strong fallback move is always ready even under CPU load
  const startDepth = maxDepth >= 2 ? 1 : maxDepth;

  for (let currentDepth = startDepth; currentDepth <= maxDepth; currentDepth++) {
    const ctx: SearchContext = {
      deadlineMs,
      aborted: false,
      nodes: 0,
      aggression,
    };

    const scoredMoves: { move: Move; score: number }[] = [];
    let alpha = -Infinity;
    let beta = Infinity;

    for (const move of legalMoves) {
      chess.move(move);
      const score = minimax(chess, Math.max(0, currentDepth - 1), alpha, beta, !isWhiteTurn, ctx);
      chess.undo();
      if (ctx.aborted) break;
      scoredMoves.push({ move, score });

      if (!allowHumanVariety) {
        if (isWhiteTurn && score > alpha) alpha = score;
        if (!isWhiteTurn && score < beta) beta = score;
      }
    }

    if (ctx.aborted || scoredMoves.length < legalMoves.length) {
      break;
    }

    scoredMoves.sort((a, b) => (isWhiteTurn ? b.score - a.score : a.score - b.score));
    const bestScore = scoredMoves[0].score;

    let chosen = scoredMoves[0];
    if (allowHumanVariety && scoredMoves.length > 1) {
      const threshold = 35;
      const closeCandidates = scoredMoves.filter(
        (item) => Math.abs(item.score - bestScore) <= threshold
      );
      chosen = closeCandidates[Math.floor(Math.random() * closeCandidates.length)];
    }

    bestResult = {
      from: chosen.move.from,
      to: chosen.move.to,
      promotion: chosen.move.promotion,
      san: chosen.move.san,
      score: chosen.score,
    };
  }

  return bestResult;
}

function classifyCpLoss(cpLoss: number): MoveClassification {
  if (cpLoss <= 20) return 'Best';
  if (cpLoss <= 60) return 'Good';
  if (cpLoss <= 120) return 'Inaccuracy';
  if (cpLoss <= 250) return 'Mistake';
  return 'Blunder';
}

function cpLossToAccuracy(avgLoss: number): number {
  const acc = Math.round(100 * Math.exp(-0.0038 * Math.max(0, avgLoss)));
  return Math.max(10, Math.min(100, acc));
}

/**
 * Analyzes a completed (or ongoing) move history for post-game review:
 * computes centipawn evaluation per ply, move classification, and White/Black accuracy %.
 */
export function analyzeGameHistory(moves: Move[]): GameReviewSummary {
  const sim = new Chess();
  const plies: ReviewedPly[] = [];

  let whiteLossSum = 0;
  let whiteCount = 0;
  let blackLossSum = 0;
  let blackCount = 0;

  let prevBestEval = evaluateBoard(sim, 1.0);

  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const fenBefore = sim.fen();
    const bestMoveBefore = getBestMove(fenBefore, 2, false, 1.0);
    const bestEvalForMover = bestMoveBefore ? bestMoveBefore.score : prevBestEval;

    const played = sim.move({
      from: m.from,
      to: m.to,
      promotion: m.promotion,
    });
    const fenAfter = sim.fen();

    // Evaluate resulting position with depth-1 lookahead for stability
    const afterBest = sim.isGameOver() ? null : getBestMove(fenAfter, 1, false, 1.0);
    const evalAfter = afterBest ? afterBest.score : evaluateBoard(sim, 1.0);

    const isWhite = played.color === 'w';
    const rawLoss = isWhite ? bestEvalForMover - evalAfter : evalAfter - bestEvalForMover;
    const cpLoss = Math.max(0, Math.min(1000, Math.round(rawLoss)));

    if (isWhite) {
      whiteLossSum += cpLoss;
      whiteCount++;
    } else {
      blackLossSum += cpLoss;
      blackCount++;
    }

    plies.push({
      plyIndex: i,
      moveNumber: Math.floor(i / 2) + 1,
      color: played.color,
      san: played.san,
      from: played.from,
      to: played.to,
      fenBefore,
      fenAfter,
      evalCp: evalAfter,
      cpLoss,
      classification: classifyCpLoss(cpLoss),
    });

    prevBestEval = evalAfter;
  }

  return {
    plies,
    whiteAccuracy: whiteCount > 0 ? cpLossToAccuracy(whiteLossSum / whiteCount) : 100,
    blackAccuracy: blackCount > 0 ? cpLossToAccuracy(blackLossSum / blackCount) : 100,
  };
}

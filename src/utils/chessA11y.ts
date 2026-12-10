import { Chess, type PieceSymbol, type Square } from 'chess.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export const PIECE_FULL_NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

/**
 * Produces descriptive screen-reader square labels (preserving backward-compatible prefixes
 * like "Square e2", "Online Square e2", and "Puzzle square h5").
 */
export function formatSquareAriaLabel(
  prefix: 'Square' | 'Online Square' | 'Puzzle square',
  sq: Square,
  piece: { color: 'w' | 'b'; type: PieceSymbol } | null | undefined,
  opts?: {
    selected?: boolean;
    legalTarget?: boolean;
    isCheck?: boolean;
  }
): string {
  const parts: string[] = [
    piece
      ? `${prefix} ${sq} ${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_FULL_NAMES[piece.type]}`
      : `${prefix} ${sq}`,
  ];
  if (opts?.selected) parts.push('selected');
  if (opts?.legalTarget) parts.push('legal move');
  if (opts?.isCheck) parts.push('king in check');
  return parts.join(', ');
}

/**
 * Resolves the target square when navigating a chessboard via arrow keys, respecting orientation.
 */
export function getNextSquareFromKey(
  currentSq: Square,
  key: string,
  flipped: boolean
): Square | null {
  const fileIdx = FILES.indexOf(currentSq[0] as (typeof FILES)[number]);
  const rankNum = Number(currentSq[1]);
  if (fileIdx < 0 || !Number.isInteger(rankNum) || rankNum < 1 || rankNum > 8) return null;

  const dirSign = flipped ? -1 : 1;
  let nextFile = fileIdx;
  let nextRank = rankNum;

  switch (key) {
    case 'ArrowUp':
      nextRank += dirSign;
      break;
    case 'ArrowDown':
      nextRank -= dirSign;
      break;
    case 'ArrowRight':
      nextFile += dirSign;
      break;
    case 'ArrowLeft':
      nextFile -= dirSign;
      break;
    case 'Home':
      nextFile = flipped ? 7 : 0;
      break;
    case 'End':
      nextFile = flipped ? 0 : 7;
      break;
    default:
      return null;
  }

  if (nextFile < 0 || nextFile > 7 || nextRank < 1 || nextRank > 8) {
    return null;
  }
  return `${FILES[nextFile]}${nextRank}` as Square;
}

export function focusBoardSquare(boardContainer: HTMLElement | null, sq: Square): void {
  if (!boardContainer) return;
  const el = boardContainer.querySelector<HTMLElement>(`[data-square="${sq}"]`);
  el?.focus();
}

export function formatLiveMoveAnnouncement(
  move: { san: string; color: 'w' | 'b'; captured?: string } | null | undefined,
  opts?: { inCheck?: boolean; isCheckmate?: boolean; isDraw?: boolean }
): string {
  if (!move) return '';
  const side = move.color === 'w' ? 'White' : 'Black';
  const base = `${side} played ${move.san}${move.captured ? ', capture' : ''}`;
  if (opts?.isCheckmate) return `${base}. Checkmate!`;
  if (opts?.isDraw) return `${base}. Draw.`;
  if (opts?.inCheck) return `${base}. Check.`;
  return base;
}

/**
 * Parses an algebraic SAN move (e.g. "e4", "Nf3", "O-O") or UCI coordinate ("e2e4") against `fen`.
 */
export function parseMoveFromText(
  fen: string,
  rawInput: string
): { from: Square; to: Square; promotion?: PieceSymbol } | null {
  const cleaned = rawInput.trim();
  if (!cleaned) return null;

  try {
    const chess = new Chess(fen);
    const sanMatch = chess.move(cleaned);
    if (sanMatch) {
      return {
        from: sanMatch.from,
        to: sanMatch.to,
        promotion: sanMatch.promotion,
      };
    }
  } catch {
    // Try coordinate / relaxed casing fallback below
  }

  // Relaxed piece-letter casing (e.g. "nf3" -> "Nf3")
  if (/^[kqrbn][a-h1-8x+=#-]{2,6}$/i.test(cleaned)) {
    const capped = cleaned[0].toUpperCase() + cleaned.slice(1);
    try {
      const chess = new Chess(fen);
      const m = chess.move(capped);
      if (m) {
        return { from: m.from, to: m.to, promotion: m.promotion };
      }
    } catch {
      // Ignore invalid relaxed SAN
    }
  }

  // Coordinate fallback (e.g. "e2e4", "e7e8q")
  const coord = cleaned.toLowerCase();
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(coord)) {
    try {
      const chess = new Chess(fen);
      const m = chess.move({
        from: coord.slice(0, 2) as Square,
        to: coord.slice(2, 4) as Square,
        promotion: (coord[4] as PieceSymbol | undefined) ?? 'q',
      });
      if (m) {
        return { from: m.from, to: m.to, promotion: m.promotion };
      }
    } catch {
      return null;
    }
  }

  return null;
}

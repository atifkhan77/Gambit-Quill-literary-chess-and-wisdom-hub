import { Chess, DEFAULT_POSITION } from 'chess.js';
import {
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Play,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { BoardTheme, ChapterGame } from '../../types/game';
import { ChessPiece } from '../../components/ChessPieces';
import { PIECE_FULL_NAMES } from '../../utils/chessA11y';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

interface InlineGameBoardProps {
  game: ChapterGame;
  initialPly: number;
  activeTheme: BoardTheme;
  onPlayFromHere: (fen: string) => void;
}

export function InlineGameBoard({
  game,
  initialPly,
  activeTheme,
  onPlayFromHere,
}: InlineGameBoardProps) {
  const timeline = useMemo(() => {
    const fens: string[] = [DEFAULT_POSITION];
    const moves: Array<{
      moveNumber: number;
      color: 'w' | 'b';
      san: string;
      from: string;
      to: string;
    }> = [];

    const full = new Chess();
    try {
      full.loadPgn(game.pgn);
      const history = full.history({ verbose: true });
      const replay = new Chess();
      for (let i = 0; i < history.length; i++) {
        const m = replay.move(history[i]);
        fens.push(replay.fen());
        moves.push({
          moveNumber: Math.floor(i / 2) + 1,
          color: m.color,
          san: m.san,
          from: m.from,
          to: m.to,
        });
      }
    } catch {
      // Fall back to starting position only
    }

    return { fens, moves };
  }, [game.pgn]);

  const clampedInitial = Math.max(0, Math.min(initialPly, timeline.fens.length - 1));
  const [cursor, setCursor] = useState<number>(clampedInitial);

  const currentFen = timeline.fens[cursor] ?? DEFAULT_POSITION;
  const activeMove = cursor > 0 ? timeline.moves[cursor - 1] : null;
  const board = useMemo(() => new Chess(currentFen).board(), [currentFen]);

  const stepTo = (next: number) => {
    setCursor(Math.max(0, Math.min(next, timeline.fens.length - 1)));
  };

  const moveLabel = activeMove
    ? `Move ${activeMove.moveNumber}${activeMove.color === 'w' ? '. ' : '... '}${activeMove.san}`
    : 'Starting Position';

  return (
    <div
      data-testid={`inline-board-ply-${initialPly}`}
      className="my-6 rounded-2xl border border-amber-900/20 bg-white/95 p-4 text-stone-900 shadow-sm"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div>
          <p className="font-bold text-stone-900">
            {game.white} vs. {game.black} ({game.result})
          </p>
          <p className="text-stone-600" data-testid="inline-board-move-label">
            {moveLabel} • Ply {cursor} / {timeline.fens.length - 1}
          </p>
        </div>
        <button
          type="button"
          data-testid="play-from-here-btn"
          onClick={() => onPlayFromHere(currentFen)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 px-3 py-1.5 text-xs font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          <span>Play from here</span>
        </button>
      </div>

      <div
        role="region"
        tabIndex={0}
        aria-label={`Chess diagram at ${moveLabel}. Use Left and Right arrow keys to step through moves.`}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            stepTo(cursor - 1);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            stepTo(cursor + 1);
          } else if (e.key === 'Home') {
            e.preventDefault();
            stepTo(0);
          } else if (e.key === 'End') {
            e.preventDefault();
            stepTo(timeline.fens.length - 1);
          }
        }}
        className="mx-auto w-full max-w-[320px] aspect-square overflow-hidden rounded-xl border-4 shadow-md focus:outline-none"
        style={{ borderColor: activeTheme.borderColor }}
      >
        <div className="grid h-full w-full grid-cols-8 grid-rows-8">
          {RANKS.map((rank, rIdx) =>
            FILES.map((file, fIdx) => {
              const sq = `${file}${rank}`;
              const isLight = (rIdx + fIdx) % 2 === 0;
              const piece = board[rIdx][fIdx];
              const isHighlight = activeMove?.from === sq || activeMove?.to === sq;

              return (
                <div
                  key={sq}
                  role="img"
                  aria-label={
                    piece
                      ? `${sq} ${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_FULL_NAMES[piece.type]}`
                      : sq
                  }
                  style={{
                    backgroundColor: isLight ? activeTheme.lightSquare : activeTheme.darkSquare,
                  }}
                  className="relative flex items-center justify-center"
                >
                  {isHighlight && (
                    <div className="pointer-events-none absolute inset-0 bg-amber-400/40" />
                  )}
                  {piece && (
                    <div className="relative z-10 h-[82%] w-[82%]">
                      <ChessPiece type={piece.type} color={piece.color} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="sr-only" aria-live="polite" data-testid="inline-board-announcer">
        {moveLabel}
      </div>

      <div className="mt-3 flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => stepTo(0)}
          disabled={cursor === 0}
          aria-label="First move"
          className="rounded-lg border border-stone-200 p-1.5 text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronFirst className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => stepTo(cursor - 1)}
          disabled={cursor === 0}
          aria-label="Previous move"
          className="rounded-lg border border-stone-200 p-1.5 text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => stepTo(cursor + 1)}
          disabled={cursor >= timeline.fens.length - 1}
          aria-label="Next move"
          className="rounded-lg border border-stone-200 p-1.5 text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => stepTo(timeline.fens.length - 1)}
          disabled={cursor >= timeline.fens.length - 1}
          aria-label="Last move"
          className="rounded-lg border border-stone-200 p-1.5 text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLast className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

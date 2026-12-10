import { Chess, type Square } from 'chess.js';
import { useMemo, useRef, useState } from 'react';
import type { BoardTheme, TacticsPuzzle } from '../types/game';
import {
  focusBoardSquare,
  formatSquareAriaLabel,
  getNextSquareFromKey,
} from '../utils/chessA11y';
import { ChessPiece } from './ChessPieces';
import { SanMoveInput } from './SanMoveInput';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

interface PuzzleBoardProps {
  puzzle: TacticsPuzzle;
  activeTheme: BoardTheme;
  acceptedUci?: string[];
  singleAttempt?: boolean;
  onAttemptComplete: (solved: boolean, playedUci?: string) => void;
}

export function PuzzleBoard({
  puzzle,
  activeTheme,
  acceptedUci,
  singleAttempt = true,
  onAttemptComplete,
}: PuzzleBoardProps) {
  const [fen, setFen] = useState(puzzle.fen);
  const [stepIdx, setStepIdx] = useState(0);
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [focusedSq, setFocusedSq] = useState<Square>('e2');
  const [draggedFrom, setDraggedFrom] = useState<Square | null>(null);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');
  const boardContainerRef = useRef<HTMLDivElement | null>(null);

  const chess = useMemo(() => new Chess(fen), [fen]);
  const board = chess.board();
  const turn = chess.turn();
  const locked = status === 'solved' || (singleAttempt && status === 'wrong');

  const legalTargets = useMemo(() => {
    const set = new Set<Square>();
    if (!selectedSq || locked) return set;
    for (const m of chess.moves({ square: selectedSq, verbose: true })) {
      set.add(m.to);
    }
    return set;
  }, [chess, locked, selectedSq]);

  const tryMove = (from: Square, to: Square): boolean => {
    if (locked) return false;
    const expectedUci = puzzle.solutionUci[stepIdx];
    if (!expectedUci) return false;

    const sim = new Chess(fen);
    const legal = sim.moves({ square: from, verbose: true }).find((m) => m.to === to);
    if (!legal) return false;

    const playedUci = `${from}${to}${legal.promotion ?? ''}`;
    const isAccepted =
      stepIdx === 0 && acceptedUci && acceptedUci.length > 0
        ? acceptedUci.some((u) => u.toLowerCase() === playedUci || u.slice(0, 4).toLowerCase() === `${from}${to}`)
        : playedUci === expectedUci || `${from}${to}` === expectedUci.slice(0, 4);

    if (isAccepted) {
      sim.move({ from, to, promotion: legal.promotion ?? 'q' });
      setFen(sim.fen());
      setSelectedSq(null);

      if (stepIdx + 1 >= puzzle.solutionUci.length) {
        setStatus('solved');
        onAttemptComplete(true, playedUci);
      } else {
        const replyUci = puzzle.solutionUci[stepIdx + 1];
        if (replyUci) {
          sim.move({
            from: replyUci.slice(0, 2) as Square,
            to: replyUci.slice(2, 4) as Square,
          });
          setFen(sim.fen());
          setStepIdx(stepIdx + 2);
        }
        setStatus('playing');
      }
      return true;
    }

    setStatus('wrong');
    setSelectedSq(null);
    if (singleAttempt) {
      onAttemptComplete(false, playedUci);
    }
    return true;
  };

  const handleSquareClick = (sq: Square) => {
    if (locked) return;
    if (!singleAttempt && status === 'wrong') setStatus('playing');

    const piece = chess.get(sq);
    if (selectedSq) {
      if (selectedSq === sq) {
        setSelectedSq(null);
        return;
      }
      if (legalTargets.has(sq)) {
        tryMove(selectedSq, sq);
        return;
      }
      if (piece && piece.color === turn) {
        setSelectedSq(sq);
        return;
      }
      setSelectedSq(null);
      return;
    }

    if (piece && piece.color === turn) {
      setSelectedSq(sq);
    }
  };

  return (
    <div className="flex flex-col items-center">
      <div
        ref={boardContainerRef}
        role="group"
        aria-label={`Daily puzzle board for ${puzzle.title}`}
        className="relative w-full max-w-[380px] aspect-square select-none overflow-hidden rounded-2xl border-[5px] shadow-lg"
        style={{ borderColor: activeTheme.borderColor }}
      >
        <div className="grid h-full w-full grid-cols-8 grid-rows-8">
          {RANKS.map((rank, rIdx) =>
            FILES.map((file, fIdx) => {
              const sq = `${file}${rank}` as Square;
              const isLight = (rIdx + fIdx) % 2 === 0;
              const piece = board[rIdx][fIdx];
              const isSelected = selectedSq === sq;
              const isTarget = legalTargets.has(sq);

              return (
                <div
                  key={sq}
                  data-square={sq}
                  role="button"
                  tabIndex={focusedSq === sq ? 0 : -1}
                  aria-label={formatSquareAriaLabel('Puzzle square', sq, piece, {
                    selected: isSelected,
                    legalTarget: isTarget,
                  })}
                  onFocus={() => setFocusedSq(sq)}
                  onClick={() => handleSquareClick(sq)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSquareClick(sq);
                      return;
                    }
                    const nextSq = getNextSquareFromKey(sq, e.key, false);
                    if (nextSq) {
                      e.preventDefault();
                      setFocusedSq(nextSq);
                      focusBoardSquare(boardContainerRef.current, nextSq);
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggedFrom && draggedFrom !== sq) {
                      tryMove(draggedFrom, sq);
                    }
                    setDraggedFrom(null);
                  }}
                  style={{
                    backgroundColor: isLight ? activeTheme.lightSquare : activeTheme.darkSquare,
                  }}
                  className="relative flex items-center justify-center cursor-pointer"
                >
                  {isSelected && (
                    <div className="pointer-events-none absolute inset-0 bg-amber-500/45 ring-2 ring-inset ring-amber-700" />
                  )}
                  {fIdx === 0 && (
                    <span
                      className="pointer-events-none absolute left-1 top-0.5 text-[10px] font-bold opacity-75"
                      style={{ color: isLight ? activeTheme.darkSquare : activeTheme.lightSquare }}
                    >
                      {rank}
                    </span>
                  )}
                  {rIdx === 7 && (
                    <span
                      className="pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-bold opacity-75"
                      style={{ color: isLight ? activeTheme.darkSquare : activeTheme.lightSquare }}
                    >
                      {file}
                    </span>
                  )}
                  {isTarget && !piece && (
                    <div className="pointer-events-none z-10 h-[28%] w-[28%] rounded-full bg-stone-900/25" />
                  )}
                  {isTarget && piece && (
                    <div className="pointer-events-none absolute inset-1 z-10 rounded-full border-[4px] border-stone-900/30" />
                  )}
                  {piece && (
                    <div
                      draggable={!locked && piece.color === turn}
                      onDragStart={() => {
                        setDraggedFrom(sq);
                        setSelectedSq(sq);
                      }}
                      onDragEnd={() => setDraggedFrom(null)}
                      className="relative z-10 h-[84%] w-[84%]"
                    >
                      <ChessPiece type={piece.type} color={piece.color} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="sr-only" aria-live="polite">
        {status === 'solved'
          ? `Solution found! ${puzzle.explanation}`
          : status === 'wrong'
            ? `Incorrect move. ${puzzle.explanation}`
            : `${turn === 'w' ? 'White' : 'Black'} to play in ${puzzle.title}.`}
      </div>

      <div className="mt-2 w-full max-w-[380px]">
        <SanMoveInput fen={fen} disabled={locked} onSubmitMove={(from, to) => tryMove(from, to)} />
      </div>
    </div>
  );
}

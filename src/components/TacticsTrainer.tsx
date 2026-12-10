import { Chess, type Square } from 'chess.js';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useGame } from '../context/useGame';
import { TACTICS_PUZZLES } from '../data/puzzlesData';
import {
  focusBoardSquare,
  formatSquareAriaLabel,
  getNextSquareFromKey,
} from '../utils/chessA11y';
import { ChessPiece } from './ChessPieces';
import { SanMoveInput } from './SanMoveInput';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function TacticsTrainer() {
  const { player, activeTheme, recordPuzzleSolved, enqueueReviewItem } = useGame();

  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const activePuzzle = TACTICS_PUZZLES[puzzleIdx];

  const [fen, setFen] = useState<string>(activePuzzle.fen);
  const [stepIdx, setStepIdx] = useState(0);
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [focusedSq, setFocusedSq] = useState<Square>('e2');
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const [draggedFrom, setDraggedFrom] = useState<Square | null>(null);
  const [hintSq, setHintSq] = useState<Square | null>(null);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved'>('playing');

  const selectPuzzle = (nextIdx: number) => {
    const p = TACTICS_PUZZLES[nextIdx];
    setPuzzleIdx(nextIdx);
    setFen(p.fen);
    setStepIdx(0);
    setSelectedSq(null);
    setDraggedFrom(null);
    setHintSq(null);
    setStatus('playing');
  };

  const chess = useMemo(() => new Chess(fen), [fen]);
  const board = chess.board();
  const turn = chess.turn();

  const legalTargets = useMemo(() => {
    const set = new Set<Square>();
    if (!selectedSq || status === 'solved') return set;
    for (const m of chess.moves({ square: selectedSq, verbose: true })) {
      set.add(m.to);
    }
    return set;
  }, [chess, selectedSq, status]);

  const tryPuzzleMove = (from: Square, to: Square): boolean => {
    if (status === 'solved') return false;
    const expectedUci = activePuzzle.solutionUci[stepIdx];
    if (!expectedUci) return false;

    const sim = new Chess(fen);
    const legal = sim.moves({ square: from, verbose: true }).find((m) => m.to === to);
    if (!legal) return false;

    const playedUci = `${from}${to}${legal.promotion ?? ''}`;
    if (playedUci === expectedUci || `${from}${to}` === expectedUci.slice(0, 4)) {
      sim.move({ from, to, promotion: legal.promotion ?? 'q' });
      setFen(sim.fen());
      setSelectedSq(null);
      setHintSq(null);

      if (stepIdx + 1 >= activePuzzle.solutionUci.length) {
        setStatus('solved');
        recordPuzzleSolved(activePuzzle.id, activePuzzle.rewardInk, 25);
      } else {
        // Apply opponent forced reply if multi-move puzzle
        const replyUci = activePuzzle.solutionUci[stepIdx + 1];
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
    } else {
      setStatus('wrong');
      setSelectedSq(null);
      void enqueueReviewItem({ kind: 'puzzle', puzzleId: activePuzzle.id });
      return true;
    }
  };

  const handleSquareClick = (sq: Square) => {
    if (status === 'solved') return;
    if (status === 'wrong') setStatus('playing');

    const piece = chess.get(sq);
    if (selectedSq) {
      if (selectedSq === sq) {
        setSelectedSq(null);
        return;
      }
      if (legalTargets.has(sq)) {
        tryPuzzleMove(selectedSq, sq);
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

  const isAlreadySolved = player.solvedPuzzleIds.includes(activePuzzle.id);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        {/* Left: Puzzle Chessboard */}
        <div className="flex flex-col items-center">
          <div className="mb-3 flex w-full max-w-[540px] items-center justify-between rounded-2xl border border-amber-900/15 bg-white px-4 py-3 shadow-sm">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-amber-800">
                {activePuzzle.theme} • Rated {activePuzzle.rating}
              </span>
              <h1 className="font-display text-lg font-bold text-stone-900">
                {activePuzzle.title}
              </h1>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${turn === 'w'
                ? 'border border-stone-300 bg-stone-100 text-stone-800'
                : 'bg-stone-900 text-amber-50'
                }`}
            >
              {turn === 'w' ? 'White to Play' : 'Black to Play'}
            </span>
          </div>

          <div
            ref={boardContainerRef}
            role="group"
            aria-label={`Tactics board for ${activePuzzle.title}`}
            className="relative w-full max-w-[540px] aspect-square select-none overflow-hidden rounded-2xl border-[6px] shadow-2xl"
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
                  const isHint = hintSq === sq;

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
                          tryPuzzleMove(draggedFrom, sq);
                        }
                        setDraggedFrom(null);
                      }}
                      style={{
                        backgroundColor: isLight
                          ? activeTheme.lightSquare
                          : activeTheme.darkSquare,
                      }}
                      className={`relative flex items-center justify-center cursor-pointer ${isHint ? 'animate-hint-square z-10' : ''
                        }`}
                    >
                      {isSelected && (
                        <div className="pointer-events-none absolute inset-0 bg-amber-500/45 ring-2 ring-inset ring-amber-700" />
                      )}

                      {fIdx === 0 && (
                        <span
                          className="pointer-events-none absolute left-1 top-0.5 text-[10px] font-bold opacity-70"
                          style={{
                            color: isLight ? activeTheme.darkSquare : activeTheme.lightSquare,
                          }}
                        >
                          {rank}
                        </span>
                      )}
                      {rIdx === 7 && (
                        <span
                          className="pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-bold opacity-70"
                          style={{
                            color: isLight ? activeTheme.darkSquare : activeTheme.lightSquare,
                          }}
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
                          draggable={status !== 'solved' && piece.color === turn}
                          onDragStart={() => {
                            setDraggedFrom(sq);
                            setSelectedSq(sq);
                          }}
                          onDragEnd={() => setDraggedFrom(null)}
                          className="relative z-10 h-[84%] w-[84%] transition-transform hover:scale-105"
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

          <div className="sr-only" aria-live="polite" data-testid="tactics-live-announcer">
            {status === 'solved'
              ? `Solution found! ${activePuzzle.explanation}`
              : status === 'wrong'
                ? 'Not the strongest move. Look for checks, captures, or undefended pieces.'
                : `${turn === 'w' ? 'White' : 'Black'} to play for ${activePuzzle.title}.`}
          </div>

          <SanMoveInput
            fen={fen}
            disabled={status === 'solved'}
            onSubmitMove={(from, to) => tryPuzzleMove(from, to)}
          />
        </div>

        {/* Right: Tactics Dashboard & Controls */}
        <aside className="space-y-4">
          {/* Rating Card */}
          <div className="rounded-2xl border border-amber-900/15 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-amber-700" />
                <h2 className="font-display text-lg font-bold text-stone-900">Tactics Trainer</h2>
              </div>
              <span
                data-testid="tactics-rating"
                className="rounded-full bg-stone-900 px-3 py-1 text-xs font-bold text-amber-200 tabular-nums"
              >
                Rating: {player.tacticsRating}
              </span>
            </div>
            <p className="mt-2 text-xs text-stone-600">
              Find the winning tactic on the board. First-time solutions award{' '}
              <strong className="text-amber-800">+5 Ink</strong> and boost your Tactics Rating.
            </p>
            <div className="mt-3 flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-xs">
              <span className="font-medium text-stone-600">Puzzles Solved</span>
              <span className="font-bold text-stone-900">
                {player.solvedPuzzleIds.length} / {TACTICS_PUZZLES.length}
              </span>
            </div>
          </div>

          {/* Feedback Card */}
          <div className="rounded-2xl border border-amber-900/15 bg-white p-5 shadow-sm space-y-4">
            {status === 'solved' ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  <span>Tactic Solved!</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed">{activePuzzle.explanation}</p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => selectPuzzle((puzzleIdx + 1) % TACTICS_PUZZLES.length)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 cursor-pointer"
                  >
                    <span>Next Puzzle</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ) : status === 'wrong' ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-950">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <XCircle className="h-5 w-5 text-rose-600" />
                  <span>Not the strongest move</span>
                </div>
                <p className="mt-1 text-xs">Look for checks, captures, or undefended pieces.</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-amber-950">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider">
                    Find the Best Move
                  </span>
                  {isAlreadySolved ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      <Award className="h-3 w-3" /> Solved
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/70 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                      <Sparkles className="h-3 w-3" /> +{activePuzzle.rewardInk} Ink
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-stone-700">
                  Click or drag a piece to execute the winning {activePuzzle.theme.toLowerCase()}.
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={status === 'solved'}
                onClick={() => {
                  const uci = activePuzzle.solutionUci[stepIdx];
                  if (uci) setHintSq(uci.slice(0, 2) as Square);
                }}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-40 cursor-pointer"
              >
                <Lightbulb className="h-3.5 w-3.5 text-amber-700" />
                Nudge Piece
              </button>
              <button
                type="button"
                onClick={() => selectPuzzle(puzzleIdx)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          {/* Puzzle Selector */}
          <div className="rounded-2xl border border-amber-900/15 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-bold text-stone-900">
                Puzzle Bank ({puzzleIdx + 1}/{TACTICS_PUZZLES.length})
              </h3>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() =>
                    selectPuzzle(
                      (puzzleIdx - 1 + TACTICS_PUZZLES.length) % TACTICS_PUZZLES.length
                    )
                  }
                  className="rounded-lg border border-stone-200 p-1 text-stone-600 hover:bg-stone-50 cursor-pointer"
                  aria-label="Previous puzzle"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => selectPuzzle((puzzleIdx + 1) % TACTICS_PUZZLES.length)}
                  className="rounded-lg border border-stone-200 p-1 text-stone-600 hover:bg-stone-50 cursor-pointer"
                  aria-label="Next puzzle"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              {TACTICS_PUZZLES.map((p, idx) => {
                const solved = player.solvedPuzzleIds.includes(p.id);
                const active = idx === puzzleIdx;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectPuzzle(idx)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${active
                      ? 'border-stone-900 bg-stone-900 text-amber-50'
                      : 'border-stone-100 bg-stone-50/70 text-stone-800 hover:bg-amber-50/60'
                      }`}
                  >
                    <span className="truncate font-semibold">
                      {idx + 1}. {p.title}
                    </span>
                    <span className="ml-2 shrink-0 text-[10px] opacity-80">
                      {solved ? '✓ Solved' : p.theme}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

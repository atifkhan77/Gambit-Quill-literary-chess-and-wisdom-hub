import { Chess, DEFAULT_POSITION, type Move } from 'chess.js';
import {
  BarChart3,
  BookMarked,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Loader2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAuth } from '../context/useAuth';
import { useGame } from '../context/useGame';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { readGeminiKey } from '../ai/geminiKeyStore';
import { analyzeGameHistory, type MoveClassification } from '../utils/chessAI';
import { ChessPiece } from './ChessPieces';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

interface GameReviewModalProps {
  moves: Move[];
  whiteName?: string;
  blackName?: string;
  openingName?: string;
  result?: '1-0' | '0-1' | '1/2-1/2' | '*';
  onClose: () => void;
}

const BADGE_STYLE: Record<MoveClassification, string> = {
  Best: 'bg-emerald-100 text-emerald-800',
  Good: 'bg-sky-100 text-sky-800',
  Inaccuracy: 'bg-amber-100 text-amber-800',
  Mistake: 'bg-orange-100 text-orange-800',
  Blunder: 'bg-rose-100 text-rose-800',
};

function formatEvalLabel(evalCp: number): string {
  if (evalCp >= 90000) return 'Mate';
  if (evalCp <= -90000) return '-Mate';
  const pawns = (evalCp / 100).toFixed(1);
  return evalCp > 0 ? `+${pawns}` : pawns;
}

function evalToWhitePercent(evalCp: number): number {
  if (evalCp >= 90000) return 98;
  if (evalCp <= -90000) return 2;
  const clamped = Math.max(-1000, Math.min(1000, evalCp));
  return Math.round(50 + (clamped / 1000) * 46);
}

export function GameReviewModal({
  moves,
  whiteName = 'White',
  blackName = 'Black',
  openingName,
  result,
  onClose,
}: GameReviewModalProps) {
  const dialogRef = useAccessibleModal({ onClose });
  const { user } = useAuth();
  const { activeTheme, saveChronicleChapter } = useGame();
  const review = useMemo(() => analyzeGameHistory(moves), [moves]);
  const [writingChronicle, setWritingChronicle] = useState(false);

  const handleWriteChronicle = async () => {
    if (writingChronicle || moves.length === 0) return;
    setWritingChronicle(true);
    try {
      const replay = new Chess();
      for (const m of moves) {
        replay.move({ from: m.from, to: m.to, promotion: m.promotion });
      }
      const derivedResult: '1-0' | '0-1' | '1/2-1/2' | '*' =
        result ??
        (replay.isCheckmate()
          ? replay.turn() === 'w'
            ? '0-1'
            : '1-0'
          : replay.isDraw()
            ? '1/2-1/2'
            : '*');
      const pgn = replay.pgn();
      const [{ generateChronicle }, { formatChronicleContent }] = await Promise.all([
        import('../features/chronicle/chronicleGenerator'),
        import('../features/chronicle/chronicleTemplate'),
      ]);
      const geminiApiKey = user?.id ? readGeminiKey(user.id).apiKey : undefined;
      const { draft } = await generateChronicle(
        {
          pgn,
          whiteName,
          blackName,
          result: derivedResult,
          openingName,
          review,
        },
        { geminiApiKey }
      );
      const content = formatChronicleContent(draft, moves.length);
      const saved = await saveChronicleChapter({
        title: draft.title,
        content,
        game: {
          pgn,
          white: whiteName,
          black: blackName,
          event: 'Gambit & Quill Chronicle',
          result: derivedResult,
        },
      });
      if (saved) {
        onClose();
      }
    } finally {
      setWritingChronicle(false);
    }
  };

  // -1 = starting position, 0..plies.length - 1 = after that ply
  const [cursor, setCursor] = useState<number>(review.plies.length - 1);

  const activePly = cursor >= 0 ? review.plies[cursor] : null;
  const currentFen = activePly ? activePly.fenAfter : DEFAULT_POSITION;
  const currentEval = activePly ? activePly.evalCp : 15;
  const whiteBarPct = evalToWhitePercent(currentEval);

  const board = useMemo(() => new Chess(currentFen).board(), [currentFen]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-xs">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Game Review"
        className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-amber-900/20 bg-[#fffcf5] p-6 shadow-2xl sm:p-8"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
          aria-label="Close game review"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pr-10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-900 text-amber-200">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-stone-900">Game Review</h2>
              <p className="text-xs text-stone-500">
                Engine evaluation, accuracy breakdown, and move-by-move inspection
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="write-chronicle-btn"
            disabled={writingChronicle || moves.length === 0}
            onClick={() => void handleWriteChronicle()}
            className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-amber-50 hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
          >
            {writingChronicle ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <BookMarked className="h-4 w-4 text-amber-300" />
            )}
            <span>Write the Chronicle</span>
          </button>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-[auto_minmax(0,1fr)]">
          {/* Board + Evaluation Bar */}
          <div className="flex items-stretch gap-3 justify-center">
            {/* Vertical Evaluation Bar */}
            <div
              data-testid="eval-bar"
              aria-label="Evaluation Bar"
              className="flex w-7 flex-col justify-between overflow-hidden rounded-lg border border-stone-300 bg-stone-900 shadow-inner"
            >
              <div
                className="w-full bg-stone-100 transition-all duration-300"
                style={{ height: `${100 - whiteBarPct}%`, backgroundColor: '#1c1917' }}
              />
              <div
                className="flex w-full items-end justify-center bg-[#faf6ef] pb-1 text-[9px] font-bold text-stone-900 transition-all duration-300"
                style={{ height: `${whiteBarPct}%` }}
              >
                {formatEvalLabel(currentEval)}
              </div>
            </div>

            {/* Review Board */}
            <div
              className="grid h-[300px] w-[300px] sm:h-[340px] sm:w-[340px] grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border-4 shadow-lg"
              style={{ borderColor: activeTheme.borderColor }}
            >
              {RANKS.map((rank, rIdx) =>
                FILES.map((file, fIdx) => {
                  const sq = `${file}${rank}`;
                  const isLight = (rIdx + fIdx) % 2 === 0;
                  const piece = board[rIdx][fIdx];
                  const isHighlight = activePly?.from === sq || activePly?.to === sq;

                  return (
                    <div
                      key={sq}
                      style={{
                        backgroundColor: isLight
                          ? activeTheme.lightSquare
                          : activeTheme.darkSquare,
                      }}
                      className="relative flex items-center justify-center"
                    >
                      {isHighlight && (
                        <div className="pointer-events-none absolute inset-0 bg-amber-400/40" />
                      )}
                      {piece && (
                        <div className="relative z-10 h-[84%] w-[84%]">
                          <ChessPiece type={piece.type} color={piece.color} />
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Accuracy & Move Navigation */}
          <div className="flex flex-col justify-between space-y-4">
            {/* Accuracy % Cards */}
            <div className="grid grid-cols-2 gap-3">
              <div
                data-testid="white-accuracy"
                className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                  White Accuracy
                </span>
                <p className="mt-1 font-display text-2xl font-bold text-stone-900">
                  {review.whiteAccuracy}%
                </p>
              </div>
              <div
                data-testid="black-accuracy"
                className="rounded-2xl border border-stone-200 bg-stone-900 p-4 text-amber-50 shadow-xs"
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-200/75">
                  Black Accuracy
                </span>
                <p className="mt-1 font-display text-2xl font-bold text-white">
                  {review.blackAccuracy}%
                </p>
              </div>
            </div>

            {/* Active Move Summary */}
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 text-xs">
              {activePly ? (
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-stone-900">
                      Move {activePly.moveNumber}
                      {activePly.color === 'w' ? '. ' : '... '}
                      {activePly.san}
                    </span>
                    <span className="ml-2 text-stone-500">
                      Eval: <strong>{formatEvalLabel(activePly.evalCp)}</strong>
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${BADGE_STYLE[activePly.classification]
                      }`}
                  >
                    {activePly.classification}
                  </span>
                </div>
              ) : (
                <span className="text-stone-500">Starting Position — Eval: +0.1</span>
              )}
            </div>

            {/* Move List */}
            <div className="max-h-44 flex-1 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-3">
              {review.plies.length === 0 ? (
                <p className="py-6 text-center text-xs text-stone-400">No moves recorded.</p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  {review.plies.map((ply) => {
                    const isCurrent = ply.plyIndex === cursor;
                    return (
                      <button
                        key={ply.plyIndex}
                        type="button"
                        onClick={() => setCursor(ply.plyIndex)}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${isCurrent
                          ? 'border-stone-900 bg-stone-900 text-amber-50'
                          : 'border-stone-100 bg-stone-50/70 text-stone-800 hover:bg-amber-50'
                          }`}
                      >
                        <span className="font-mono font-semibold">
                          {ply.moveNumber}
                          {ply.color === 'w' ? '.' : '...'} {ply.san}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${isCurrent
                            ? 'bg-white/15 text-amber-200'
                            : BADGE_STYLE[ply.classification]
                            }`}
                        >
                          {ply.classification}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Navigation Controls */}
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                aria-label="First move"
                onClick={() => setCursor(-1)}
                disabled={cursor <= -1}
                className="rounded-xl border border-stone-200 bg-white p-2.5 text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronFirst className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Previous move"
                onClick={() => setCursor((c) => Math.max(-1, c - 1))}
                disabled={cursor <= -1}
                className="rounded-xl border border-stone-200 bg-white p-2.5 text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next move"
                onClick={() => setCursor((c) => Math.min(review.plies.length - 1, c + 1))}
                disabled={cursor >= review.plies.length - 1}
                className="rounded-xl border border-stone-200 bg-white p-2.5 text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Last move"
                onClick={() => setCursor(review.plies.length - 1)}
                disabled={cursor >= review.plies.length - 1}
                className="rounded-xl border border-stone-200 bg-white p-2.5 text-stone-700 hover:bg-stone-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLast className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

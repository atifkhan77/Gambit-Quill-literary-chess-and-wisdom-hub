import {
  BookOpen,
  Brain,
  CheckCircle2,
  Flame,
  Share2,
  Sparkles,
  Target,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { PuzzleBoard } from '../../components/PuzzleBoard';
import { useAuth } from '../../context/useAuth';
import { useGame } from '../../context/useGame';
import { TACTICS_PUZZLES } from '../../data/puzzlesData';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import type { ConceptualMcqQuestion, TacticsPuzzle } from '../../types/game';
import {
  buildFolioShareText,
  getFolioForDate,
  getLocalDateISO,
} from './folioSelector';
import {
  buildEmptyFolioRecord,
  computeFolioStreaks,
  getFolioRecordsForUser,
  isFolioAttempted,
  saveFolioRecord,
  type DailyFolioRecord,
} from './folioStore';
import { loadPuzzlePack } from './puzzlePack';

function FolioPuzzleModal({
  puzzle,
  initialResult,
  onComplete,
  onClose,
}: {
  puzzle: TacticsPuzzle;
  initialResult: 'solved' | 'failed' | null;
  onComplete: (solved: boolean) => void;
  onClose: () => void;
}) {
  const { activeTheme } = useGame();
  const dialogRef = useAccessibleModal({ onClose });
  const [result, setResult] = useState<'solved' | 'failed' | null>(initialResult);

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Daily Folio Puzzle: ${puzzle.title}`}
        className="relative w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-[#fbf8f1] text-stone-900 shadow-2xl border border-stone-300 overflow-hidden"
      >
        <div className="shrink-0 border-b border-stone-200 px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
              Daily Folio Puzzle • {puzzle.theme} ({puzzle.rating})
            </span>
            <h3 className="font-display text-lg font-bold text-stone-900">{puzzle.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily puzzle"
            className="rounded-full p-1.5 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <PuzzleBoard
            puzzle={puzzle}
            activeTheme={activeTheme}
            singleAttempt
            onAttemptComplete={(solved) => {
              setResult(solved ? 'solved' : 'failed');
              onComplete(solved);
            }}
          />

          {result && (
            <div
              className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
                result === 'solved'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-rose-300 bg-rose-50 text-rose-950'
              }`}
            >
              <p className="font-bold">
                {result === 'solved' ? 'Solved!' : 'Not quite — recorded for today.'}
              </p>
              <p className="mt-1">{puzzle.explanation}</p>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-stone-200 px-5 py-3 flex justify-end bg-[#f5f0e6]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

function FolioQuestionModal({
  chapterTitle,
  question,
  initialResult,
  onComplete,
  onClose,
}: {
  chapterTitle: string;
  question: ConceptualMcqQuestion;
  initialResult: 'correct' | 'wrong' | null;
  onComplete: (correct: boolean) => void;
  onClose: () => void;
}) {
  const dialogRef = useAccessibleModal({ onClose });
  const [selectedIdx, setSelectedIdx] = useState<number | null>(
    initialResult === 'correct' ? question.correctIndex : null
  );
  const [result, setResult] = useState<'correct' | 'wrong' | null>(initialResult);

  const handlePick = (idx: number) => {
    if (result !== null) return;
    setSelectedIdx(idx);
    const correct = idx === question.correctIndex;
    setResult(correct ? 'correct' : 'wrong');
    onComplete(correct);
  };

  const modalContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Daily Folio Question"
        className="relative w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-[#fbf8f1] text-stone-900 shadow-2xl border border-stone-300 overflow-hidden"
      >
        <div className="shrink-0 border-b border-stone-200 px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-900">
              Daily Folio Question • {chapterTitle}
            </span>
            <h3 className="mt-0.5 font-display text-lg font-bold text-stone-900">
              Conceptual Reflection
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close daily question"
            className="rounded-full p-1.5 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          <p className="font-serif text-base font-medium leading-relaxed text-stone-900">
            {question.prompt}
          </p>

          <div className="space-y-2">
            {question.options.map((opt, idx) => {
              const isAnswered = result !== null;
              const isCorrectOpt = idx === question.correctIndex;
              const isPicked = idx === selectedIdx;
              let style = 'border-stone-200 bg-white text-stone-800 hover:border-amber-700';
              if (isAnswered) {
                if (isCorrectOpt) {
                  style = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                } else if (isPicked) {
                  style = 'border-rose-500 bg-rose-50 text-rose-950';
                } else {
                  style = 'border-stone-200 bg-stone-50 text-stone-600';
                }
              }
              return (
                <button
                  key={idx}
                  type="button"
                  data-testid={`folio-mcq-opt-${idx}`}
                  disabled={isAnswered}
                  onClick={() => handlePick(idx)}
                  className={`w-full rounded-xl border p-3 text-left text-xs sm:text-sm transition cursor-pointer disabled:cursor-default ${style}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {result && (
            <div className="rounded-xl border border-amber-900/15 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-stone-800">
              <p className="font-bold text-stone-900">
                {result === 'correct' ? 'Insightful!' : 'Recorded for today.'}
              </p>
              <p className="mt-1">{question.explanation}</p>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-stone-200 px-5 py-3 flex justify-end bg-[#f5f0e6]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

export function DailyFolioCard() {
  const { user } = useAuth();
  const { allBooks, allQuotes, openBookChapter, claimDailyFolioReward, pushToast } = useGame();
  const userId = user?.id ?? 'guest';
  const todayISO = getLocalDateISO();

  const [puzzles, setPuzzles] = useState<TacticsPuzzle[]>(TACTICS_PUZZLES);
  const [records, setRecords] = useState<DailyFolioRecord[]>([]);
  const [puzzleModalOpen, setPuzzleModalOpen] = useState(false);
  const [questionModalOpen, setQuestionModalOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void loadPuzzlePack().then((loaded) => {
      if (active) setPuzzles(loaded);
    });
    void getFolioRecordsForUser(userId).then((recs) => {
      if (active) setRecords(recs);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const folio = useMemo(
    () =>
      getFolioForDate(todayISO, {
        books: allBooks,
        quotes: allQuotes,
        puzzles,
      }),
    [allBooks, allQuotes, puzzles, todayISO]
  );

  const todayRecord = useMemo(
    () => records.find((r) => r.dateISO === todayISO) ?? buildEmptyFolioRecord(userId, todayISO),
    [records, todayISO, userId]
  );

  const streaks = useMemo(() => computeFolioStreaks(records, todayISO), [records, todayISO]);

  const passageQuote = useMemo(
    () => allQuotes.find((q) => q.id === folio.passage.quoteId),
    [allQuotes, folio.passage.quoteId]
  );

  const puzzleObj = useMemo(
    () => puzzles.find((p) => p.id === folio.puzzleId) ?? puzzles[0],
    [folio.puzzleId, puzzles]
  );

  const questionEntry = useMemo(() => {
    const book = allBooks.find((b) => b.id === folio.question.bookId);
    const ch = book?.chapters.find((c) => c.id === folio.question.chapterId);
    const q = ch?.quiz.find((item) => item.id === folio.question.questionId) as
      | ConceptualMcqQuestion
      | undefined;
    return { chapterTitle: ch?.title ?? 'Chapter', question: q };
  }, [allBooks, folio.question]);

  const persistUpdate = async (patch: Partial<DailyFolioRecord>) => {
    const updated: DailyFolioRecord = {
      ...todayRecord,
      ...patch,
      updatedAt: Date.now(),
    };

    if (isFolioAttempted(updated) && !updated.claimed) {
      updated.claimed = true;
      const nextRecords = [...records.filter((r) => r.dateISO !== todayISO), updated];
      void claimDailyFolioReward(todayISO, computeFolioStreaks(nextRecords, todayISO).streak);
    }

    setRecords((prev) => {
      const rest = prev.filter((r) => r.dateISO !== todayISO);
      return [...rest, updated];
    });
    await saveFolioRecord(updated);
  };

  const handleOpenPassage = () => {
    void persistUpdate({ passageDone: true });
    openBookChapter(folio.passage.bookId, folio.passage.chapterId);
  };

  const handleShare = async () => {
    const text = buildFolioShareText(folio, todayRecord, streaks.streak);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      pushToast('Copied Daily Folio result!', 'info');
    } catch {
      pushToast('Unable to share right now.', 'info');
    }
  };

  const completedCount =
    (todayRecord.passageDone ? 1 : 0) +
    (todayRecord.puzzleResult !== null ? 1 : 0) +
    (todayRecord.questionResult !== null ? 1 : 0);

  return (
    <section
      data-testid="daily-folio-card"
      className="rounded-3xl border border-amber-900/15 bg-[#fffcf5] p-6 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-900">
              <Sparkles className="h-3.5 w-3.5" />
              Today&apos;s Folio #{folio.folioNumber}
            </span>
            <span
              data-testid="folio-streak-badge"
              className="inline-flex items-center gap-1 rounded-full bg-stone-900 px-2.5 py-0.5 text-xs font-semibold text-amber-100"
            >
              <Flame className="h-3.5 w-3.5 text-amber-300" />
              {streaks.streak}-day streak
            </span>
          </div>
          <h2 className="mt-2 font-display text-xl font-bold text-stone-900">
            Daily Trio ({completedCount}/3)
          </h2>
          <p className="text-xs text-stone-600">
            Attempt all three tasks today to earn <strong className="text-amber-900">+20 Ink</strong>{' '}
            and extend your streak.
          </p>
        </div>

        <button
          type="button"
          data-testid="folio-share-btn"
          onClick={() => void handleShare()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer"
        >
          <Share2 className="h-3.5 w-3.5" />
          <span>Share</span>
        </button>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {/* 1. Passage */}
        <div className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                <BookOpen className="h-3.5 w-3.5" />
                Passage
              </span>
              {todayRecord.passageDone && (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-label="Passage done" />
              )}
            </div>
            <p className="mt-2 line-clamp-3 font-serif text-xs italic leading-relaxed text-stone-700">
              “{passageQuote?.text ?? 'Read today’s featured chapter passage.'}”
            </p>
          </div>
          <button
            type="button"
            data-testid="folio-passage-btn"
            onClick={handleOpenPassage}
            className="mt-3 w-full rounded-xl bg-stone-900 px-3 py-2 text-xs font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
          >
            {todayRecord.passageDone ? 'Revisit Chapter' : 'Read the Chapter'}
          </button>
        </div>

        {/* 2. Puzzle */}
        <div className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                <Target className="h-3.5 w-3.5" />
                Puzzle
              </span>
              {todayRecord.puzzleResult === 'solved' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-label="Puzzle solved" />
              ) : todayRecord.puzzleResult === 'failed' ? (
                <XCircle className="h-4 w-4 text-rose-700" aria-label="Puzzle missed" />
              ) : null}
            </div>
            <p className="mt-2 text-sm font-bold text-stone-900">{puzzleObj.title}</p>
            <p className="mt-0.5 text-xs text-stone-600">
              {puzzleObj.theme} • Rated {puzzleObj.rating}
            </p>
          </div>
          <button
            type="button"
            data-testid="folio-puzzle-btn"
            onClick={() => setPuzzleModalOpen(true)}
            className="mt-3 w-full rounded-xl bg-amber-800 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-900 cursor-pointer"
          >
            {todayRecord.puzzleResult ? 'Review Puzzle' : 'Solve Puzzle'}
          </button>
        </div>

        {/* 3. Question */}
        <div className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                <Brain className="h-3.5 w-3.5" />
                Question
              </span>
              {todayRecord.questionResult === 'correct' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-label="Question correct" />
              ) : todayRecord.questionResult === 'wrong' ? (
                <XCircle className="h-4 w-4 text-rose-700" aria-label="Question missed" />
              ) : null}
            </div>
            <p className="mt-2 line-clamp-2 text-xs font-medium leading-relaxed text-stone-800">
              {questionEntry.question?.prompt ?? 'Answer today’s conceptual question.'}
            </p>
          </div>
          <button
            type="button"
            data-testid="folio-question-btn"
            disabled={!questionEntry.question}
            onClick={() => setQuestionModalOpen(true)}
            className="mt-3 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-900 hover:bg-stone-100 disabled:opacity-45 cursor-pointer"
          >
            {todayRecord.questionResult ? 'Review Answer' : 'Answer Question'}
          </button>
        </div>
      </div>

      {puzzleModalOpen && puzzleObj && (
        <FolioPuzzleModal
          puzzle={puzzleObj}
          initialResult={todayRecord.puzzleResult}
          onComplete={(solved) =>
            void persistUpdate({ puzzleResult: solved ? 'solved' : 'failed' })
          }
          onClose={() => setPuzzleModalOpen(false)}
        />
      )}

      {questionModalOpen && questionEntry.question && (
        <FolioQuestionModal
          chapterTitle={questionEntry.chapterTitle}
          question={questionEntry.question}
          initialResult={todayRecord.questionResult}
          onComplete={(correct) =>
            void persistUpdate({ questionResult: correct ? 'correct' : 'wrong' })
          }
          onClose={() => setQuestionModalOpen(false)}
        />
      )}
    </section>
  );
}

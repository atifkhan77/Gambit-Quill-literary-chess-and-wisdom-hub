import { CheckCircle2, RotateCcw, Sparkles, X, XCircle } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useGame } from '../../context/useGame';
import { TACTICS_PUZZLES } from '../../data/puzzlesData';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import type { QuizQuestion, TacticsPuzzle } from '../../types/game';
import {
  evaluateFindMove,
  isConceptMatchQuestion,
  isFindMoveQuestion,
  isSequenceQuestion,
} from '../../utils/quizScoring';
import { loadPuzzlePack } from '../folio/puzzlePack';
import type { ReviewItem } from './reviewScheduler';

const PuzzleBoard = lazy(() =>
  import('../../components/PuzzleBoard').then((m) => ({ default: m.PuzzleBoard }))
);

interface ReviewSessionModalProps {
  dueItems: ReviewItem[];
  onClose: () => void;
}

export function ReviewSessionModal({ dueItems, onClose }: ReviewSessionModalProps) {
  const dialogRef = useAccessibleModal({ onClose });
  const { allBooks, activeTheme, recordReviewOutcome, claimReviewSessionReward } = useGame();

  const [sessionItems] = useState<ReviewItem[]>(() => dueItems.slice(0, 10));
  const [puzzles, setPuzzles] = useState<TacticsPuzzle[]>(TACTICS_PUZZLES);
  const [index, setIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answeredCorrect, setAnsweredCorrect] = useState<boolean | null>(null);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [rewardClaimed, setRewardClaimed] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    let active = true;
    void loadPuzzlePack().then((loaded) => {
      if (active) setPuzzles(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const currentItem = sessionItems[index];

  const resolvedQuestion = useMemo<{
    question: QuizQuestion;
    chapterTitle: string;
    bookTitle: string;
  } | null>(() => {
    if (!currentItem || currentItem.kind !== 'question') return null;
    const book = allBooks.find((b) => b.id === currentItem.bookId);
    const chapter = book?.chapters.find((c) => c.id === currentItem.chapterId);
    const question = chapter?.quiz.find((q) => q.id === currentItem.questionId);
    if (!book || !chapter || !question) return null;
    return { question, chapterTitle: chapter.title, bookTitle: book.title };
  }, [allBooks, currentItem]);

  const resolvedPuzzle = useMemo<TacticsPuzzle | null>(() => {
    if (!currentItem || currentItem.kind !== 'puzzle') return null;
    return puzzles.find((p) => p.id === currentItem.puzzleId) ?? null;
  }, [currentItem, puzzles]);

  const submitAnswer = (correct: boolean) => {
    if (!currentItem || answeredCorrect !== null) return;
    setAnsweredCorrect(correct);
    const nextReviewed = reviewedCount + 1;
    setReviewedCount(nextReviewed);
    if (correct) setCorrectCount((c) => c + 1);
    void recordReviewOutcome(currentItem.id, correct);
    if (nextReviewed >= 5 && !rewardClaimed) {
      const awarded = claimReviewSessionReward(nextReviewed);
      if (awarded) setRewardClaimed(true);
    }
  };

  const handleNext = () => {
    if (index + 1 >= sessionItems.length) {
      setFinished(true);
      return;
    }
    setIndex((i) => i + 1);
    setSelectedOption(null);
    setAnsweredCorrect(null);
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="review-session-title"
      ref={dialogRef}
    >
      <div className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl bg-[#fbf8f1] text-stone-900 shadow-2xl border border-stone-300 overflow-hidden">
        <div className="shrink-0 flex items-center justify-between border-b border-stone-200 px-6 py-4 bg-[#f5f0e6]">
          <div className="flex items-center gap-2.5">
            <RotateCcw className="h-5 w-5 text-amber-800" />
            <div>
              <h2 id="review-session-title" className="font-display text-lg font-bold text-stone-900">
                Spaced Repetition Review
              </h2>
              <p className="text-xs text-stone-600">
                {finished
                  ? `Reviewed ${reviewedCount} items`
                  : `Item ${Math.min(index + 1, sessionItems.length)} of ${sessionItems.length} • Box ${currentItem?.box ?? 1}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close review session"
            className="rounded-full p-1.5 text-stone-500 hover:bg-stone-200/70 hover:text-stone-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {sessionItems.length === 0 ? (
            <p className="text-sm text-stone-600">No review items are currently due.</p>
          ) : finished ? (
            <div className="space-y-4 text-center py-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h3 className="font-display text-2xl font-bold text-stone-900">
                Review Session Complete
              </h3>
              <p className="text-sm text-stone-600">
                You answered <strong>{correctCount}</strong> of{' '}
                <strong>{reviewedCount}</strong> items correctly.
              </p>
              {rewardClaimed && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-4 py-1.5 text-xs font-bold text-amber-900">
                  <Sparkles className="h-4 w-4 text-amber-700" />
                  +10 Ink Daily Review Bonus Credited!
                </div>
              )}
            </div>
          ) : currentItem?.kind === 'puzzle' && resolvedPuzzle ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-stone-600">
                <span className="font-semibold uppercase tracking-wider text-amber-900">
                  Tactics Review • {resolvedPuzzle.theme}
                </span>
                <span>Rating {resolvedPuzzle.rating}</span>
              </div>
              <h3 className="font-display text-lg font-bold text-stone-900">
                {resolvedPuzzle.title}
              </h3>
              <Suspense
                fallback={
                  <div className="flex h-64 items-center justify-center rounded-2xl border border-stone-200 bg-stone-50 text-xs text-stone-500">
                    Loading chess board...
                  </div>
                }
              >
                <PuzzleBoard
                  key={`${currentItem.id}-${index}`}
                  puzzle={resolvedPuzzle}
                  activeTheme={activeTheme}
                  singleAttempt
                  onAttemptComplete={(solved) => submitAnswer(solved)}
                />
              </Suspense>
            </div>
          ) : currentItem?.kind === 'question' && resolvedQuestion ? (
            <div className="space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                {resolvedQuestion.bookTitle} • {resolvedQuestion.chapterTitle}
              </div>
              <h3 className="font-display text-lg font-bold text-stone-900">
                {resolvedQuestion.question.prompt}
              </h3>

              {isFindMoveQuestion(resolvedQuestion.question) ? (
                <Suspense
                  fallback={
                    <div className="flex h-64 items-center justify-center rounded-2xl border border-stone-200 bg-stone-50 text-xs text-stone-500">
                      Loading chess board...
                    </div>
                  }
                >
                  <PuzzleBoard
                    key={`${currentItem.id}-${index}`}
                    puzzle={{
                      id: resolvedQuestion.question.id,
                      title: resolvedQuestion.chapterTitle,
                      theme: 'Find the Move',
                      rating: 1200,
                      rewardInk: 0,
                      fen: resolvedQuestion.question.fen,
                      solutionUci: [resolvedQuestion.question.acceptedUci[0] ?? 'e2e4'],
                      explanation: resolvedQuestion.question.explanation,
                    }}
                    activeTheme={activeTheme}
                    acceptedUci={resolvedQuestion.question.acceptedUci}
                    singleAttempt
                    onAttemptComplete={(_solved, playedUci) => {
                      if (!isFindMoveQuestion(resolvedQuestion.question)) return;
                      const res = evaluateFindMove(resolvedQuestion.question, playedUci ?? '');
                      submitAnswer(res.isCorrect);
                    }}
                  />
                </Suspense>
              ) : !isSequenceQuestion(resolvedQuestion.question) &&
                !isConceptMatchQuestion(resolvedQuestion.question) ? (
                <div className="space-y-2">
                  {resolvedQuestion.question.options.map((opt, idx) => {
                    const isAnswer =
                      !isSequenceQuestion(resolvedQuestion.question) &&
                      !isConceptMatchQuestion(resolvedQuestion.question) &&
                      !isFindMoveQuestion(resolvedQuestion.question) &&
                      idx === resolvedQuestion.question.correctIndex;
                    const isPicked = selectedOption === idx;
                    let cls =
                      'border-stone-200 bg-white text-stone-800 hover:border-amber-400 hover:bg-amber-50/60';
                    if (answeredCorrect !== null) {
                      if (isAnswer) cls = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-medium';
                      else if (isPicked) cls = 'border-rose-400 bg-rose-50 text-rose-950';
                      else cls = 'border-stone-200 bg-stone-50 text-stone-400';
                    }
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={answeredCorrect !== null}
                        onClick={() => {
                          setSelectedOption(idx);
                          submitAnswer(isAnswer);
                        }}
                        className={`w-full rounded-xl border px-4 py-3 text-left text-sm transition cursor-pointer ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm text-stone-700">
                  <p className="font-medium">{resolvedQuestion.question.explanation}</p>
                  {answeredCorrect === null && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => submitAnswer(true)}
                        className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        I Recalled This
                      </button>
                      <button
                        type="button"
                        onClick={() => submitAnswer(false)}
                        className="rounded-xl border border-stone-300 px-4 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        Review Again
                      </button>
                    </div>
                  )}
                </div>
              )}

              {answeredCorrect !== null && (
                <div
                  className={`rounded-2xl border p-4 text-sm ${
                    answeredCorrect
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      : 'border-rose-200 bg-rose-50 text-rose-950'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    {answeredCorrect ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span>Moved up to Box {Math.min(5, (currentItem.box ?? 1) + 1)}!</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-4 w-4 text-rose-600" />
                        <span>Reset to Box 1 for tomorrow’s review.</span>
                      </>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed opacity-90">
                    {resolvedQuestion.question.explanation}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 text-sm text-stone-600">
              <p>This review item is no longer in your active library.</p>
              <button
                type="button"
                onClick={() => submitAnswer(true)}
                className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                Retire Item
              </button>
            </div>
          )}
        </div>

        <div className="shrink-0 flex items-center justify-between border-t border-stone-200 bg-[#f5f0e6] px-6 py-3">
          <span className="text-xs text-stone-600">
            {reviewedCount < 5
              ? `Review ${5 - reviewedCount} more for +10 Ink`
              : rewardClaimed
                ? '+10 Ink daily bonus claimed'
                : 'Daily review goal reached'}
          </span>
          {finished ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-stone-900 px-5 py-2 text-xs font-bold text-amber-50 hover:bg-stone-800 cursor-pointer"
            >
              Done
            </button>
          ) : (
            <button
              type="button"
              disabled={answeredCorrect === null}
              onClick={handleNext}
              className="rounded-xl bg-stone-900 px-5 py-2 text-xs font-bold text-amber-50 hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
            >
              {index + 1 < sessionItems.length ? 'Next Item' : 'Finish Session'}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}

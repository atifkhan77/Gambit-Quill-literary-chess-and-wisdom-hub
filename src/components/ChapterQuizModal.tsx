import { Award, CheckCircle2, RotateCcw, Sparkles, X, XCircle } from 'lucide-react';
import { useState } from 'react';
import { useGame } from '../context/useGame';
import type { Book, Chapter } from '../types/game';

interface ChapterQuizModalProps {
  book: Book;
  chapter: Chapter;
  onClose: () => void;
}

export function ChapterQuizModal({ book, chapter, onClose }: ChapterQuizModalProps) {
  const { allQuotes, completeChapterQuiz } = useGame();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [finishedResult, setFinishedResult] = useState<{
    scorePercent: number;
    passed: boolean;
    newlyMastered: boolean;
    inkEarned: number;
    unlockedQuoteId?: string;
    isShortExcerpt?: boolean;
  } | null>(null);

  const questions = chapter.quiz;
  const activeQuestion = questions[currentIndex];
  const hasAnswered = selectedOption !== null;
  const isCorrect = selectedOption === activeQuestion.correctIndex;

  const handleSelectOption = (idx: number) => {
    if (hasAnswered) return;
    setSelectedOption(idx);
    if (idx === activeQuestion.correctIndex) {
      setCorrectCount((c) => c + 1);
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
      return;
    }

    const finalCorrect = correctCount;
    const scorePercent = Math.round((finalCorrect / questions.length) * 100);
    const result = completeChapterQuiz(chapter.id, book.id, scorePercent);

    setFinishedResult({
      scorePercent,
      ...result,
    });
  };

  const handleRetry = () => {
    setCurrentIndex(0);
    setSelectedOption(null);
    setCorrectCount(0);
    setFinishedResult(null);
  };

  const unlockedQuote = finishedResult?.unlockedQuoteId
    ? allQuotes.find((q) => q.id === finishedResult.unlockedQuoteId)
    : undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/65 p-4 backdrop-blur-xs">
      <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-amber-900/20 bg-[#fffcf5] p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
          aria-label="Close quiz"
        >
          <X className="h-5 w-5" />
        </button>

        {!finishedResult ? (
          <div>
            {/* Quiz Header */}
            <div className="pr-8">
              <span className="text-xs font-semibold uppercase tracking-widest text-amber-800">
                {book.title} • Chapter {chapter.chapterNumber}
              </span>
              <h2 className="mt-1 font-display text-2xl font-bold text-stone-900">
                Chapter Mastery Quiz
              </h2>
            </div>

            {/* Progress Bar */}
            <div className="mt-4">
              <div className="flex items-center justify-between text-xs font-semibold text-stone-600 mb-1.5">
                <span>
                  Question {currentIndex + 1} of {questions.length}
                </span>
                <span>Pass threshold: 70%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-stone-200">
                <div
                  className="h-full rounded-full bg-amber-700 transition-all duration-300"
                  style={{
                    width: `${((currentIndex + (hasAnswered ? 1 : 0)) / questions.length) * 100}%`,
                  }}
                />
              </div>
            </div>

            {/* Question */}
            <div className="mt-6">
              <h3 className="font-serif text-lg font-semibold leading-snug text-stone-900">
                {activeQuestion.question}
              </h3>

              <div className="mt-4 space-y-2.5">
                {activeQuestion.options.map((opt, idx) => {
                  const isThisSelected = selectedOption === idx;
                  const isThisCorrect = idx === activeQuestion.correctIndex;

                  let style =
                    'border-stone-200 bg-white text-stone-800 hover:border-amber-600 hover:bg-amber-50/60';
                  if (hasAnswered) {
                    if (isThisCorrect) {
                      style = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                    } else if (isThisSelected && !isThisCorrect) {
                      style = 'border-rose-500 bg-rose-50 text-rose-950';
                    } else {
                      style = 'border-stone-200 bg-stone-50/70 text-stone-400';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      data-testid={`quiz-option-${idx}`}
                      disabled={hasAnswered}
                      onClick={() => handleSelectOption(idx)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition cursor-pointer disabled:cursor-default ${style}`}
                    >
                      <span>{opt}</span>
                      {hasAnswered && isThisCorrect && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      )}
                      {hasAnswered && isThisSelected && !isThisCorrect && (
                        <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Immediate Explanation Feedback */}
            {hasAnswered && (
              <div
                className={`mt-5 rounded-2xl border p-4 text-sm ${
                  isCorrect
                    ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
                    : 'border-rose-200 bg-rose-50/80 text-rose-950'
                }`}
              >
                <p className="font-bold">
                  {isCorrect ? 'Correct!' : 'Not quite right.'}
                </p>
                <p className="mt-1 leading-relaxed opacity-90">{activeQuestion.explanation}</p>
              </div>
            )}

            {/* Next Button */}
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                disabled={!hasAnswered}
                onClick={handleNext}
                className="rounded-xl bg-stone-900 px-6 py-2.5 text-sm font-semibold text-amber-50 transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                {currentIndex + 1 < questions.length ? 'Next Question' : 'View Results'}
              </button>
            </div>
          </div>
        ) : (
          /* Summary Screen */
          <div className="text-center">
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
                finishedResult.passed
                  ? 'bg-emerald-900 text-amber-200'
                  : 'bg-rose-900 text-rose-100'
              }`}
            >
              {finishedResult.passed ? (
                <Award className="h-8 w-8" />
              ) : (
                <RotateCcw className="h-8 w-8" />
              )}
            </div>

            <h2 className="mt-4 font-display text-2xl font-bold text-stone-900">
              {finishedResult.passed ? 'Chapter Mastered!' : 'Almost There'}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              You scored{' '}
              <strong className="text-stone-900">
                {correctCount}/{questions.length} ({finishedResult.scorePercent}%)
              </strong>
            </p>

            {finishedResult.passed ? (
              <div className="mt-5 space-y-3 text-left">
                {finishedResult.inkEarned > 0 ? (
                  <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <span className="text-sm font-semibold text-emerald-950">
                      Mastery Reward
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-xs font-bold text-white">
                      <Sparkles className="h-3.5 w-3.5" />+{finishedResult.inkEarned} Ink
                    </span>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-center text-xs text-stone-600">
                    {finishedResult.isShortExcerpt
                      ? 'Short Excerpt (<150 words) — Practice Mode awards 0 Ink.'
                      : 'You have already claimed the Mastery Ink for this chapter.'}
                  </div>
                )}

                {unlockedQuote && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                      Bonus Quote Unlocked in Vault
                    </span>
                    <p className="mt-1.5 font-serif text-sm italic text-stone-800">
                      “{unlockedQuote.text}”
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
                Score at least <strong>70%</strong> to master this chapter and earn +25 Ink. Review
                the chapter notes and try again!
              </p>
            )}

            <div className="mt-6 flex gap-3">
              {!finishedResult.passed && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="flex-1 rounded-xl bg-amber-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-900 cursor-pointer"
                >
                  Retry Quiz
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
              >
                Return to Reader
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

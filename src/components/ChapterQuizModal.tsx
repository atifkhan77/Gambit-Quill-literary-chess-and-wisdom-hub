import {
  ArrowDown,
  ArrowUp,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Loader2,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { createPortal } from 'react-dom';
import { askAiTutorFollowUp } from '../ai/aiEngine';
import { useAuth } from '../context/useAuth';
import { useGame } from '../context/useGame';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import type { Book, Chapter, QuizQuestion } from '../types/game';
import { isChapterEligibleForInk } from '../utils/bookParser';
import {
  evaluateConceptMatch,
  evaluateFindMove,
  evaluateSequenceOrder,
  getQuestionFormatLabel,
  getShuffledOrder,
  isConceptMatchQuestion,
  isFindMoveQuestion,
  isSequenceQuestion,
  type ConceptMatchEvalResult,
  type FindMoveEvalResult,
  type SequenceEvalResult,
} from '../utils/quizScoring';

const PuzzleBoard = lazy(() =>
  import('./PuzzleBoard').then((m) => ({ default: m.PuzzleBoard }))
);

interface ChapterQuizModalProps {
  book: Book;
  chapter: Chapter;
  onClose: () => void;
}

interface QuestionInteractiveState {
  sequenceItems: string[];
  shuffledRightIndices: number[];
}

function initQuestionState(q: QuizQuestion | undefined): QuestionInteractiveState {
  if (!q) {
    return { sequenceItems: [], shuffledRightIndices: [] };
  }
  if (isFindMoveQuestion(q)) {
    return { sequenceItems: [], shuffledRightIndices: [] };
  }
  if (isSequenceQuestion(q)) {
    return {
      sequenceItems: getShuffledOrder(q.items, true),
      shuffledRightIndices: [],
    };
  }
  if (isConceptMatchQuestion(q)) {
    return {
      sequenceItems: [],
      shuffledRightIndices: getShuffledOrder(
        q.pairs.map((_, idx) => idx),
        true
      ),
    };
  }
  return { sequenceItems: [], shuffledRightIndices: [] };
}

export function ChapterQuizModal({ book, chapter, onClose }: ChapterQuizModalProps) {
  const dialogRef = useAccessibleModal({ onClose });
  const { user } = useAuth();
  const {
    allQuotes,
    player,
    activePersona,
    activeTheme,
    completeChapterQuiz,
    regenerateChapterQuiz,
    enqueueReviewItem,
  } = useGame();
  const questions = chapter.quiz;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [regenerating, setRegenerating] = useState(false);
  const [interactive, setInteractive] = useState<QuestionInteractiveState>(() =>
    initQuestionState(questions[0])
  );

  // Answer states
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [sequenceEval, setSequenceEval] = useState<SequenceEvalResult | null>(null);
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);

  const [selectedLeft, setSelectedLeft] = useState<number | null>(0);
  const [matchAssignments, setMatchAssignments] = useState<Record<number, number | undefined>>({});
  const [matchEval, setMatchEval] = useState<ConceptMatchEvalResult | null>(null);
  const [findMoveEval, setFindMoveEval] = useState<FindMoveEvalResult | null>(null);

  // Proof & progression
  const [showProof, setShowProof] = useState(false);
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorReply, setTutorReply] = useState<{ explanation: string; tier: string } | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [currentStreak, setCurrentStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [findMoveCorrectCount, setFindMoveCorrectCount] = useState(0);
  const [wagerActive, setWagerActive] = useState(false);
  const [wagerWon, setWagerWon] = useState<boolean | null>(null);

  const [finishedResult, setFinishedResult] = useState<{
    scorePercent: number;
    passed: boolean;
    newlyMastered: boolean;
    inkEarned: number;
    unlockedQuoteId?: string;
    isShortExcerpt?: boolean;
    streakBonusApplied: boolean;
    wagerDelta: number;
  } | null>(null);

  const activeQuestion = questions[currentIndex];
  const isSeq = activeQuestion ? isSequenceQuestion(activeQuestion) : false;
  const isMatch = activeQuestion ? isConceptMatchQuestion(activeQuestion) : false;
  const isFindMove = activeQuestion ? isFindMoveQuestion(activeQuestion) : false;

  const hasAnswered = isSeq
    ? sequenceEval !== null
    : isMatch
      ? matchEval !== null
      : isFindMove
        ? findMoveEval !== null
        : selectedOption !== null;

  const isCorrect = activeQuestion
    ? isSeq
      ? Boolean(sequenceEval?.isCorrect)
      : isMatch
        ? Boolean(matchEval?.isCorrect)
        : isFindMove
          ? Boolean(findMoveEval?.isCorrect)
          : !isSequenceQuestion(activeQuestion) &&
            !isConceptMatchQuestion(activeQuestion) &&
            !isFindMoveQuestion(activeQuestion) &&
            selectedOption === activeQuestion.correctIndex
    : false;

  const isFinalQuestion = currentIndex === questions.length - 1;
  const chapterEligibleForInk = isChapterEligibleForInk(chapter);
  const canOfferWager =
    isFinalQuestion &&
    !hasAnswered &&
    chapterEligibleForInk &&
    player.ink >= 10 &&
    correctCount >= 2;

  const recordOutcome = (answeredCorrectly: boolean) => {
    if (answeredCorrectly) {
      setCorrectCount((c) => c + 1);
      if (activeQuestion && isFindMoveQuestion(activeQuestion)) {
        setFindMoveCorrectCount((c) => c + 1);
      }
      setCurrentStreak((prev) => {
        const next = prev + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setCurrentStreak(0);
      if (activeQuestion) {
        void enqueueReviewItem({
          kind: 'question',
          bookId: book.id,
          chapterId: chapter.id,
          questionId: activeQuestion.id,
        });
      }
    }
    if (isFinalQuestion && wagerActive) {
      setWagerWon(answeredCorrectly);
    }
  };

  const handleSelectOption = (idx: number) => {
    if (
      hasAnswered ||
      !activeQuestion ||
      isSequenceQuestion(activeQuestion) ||
      isConceptMatchQuestion(activeQuestion) ||
      isFindMoveQuestion(activeQuestion)
    ) {
      return;
    }
    setSelectedOption(idx);
    recordOutcome(idx === activeQuestion.correctIndex);
  };

  const moveSequenceItem = (index: number, delta: -1 | 1) => {
    if (hasAnswered) return;
    const target = index + delta;
    if (target < 0 || target >= interactive.sequenceItems.length) return;
    setInteractive((prev) => {
      const next = [...prev.sequenceItems];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, sequenceItems: next };
    });
  };

  const reorderSequenceDrag = (fromIdx: number, toIdx: number) => {
    if (hasAnswered || fromIdx === toIdx) return;
    setInteractive((prev) => {
      const next = [...prev.sequenceItems];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, sequenceItems: next };
    });
  };

  const handleLockOrder = () => {
    if (hasAnswered || !activeQuestion || !isSequenceQuestion(activeQuestion)) return;
    const result = evaluateSequenceOrder(interactive.sequenceItems, activeQuestion.items);
    setSequenceEval(result);
    recordOutcome(result.isCorrect);
  };

  const handleSelectLeftMatch = (leftIdx: number) => {
    if (hasAnswered) return;
    setSelectedLeft(leftIdx);
  };

  const handleSelectRightMatch = (origRightIdx: number) => {
    if (hasAnswered || !activeQuestion || !isConceptMatchQuestion(activeQuestion)) return;
    const targetLeft =
      selectedLeft !== null
        ? selectedLeft
        : activeQuestion.pairs.findIndex((_, idx) => matchAssignments[idx] === undefined);

    if (targetLeft < 0) return;

    setMatchAssignments((prev) => {
      const updated: Record<number, number | undefined> = { ...prev };
      // Keep 1-to-1 pairing by clearing any other left slot using this right item
      for (const key of Object.keys(updated)) {
        const numKey = Number(key);
        if (updated[numKey] === origRightIdx) {
          updated[numKey] = undefined;
        }
      }
      updated[targetLeft] = origRightIdx;

      // Auto-advance cursor to next unmatched left item for smooth clicking
      const nextUnmatched = activeQuestion.pairs.findIndex(
        (_, idx) => idx !== targetLeft && updated[idx] === undefined
      );
      setSelectedLeft(nextUnmatched >= 0 ? nextUnmatched : null);
      return updated;
    });
  };

  const allPairsLinked =
    activeQuestion && isConceptMatchQuestion(activeQuestion)
      ? activeQuestion.pairs.every((_, idx) => matchAssignments[idx] !== undefined)
      : false;

  const handleCheckMatches = () => {
    if (hasAnswered || !activeQuestion || !isConceptMatchQuestion(activeQuestion) || !allPairsLinked) {
      return;
    }
    const result = evaluateConceptMatch(matchAssignments, activeQuestion.pairs);
    setMatchEval(result);
    recordOutcome(result.isCorrect);
  };

  const resetPerQuestionUi = (nextQuestion: QuizQuestion | undefined) => {
    setInteractive(initQuestionState(nextQuestion));
    setSelectedOption(null);
    setSequenceEval(null);
    setDraggedIdx(null);
    setSelectedLeft(0);
    setMatchAssignments({});
    setMatchEval(null);
    setFindMoveEval(null);
    setShowProof(false);
    setTutorLoading(false);
    setTutorReply(null);
  };

  const handleAskTutor = async () => {
    if (!activeQuestion || tutorLoading) return;
    setTutorLoading(true);
    try {
      let attemptSummary = 'Completed question';
      if (isSequenceQuestion(activeQuestion)) {
        attemptSummary = `Ordered: ${interactive.sequenceItems.join(' -> ')}`;
      } else if (isConceptMatchQuestion(activeQuestion)) {
        attemptSummary = activeQuestion.pairs
          .map((p, idx) => `${p.left} => ${activeQuestion.pairs[matchAssignments[idx] ?? 0]?.right ?? '?'}`)
          .join('; ');
      } else if (isFindMoveQuestion(activeQuestion)) {
        attemptSummary = findMoveEval?.playedUci
          ? `Played move ${findMoveEval.playedUci} (${findMoveEval.isCorrect ? 'Correct' : 'Incorrect'})`
          : 'Attempted chess move';
      } else if (selectedOption !== null) {
        attemptSummary = `Picked option "${activeQuestion.options[selectedOption] ?? ''}" (${
          isCorrect ? 'Correct' : 'Incorrect'
        })`;
      }

      const res = await askAiTutorFollowUp({
        chapterTitle: chapter.title,
        question: activeQuestion,
        userAnswerSummary: attemptSummary,
        config: player.generatorConfig,
        userId: user?.id,
      });
      setTutorReply({
        explanation: res.explanation,
        tier: res.engineUsed,
      });
    } finally {
      setTutorLoading(false);
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 < questions.length) {
      const nextIdx = currentIndex + 1;
      setCurrentIndex(nextIdx);
      resetPerQuestionUi(questions[nextIdx]);
      return;
    }

    const scorePercent = Math.round((correctCount / questions.length) * 100);
    const streakBonusInk = scorePercent >= 70 && bestStreak >= 2 ? 10 : 0;
    const wagerDeltaInk = wagerActive ? (wagerWon ? 10 : -5) : 0;

    const result = completeChapterQuiz(chapter.id, book.id, scorePercent, {
      streakBonusInk,
      wagerDeltaInk,
      findMoveCorrectDelta: findMoveCorrectCount,
    });

    setFinishedResult({
      scorePercent,
      ...result,
      streakBonusApplied: streakBonusInk > 0 && result.newlyMastered && !result.isShortExcerpt,
      wagerDelta: result.isShortExcerpt ? 0 : wagerDeltaInk,
    });
  };

  const handleRetry = (overrideFirstQuestion?: QuizQuestion) => {
    setCurrentIndex(0);
    resetPerQuestionUi(overrideFirstQuestion ?? questions[0]);
    setCorrectCount(0);
    setCurrentStreak(0);
    setBestStreak(0);
    setFindMoveCorrectCount(0);
    setWagerActive(false);
    setWagerWon(null);
    setFinishedResult(null);
  };

  const handleRegenerateQuiz = async () => {
    if (book.source !== 'custom' || regenerating) return;
    setRegenerating(true);
    try {
      const fresh = await regenerateChapterQuiz(book.id, chapter.id);
      if (fresh && fresh.length > 0) {
        handleRetry(fresh[0]);
      }
    } finally {
      setRegenerating(false);
    }
  };

  const unlockedQuote = finishedResult?.unlockedQuoteId
    ? allQuotes.find((q) => q.id === finishedResult.unlockedQuoteId)
    : undefined;

  const coachReaction = isCorrect
    ? `${activePersona.name}: "Sharp synthesis—you saw beneath the surface move to the principle guiding it."`
    : `${activePersona.name}: "Inspect the supporting passage carefully; the chapter's logic gives the exact counter-idea."`;

  const modalBody = (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Chapter quiz for ${chapter.title}`}
    >
      <div className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#fbf8f1] text-stone-900 shadow-2xl border border-stone-300 overflow-hidden">
        {/* Sticky Header */}
        <div className="shrink-0 border-b border-stone-200 px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
                Chapter {chapter.chapterNumber} • {chapter.title}
              </span>
              {!finishedResult && (currentStreak >= 2 || bestStreak >= 2) && (
                <span
                  data-testid="streak-badge"
                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 border border-amber-300"
                >
                  <Flame className="h-3.5 w-3.5 text-orange-600" />
                  1.5x Ink Streak
                </span>
              )}
            </div>
            {!finishedResult && (
              <p className="mt-0.5 text-xs font-semibold text-stone-500">
                Question {currentIndex + 1} of {questions.length} • {correctCount} correct
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quiz"
            className="shrink-0 rounded-full p-2 text-stone-400 transition hover:bg-stone-200/70 hover:text-stone-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Independently Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {!finishedResult ? (
            <div>
              {/* Progress & Format Badge */}
              <div className="mb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {activeQuestion && (
                    <span
                      data-testid="question-format-badge"
                      className="rounded-full border border-stone-200 bg-stone-100 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700"
                    >
                      {getQuestionFormatLabel(activeQuestion)}
                    </span>
                  )}
                </div>

                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-stone-200">
                  <div
                    className="h-full rounded-full bg-amber-700 transition-all duration-300"
                    style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
                  />
                </div>
              </div>

            {/* Optional Confident Wager before Final Question */}
            {canOfferWager && (
              <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-2.5">
                <div>
                  <p className="text-xs font-bold text-amber-950">
                    Final Synthesis Wager
                  </p>
                  <p className="text-[11px] text-amber-800">
                    Risk 5 Ink for a +10 Ink bonus if you answer this final challenge correctly.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="wager-toggle"
                  onClick={() => setWagerActive((v) => !v)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    wagerActive
                      ? 'bg-amber-800 text-amber-50 shadow-sm'
                      : 'border border-amber-400 bg-white text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  {wagerActive ? 'Wager Active (+10 / -5 Ink)' : 'Wager +10 Ink'}
                </button>
              </div>
            )}

            {/* Question Body */}
            {activeQuestion && (
              <div>
                {!isSequenceQuestion(activeQuestion) &&
                  !isConceptMatchQuestion(activeQuestion) &&
                  !isFindMoveQuestion(activeQuestion) &&
                  activeQuestion.type === 'scenario' &&
                  activeQuestion.scenarioContext && (
                    <div
                      data-testid="scenario-context-card"
                      className="mb-4 rounded-2xl border border-amber-300/80 bg-amber-50/70 p-4 text-sm text-stone-800"
                    >
                      <span className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                        Scenario Dossier
                      </span>
                      <p className="mt-1 leading-relaxed">{activeQuestion.scenarioContext}</p>
                    </div>
                  )}

                <h3 className="font-display text-lg sm:text-xl font-bold leading-snug text-stone-900">
                  {activeQuestion.prompt || activeQuestion.question}
                </h3>

                {/* Format 1 & 2: Conceptual MCQ / Scenario */}
                {!isSequenceQuestion(activeQuestion) &&
                  !isConceptMatchQuestion(activeQuestion) &&
                  !isFindMoveQuestion(activeQuestion) && (
                  <div className="mt-4 space-y-2.5">
                    {activeQuestion.options.map((option, idx) => {
                      const isPicked = selectedOption === idx;
                      const isAnswer = idx === activeQuestion.correctIndex;

                      let btnStyle =
                        'border-stone-200 bg-white text-stone-800 hover:border-amber-400 hover:bg-amber-50/50';
                      if (hasAnswered) {
                        if (isAnswer) {
                          btnStyle = 'border-emerald-500 bg-emerald-50 text-emerald-950 font-medium';
                        } else if (isPicked) {
                          btnStyle = 'border-rose-400 bg-rose-50 text-rose-950';
                        } else {
                          btnStyle = 'border-stone-200 bg-stone-50 text-stone-400 opacity-75';
                        }
                      }

                      return (
                        <button
                          key={`${activeQuestion.id}-opt-${idx}`}
                          type="button"
                          disabled={hasAnswered}
                          onClick={() => handleSelectOption(idx)}
                          data-testid={`quiz-option-${idx}`}
                          className={`flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-left text-sm transition cursor-pointer disabled:cursor-default ${btnStyle}`}
                        >
                          <span className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current/25 text-xs font-bold">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            <span className="leading-relaxed">{option}</span>
                          </span>
                          {hasAnswered && isAnswer && (
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                          )}
                          {hasAnswered && isPicked && !isAnswer && (
                            <XCircle className="h-5 w-5 shrink-0 text-rose-600" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Format 3: Sequence Order */}
                {isSequenceQuestion(activeQuestion) && (
                  <div className="mt-4 space-y-2.5" data-testid="sequence-order-container">
                    <p className="text-xs text-stone-500">
                      Use arrows or drag cards into causal order (1st to last), then lock your sequence.
                    </p>
                    {interactive.sequenceItems.map((itemText, idx) => {
                      const slotCorrect = sequenceEval?.slotResults[idx];
                      const expectedPosition = activeQuestion.items.indexOf(itemText) + 1;

                      let rowStyle = 'border-stone-200 bg-white text-stone-800';
                      if (sequenceEval) {
                        rowStyle = slotCorrect
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                          : 'border-rose-400 bg-rose-50 text-rose-950';
                      }

                      return (
                        <div
                          key={`${activeQuestion.id}-seq-${itemText}`}
                          data-testid={`sequence-item-${idx}`}
                          draggable={!hasAnswered}
                          onDragStart={() => setDraggedIdx(idx)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (draggedIdx !== null) {
                              reorderSequenceDrag(draggedIdx, idx);
                              setDraggedIdx(null);
                            }
                          }}
                          className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-sm transition ${rowStyle}`}
                        >
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-stone-900 text-xs font-bold text-amber-100">
                              {idx + 1}
                            </span>
                            <div>
                              <p className="leading-relaxed">{itemText}</p>
                              {sequenceEval && (
                                <p className="mt-1 text-xs font-semibold">
                                  {slotCorrect
                                    ? `✓ Position ${idx + 1}`
                                    : `✗ Expected Position ${expectedPosition}`}
                                </p>
                              )}
                            </div>
                          </div>

                          {!hasAnswered && (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                data-testid={`sequence-up-${idx}`}
                                aria-label={`Move item ${idx + 1} up`}
                                disabled={idx === 0}
                                onClick={() => moveSequenceItem(idx, -1)}
                                className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                data-testid={`sequence-down-${idx}`}
                                aria-label={`Move item ${idx + 1} down`}
                                disabled={idx === interactive.sequenceItems.length - 1}
                                onClick={() => moveSequenceItem(idx, 1)}
                                className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {!hasAnswered && (
                      <div className="pt-2">
                        <button
                          type="button"
                          data-testid="lock-order-btn"
                          onClick={handleLockOrder}
                          className="rounded-xl bg-amber-800 px-5 py-2 text-xs font-bold text-white transition hover:bg-amber-900 cursor-pointer"
                        >
                          Lock Order
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Format 4: Concept Match */}
                {isConceptMatchQuestion(activeQuestion) && (
                  <div className="mt-4" data-testid="concept-match-container">
                    <p className="mb-3 text-xs text-stone-500">
                      Click a passage on the left, then click its matching principle on the right to link pairs (1–{activeQuestion.pairs.length}).
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {/* Left Column */}
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Passage / Event
                        </span>
                        {activeQuestion.pairs.map((pair, leftIdx) => {
                          const assignedOrigRight = matchAssignments[leftIdx];
                          const isSelected = selectedLeft === leftIdx && !hasAnswered;
                          const rowOk = matchEval?.pairResults[leftIdx];

                          let style =
                            'border-stone-200 bg-white text-stone-800 hover:border-amber-400';
                          if (matchEval) {
                            style = rowOk
                              ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                              : 'border-rose-400 bg-rose-50 text-rose-950';
                          } else if (isSelected) {
                            style = 'border-amber-700 bg-amber-50 text-amber-950 ring-2 ring-amber-300';
                          } else if (assignedOrigRight !== undefined) {
                            style = 'border-sky-300 bg-sky-50/70 text-sky-950';
                          }

                          return (
                            <button
                              key={`${activeQuestion.id}-left-${leftIdx}`}
                              type="button"
                              disabled={hasAnswered}
                              data-testid={`match-left-${leftIdx}`}
                              onClick={() => handleSelectLeftMatch(leftIdx)}
                              className={`flex w-full items-start gap-2.5 rounded-2xl border p-3 text-left text-xs sm:text-sm transition cursor-pointer disabled:cursor-default ${style}`}
                            >
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-stone-900 text-[11px] font-bold text-amber-100">
                                {leftIdx + 1}
                              </span>
                              <span className="leading-snug">{pair.left}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Right Column (Shuffled) */}
                      <div className="space-y-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Underlying Principle
                        </span>
                        {interactive.shuffledRightIndices.map((origRightIdx, slotIdx) => {
                          const rightText = activeQuestion.pairs[origRightIdx]?.right ?? '';
                          const linkedLeftIdx = activeQuestion.pairs.findIndex(
                            (_, lIdx) => matchAssignments[lIdx] === origRightIdx
                          );

                          let style =
                            'border-stone-200 bg-white text-stone-800 hover:border-amber-400';
                          if (matchEval && linkedLeftIdx >= 0) {
                            style =
                              linkedLeftIdx === origRightIdx
                                ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                                : 'border-rose-400 bg-rose-50 text-rose-950';
                          } else if (linkedLeftIdx >= 0) {
                            style = 'border-sky-400 bg-sky-50 text-sky-950';
                          }

                          return (
                            <button
                              key={`${activeQuestion.id}-right-${origRightIdx}`}
                              type="button"
                              disabled={hasAnswered}
                              data-testid={`match-right-${slotIdx}`}
                              data-orig-right={origRightIdx}
                              onClick={() => handleSelectRightMatch(origRightIdx)}
                              className={`flex w-full items-start justify-between gap-2 rounded-2xl border p-3 text-left text-xs sm:text-sm transition cursor-pointer disabled:cursor-default ${style}`}
                            >
                              <span className="leading-snug">{rightText}</span>
                              {linkedLeftIdx >= 0 && (
                                <span className="shrink-0 rounded-full bg-sky-700 px-2 py-0.5 text-[11px] font-bold text-white">
                                  #{linkedLeftIdx + 1}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {!hasAnswered && (
                      <div className="mt-3">
                        <button
                          type="button"
                          data-testid="check-matches-btn"
                          disabled={!allPairsLinked}
                          onClick={handleCheckMatches}
                          className="rounded-xl bg-amber-800 px-5 py-2 text-xs font-bold text-white transition hover:bg-amber-900 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                        >
                          Check Matches
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Format 5: Find the Move (Interactive Chess Position) */}
                {isFindMoveQuestion(activeQuestion) && (
                  <div className="mt-4" data-testid="find-move-question">
                    <Suspense
                      fallback={
                        <div className="flex h-72 items-center justify-center rounded-2xl border border-stone-200 bg-stone-50 text-xs text-stone-500">
                          Loading interactive chess board...
                        </div>
                      }
                    >
                      <PuzzleBoard
                        key={activeQuestion.id}
                        puzzle={{
                          id: activeQuestion.id,
                          title: chapter.title,
                          theme: 'Find the Move',
                          rating: 1200,
                          rewardInk: 0,
                          fen: activeQuestion.fen,
                          solutionUci: [activeQuestion.acceptedUci[0] ?? 'e2e4'],
                          explanation: activeQuestion.explanation,
                        }}
                        activeTheme={activeTheme}
                        acceptedUci={activeQuestion.acceptedUci}
                        singleAttempt
                        onAttemptComplete={(_solved, playedUci) => {
                          if (hasAnswered) return;
                          const result = evaluateFindMove(activeQuestion, playedUci ?? '');
                          setFindMoveEval(result);
                          recordOutcome(result.isCorrect);
                        }}
                      />
                    </Suspense>
                  </div>
                )}
              </div>
            )}

            {/* Immediate Explanation, Coach Reaction & Supporting Passage Proof */}
            {hasAnswered && activeQuestion && (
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
                <p className="mt-1 leading-relaxed opacity-95">{activeQuestion.explanation}</p>
                <p className="mt-2 border-t border-current/10 pt-2 text-xs italic opacity-85">
                  {coachReaction}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {activeQuestion.sourceExcerpt && (
                    <button
                      type="button"
                      data-testid="toggle-passage-proof"
                      onClick={() => setShowProof((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-current/20 bg-white/70 px-3 py-1 text-xs font-semibold transition hover:bg-white cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      {showProof ? 'Hide Passage Proof' : 'View Passage Proof'}
                      {showProof ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="ask-ai-tutor-btn"
                    disabled={tutorLoading}
                    onClick={() => void handleAskTutor()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/30 bg-amber-100/80 px-3 py-1 text-xs font-semibold text-amber-950 transition hover:bg-amber-200/80 disabled:opacity-50 cursor-pointer"
                  >
                    {tutorLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <MessageCircle className="h-3.5 w-3.5" />
                    )}
                    {tutorLoading ? 'Asking Tutor...' : 'Ask AI Tutor: Why is this right?'}
                  </button>
                </div>

                {showProof && activeQuestion.sourceExcerpt && (
                  <blockquote
                    data-testid="passage-proof-content"
                    className="mt-2 rounded-xl border border-amber-300/70 bg-amber-50/80 p-3 font-serif text-xs sm:text-sm italic text-stone-800"
                  >
                    “{activeQuestion.sourceExcerpt}”
                  </blockquote>
                )}

                {tutorReply && (
                  <div
                    data-testid="ai-tutor-response"
                    className="mt-2 rounded-xl border border-stone-300/80 bg-white/90 p-3 text-xs leading-relaxed text-stone-800"
                  >
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-800">
                      AI Tutor Breakdown ({tutorReply.tier})
                    </span>
                    <p className="mt-1">{tutorReply.explanation}</p>
                  </div>
                )}
              </div>
            )}

            </div>
          ) : (
            /* Summary Screen */
            <div className="text-center py-2">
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
                      <div>
                        <span className="text-sm font-semibold text-emerald-950">
                          Mastery Reward
                        </span>
                        {(finishedResult.streakBonusApplied || finishedResult.wagerDelta !== 0) && (
                          <p className="text-[11px] text-emerald-800">
                            {finishedResult.streakBonusApplied ? 'Includes 1.5x Streak (+10 Ink) ' : ''}
                            {finishedResult.wagerDelta > 0
                              ? `• Wager Won (+${finishedResult.wagerDelta} Ink)`
                              : finishedResult.wagerDelta < 0
                                ? `• Wager Lost (${finishedResult.wagerDelta} Ink)`
                                : ''}
                          </p>
                        )}
                      </div>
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
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-stone-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 bg-[#f5f0e6]">
          {!finishedResult ? (
            <>
              {book.source === 'custom' ? (
                <button
                  type="button"
                  data-testid="modal-regenerate-quiz-btn"
                  disabled={regenerating}
                  onClick={handleRegenerateQuiz}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-700/35 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-950 transition hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                  {regenerating ? 'Regenerating...' : '↻ Regenerate Conceptual Quiz'}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                disabled={!hasAnswered}
                onClick={handleNext}
                className="rounded-xl bg-stone-900 px-6 py-2 text-sm font-semibold text-amber-50 transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                {currentIndex + 1 < questions.length ? 'Next Question' : 'View Results'}
              </button>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-end gap-3">
              {book.source === 'custom' && (
                <button
                  type="button"
                  disabled={regenerating}
                  onClick={handleRegenerateQuiz}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-700/35 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                  {regenerating ? 'Regenerating...' : '↻ Regenerate Conceptual Quiz'}
                </button>
              )}
              {!finishedResult.passed && (
                <button
                  type="button"
                  onClick={() => handleRetry()}
                  className="rounded-xl bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900 cursor-pointer"
                >
                  Retry Quiz
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-stone-900 px-5 py-2 text-sm font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
              >
                Return to Reader
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalBody;
  return createPortal(modalBody, document.body);
}

import type {
  ConceptMatchQuestion,
  FindMoveQuestion,
  QuizQuestion,
  SequenceOrderQuestion,
} from '../types/game';

export interface SequenceEvalResult {
  isCorrect: boolean;
  exactMatches: number;
  total: number;
  slotResults: boolean[];
}

export interface ConceptMatchEvalResult {
  isCorrect: boolean;
  matchedCount: number;
  total: number;
  pairResults: boolean[];
}

export function evaluateSequenceOrder(
  submittedItems: string[],
  expectedItems: string[]
): SequenceEvalResult {
  const total = expectedItems.length;
  const slotResults = expectedItems.map((expected, idx) => submittedItems[idx] === expected);
  const exactMatches = slotResults.filter(Boolean).length;
  return {
    isCorrect: total > 0 && exactMatches === total,
    exactMatches,
    total,
    slotResults,
  };
}

/**
 * Evaluates user matches where `assignments[leftIndex] = chosenOriginalRightIndex`.
 * Because `pairs[i].left` corresponds to `pairs[i].right`, a pair is correct when `assignments[i] === i`.
 */
export function evaluateConceptMatch(
  assignments: Record<number, number | undefined>,
  pairs: ConceptMatchQuestion['pairs']
): ConceptMatchEvalResult {
  const total = pairs.length;
  const pairResults = pairs.map((_, leftIdx) => assignments[leftIdx] === leftIdx);
  const matchedCount = pairResults.filter(Boolean).length;
  return {
    isCorrect: total > 0 && matchedCount === total,
    matchedCount,
    total,
    pairResults,
  };
}

export interface FindMoveEvalResult {
  isCorrect: boolean;
  playedUci: string;
}

export function evaluateFindMove(
  question: FindMoveQuestion,
  playedUci: string
): FindMoveEvalResult {
  const norm = playedUci.trim().toLowerCase();
  const isCorrect = question.acceptedUci.some((uci) => uci.toLowerCase() === norm);
  return {
    isCorrect,
    playedUci: norm,
  };
}

export function getQuestionFormatLabel(q: QuizQuestion): string {
  const level = q.cognitiveLevel ?? 'Comprehension';
  switch (q.type) {
    case 'scenario':
      return `${level} • Case Scenario`;
    case 'sequence_order':
      return `${level} • Sequence Order`;
    case 'concept_match':
      return `${level} • Concept Match`;
    case 'find_move':
      return `${level} • Find the Move`;
    default:
      return `${level} • Conceptual Analysis`;
  }
}

export function getShuffledOrder<T>(items: T[], ensureChanged = false): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (ensureChanged && copy.length >= 2) {
    const same = copy.every((val, idx) => val === items[idx]);
    if (same) {
      [copy[0], copy[1]] = [copy[1], copy[0]];
    }
  }
  return copy;
}

export function isSequenceQuestion(q: QuizQuestion): q is SequenceOrderQuestion {
  return q.type === 'sequence_order';
}

export function isConceptMatchQuestion(q: QuizQuestion): q is ConceptMatchQuestion {
  return q.type === 'concept_match';
}

export function isFindMoveQuestion(q: QuizQuestion): q is FindMoveQuestion {
  return q.type === 'find_move';
}

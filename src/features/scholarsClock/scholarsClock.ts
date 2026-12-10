import { BOOKS } from '../../data/seedData';
import type { ConceptualMcqQuestion } from '../../types/game';

export const SCHOLAR_BONUS_MS = 10_000;
export const SCHOLAR_WINDOW_MS = 30_000;

export interface ActiveScholarQuestion {
  id: string;
  prompt: string;
  options: string[];
  forColor: 'w' | 'b';
  issuedAt: number;
}

export interface HostPendingScholarQuestion extends ActiveScholarQuestion {
  correctIndex: number;
  answered: boolean;
}

function getBuiltInMcqPool(): ConceptualMcqQuestion[] {
  const pool: ConceptualMcqQuestion[] = [];
  for (const book of BOOKS) {
    if (book.kind === 'chess') continue;
    for (const ch of book.chapters) {
      for (const q of ch.quiz) {
        if (
          q.type !== 'sequence_order' &&
          q.type !== 'concept_match' &&
          q.type !== 'find_move' &&
          Array.isArray(q.options) &&
          q.options.length >= 2
        ) {
          pool.push(q);
        }
      }
    }
  }
  return pool;
}

export function pickScholarQuestion(
  plyCount: number,
  forColor: 'w' | 'b',
  now: number = Date.now()
): { wireQuestion: ActiveScholarQuestion; pending: HostPendingScholarQuestion } | null {
  const pool = getBuiltInMcqPool();
  if (pool.length === 0) return null;
  const idx = Math.floor(plyCount / 6) % pool.length;
  const chosen = pool[idx];
  const id = `scholar-${plyCount}-${now}`;
  const wireQuestion: ActiveScholarQuestion = {
    id,
    prompt: chosen.prompt,
    options: chosen.options.slice(0, 4),
    forColor,
    issuedAt: now,
  };
  return {
    wireQuestion,
    pending: {
      ...wireQuestion,
      correctIndex: chosen.correctIndex,
      answered: false,
    },
  };
}

export function gradeScholarAnswer(params: {
  pending: HostPendingScholarQuestion | null;
  questionId: string;
  optionIndex: number;
  senderColor: 'w' | 'b';
  now?: number;
}): {
  accepted: boolean;
  correct: boolean;
  bonusMs: number;
  updatedPending: HostPendingScholarQuestion | null;
} {
  const { pending, questionId, optionIndex, senderColor, now = Date.now() } = params;
  if (!pending || pending.answered) {
    return { accepted: false, correct: false, bonusMs: 0, updatedPending: pending };
  }
  if (pending.id !== questionId || pending.forColor !== senderColor) {
    return { accepted: false, correct: false, bonusMs: 0, updatedPending: pending };
  }
  if (now - pending.issuedAt > SCHOLAR_WINDOW_MS) {
    return {
      accepted: false,
      correct: false,
      bonusMs: 0,
      updatedPending: { ...pending, answered: true },
    };
  }
  const correct = optionIndex === pending.correctIndex;
  return {
    accepted: true,
    correct,
    bonusMs: correct ? SCHOLAR_BONUS_MS : 0,
    updatedPending: { ...pending, answered: true },
  };
}

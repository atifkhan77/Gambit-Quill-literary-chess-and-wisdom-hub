export const LEITNER_INTERVAL_DAYS = [1, 3, 7, 16, 35] as const;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type LeitnerBox = 1 | 2 | 3 | 4 | 5;

export interface ReviewItem {
  id: string;
  ownerUserId: string;
  kind: 'question' | 'puzzle';
  bookId?: string;
  chapterId?: string;
  questionId?: string;
  puzzleId?: string;
  box: LeitnerBox;
  dueAt: number;
  retired: boolean;
  createdAt: number;
  lastReviewedAt?: number;
}

export type NewReviewItemInput =
  | {
      kind: 'question';
      ownerUserId: string;
      bookId: string;
      chapterId: string;
      questionId: string;
    }
  | {
      kind: 'puzzle';
      ownerUserId: string;
      puzzleId: string;
    };

export function makeReviewItemId(input: NewReviewItemInput): string {
  if (input.kind === 'question') {
    return `question:${input.bookId}:${input.chapterId}:${input.questionId}`;
  }
  return `puzzle:${input.puzzleId}`;
}

export function createReviewItem(
  input: NewReviewItemInput,
  now: number = Date.now(),
  options?: { dueImmediately?: boolean }
): ReviewItem {
  const id = makeReviewItemId(input);
  const dueAt = options?.dueImmediately ? now : now + LEITNER_INTERVAL_DAYS[0] * MS_PER_DAY;
  return {
    id,
    ownerUserId: input.ownerUserId,
    kind: input.kind,
    ...(input.kind === 'question'
      ? {
          bookId: input.bookId,
          chapterId: input.chapterId,
          questionId: input.questionId,
        }
      : {
          puzzleId: input.puzzleId,
        }),
    box: 1,
    dueAt,
    retired: false,
    createdAt: now,
  };
}

export function scheduleReviewOutcome(
  item: ReviewItem,
  correct: boolean,
  now: number = Date.now()
): ReviewItem {
  if (!correct) {
    return {
      ...item,
      box: 1,
      retired: false,
      dueAt: now + LEITNER_INTERVAL_DAYS[0] * MS_PER_DAY,
      lastReviewedAt: now,
    };
  }

  if (item.box >= 5) {
    return {
      ...item,
      box: 5,
      retired: true,
      lastReviewedAt: now,
    };
  }

  const nextBox = (item.box + 1) as LeitnerBox;
  const intervalDays = LEITNER_INTERVAL_DAYS[nextBox - 1];
  return {
    ...item,
    box: nextBox,
    retired: false,
    dueAt: now + intervalDays * MS_PER_DAY,
    lastReviewedAt: now,
  };
}

export function getDueReviewItems(
  items: ReviewItem[],
  now: number = Date.now(),
  limit = 10
): ReviewItem[] {
  return items
    .filter((item) => !item.retired && item.dueAt <= now)
    .sort((a, b) => a.dueAt - b.dueAt)
    .slice(0, limit);
}

export function countRetiredItems(items: ReviewItem[]): number {
  return items.filter((item) => item.retired).length;
}

import { Chess, type Square } from 'chess.js';
import type { QuizQuestion } from '../types/game';

export interface QuizValidationRejection {
  id: string;
  reason: string;
}

export interface QuizValidationResult {
  valid: QuizQuestion[];
  rejected: QuizValidationRejection[];
  needsFallback: boolean;
}

/**
 * Strips inline quote markup and normalizes typography/punctuation for passage verification.
 */
export function normalizeForPassageMatch(text: string): string {
  return text
    .replace(/\[\[quote:[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[—–]/g, '-')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function longestOrderedSubsequenceRatio(excerptWords: string[], windowWords: string[]): number {
  if (excerptWords.length === 0) return 0;
  let ei = 0;
  for (let wi = 0; wi < windowWords.length && ei < excerptWords.length; wi++) {
    if (windowWords[wi] === excerptWords[ei]) {
      ei++;
    }
  }
  return ei / excerptWords.length;
}

function matchSegmentRatio(normSegment: string, normChapter: string, chapterWords: string[]): number {
  if (!normSegment) return 0;
  if (normChapter.includes(normSegment)) return 1.0;

  const segWords = normSegment.split(' ').filter(Boolean);
  if (segWords.length < 3 || chapterWords.length === 0) return 0;

  const windowSize = Math.min(chapterWords.length, segWords.length + 4);
  if (windowSize === chapterWords.length) {
    return longestOrderedSubsequenceRatio(segWords, chapterWords);
  }

  let best = 0;
  const anchorA = segWords[0];
  const anchorB = segWords[1];
  for (let i = 0; i <= chapterWords.length - segWords.length + 1; i++) {
    const w = chapterWords[i];
    if (w !== anchorA && w !== anchorB) continue;
    const score = longestOrderedSubsequenceRatio(segWords, chapterWords.slice(i, i + windowSize));
    if (score > best) {
      best = score;
      if (best >= 0.99) return 1.0;
    }
  }

  // Fallback scan without anchor requirement in case first two words differed
  if (best < 0.9) {
    for (let i = 0; i <= chapterWords.length - segWords.length + 1; i++) {
      const score = longestOrderedSubsequenceRatio(segWords, chapterWords.slice(i, i + windowSize));
      if (score > best) {
        best = score;
        if (best >= 0.9) return best;
      }
    }
  }

  return best;
}

/**
 * Verifies whether `sourceExcerpt` appears verbatim or near-verbatim (>= 0.9 similarity)
 * within `chapterText`. Supports multi-part ellipsis excerpts ("first ... last").
 */
export function computePassageMatchScore(
  sourceExcerpt: string | undefined,
  chapterText: string
): number {
  if (!sourceExcerpt || !chapterText.trim()) return 0;

  const normChapter = normalizeForPassageMatch(chapterText);
  if (!normChapter) return 0;

  const rawParts = sourceExcerpt
    .split(/\s*(?:\.\.\.|…)\s*/g)
    .map((part) => normalizeForPassageMatch(part))
    .filter((part) => part.length >= 10);

  if (rawParts.length === 0) {
    const single = normalizeForPassageMatch(sourceExcerpt);
    if (single.length < 10) {
      return single.length >= 4 && normChapter === single ? 1.0 : 0;
    }
    rawParts.push(single);
  }

  const chapterWords = normChapter.split(' ').filter(Boolean);
  let minPartScore = 1.0;

  for (const part of rawParts) {
    const score = matchSegmentRatio(part, normChapter, chapterWords);
    if (score < minPartScore) {
      minPartScore = score;
    }
  }

  return minPartScore;
}

const OBVIOUS_ANSWER_LEAK_RE = /(?:\((?:correct|right answer)\)|\[correct\]|^correct answer:)/i;

/**
 * Validates AI-generated conceptual quiz questions for structural soundness,
 * unambiguous non-leaky options, and grounded chapter citations (`sourceExcerpt`).
 */
export function validateGeneratedQuiz(
  quiz: QuizQuestion[],
  chapterText: string,
  minPassageScore = 0.9
): QuizValidationResult {
  const valid: QuizQuestion[] = [];
  const rejected: QuizValidationRejection[] = [];

  for (const q of quiz) {
    const id = q?.id || 'unknown';
    if (!q || typeof q !== 'object') {
      rejected.push({ id, reason: 'Malformed question object' });
      continue;
    }

    const prompt = typeof q.prompt === 'string' ? q.prompt.trim() : '';
    const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : '';
    if (!prompt || prompt.includes('_______')) {
      rejected.push({ id, reason: 'Empty prompt or forbidden fill-in-the-blank marker' });
      continue;
    }
    if (!explanation || explanation.includes('_______')) {
      rejected.push({ id, reason: 'Missing or invalid explanation' });
      continue;
    }

    if (q.type !== 'find_move') {
      const passageScore = computePassageMatchScore(q.sourceExcerpt, chapterText);
      if (passageScore < minPassageScore) {
        rejected.push({
          id,
          reason: `Unverified sourceExcerpt (similarity ${passageScore.toFixed(2)} < ${minPassageScore})`,
        });
        continue;
      }
    }

    if (q.type === 'sequence_order') {
      const items = Array.isArray(q.items)
        ? q.items.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
        : [];
      const uniqueItems = new Set(items.map(normalizeForPassageMatch));
      if (
        items.length < 3 ||
        items.length > 5 ||
        uniqueItems.size !== items.length ||
        items.some((i) => i.includes('_______'))
      ) {
        rejected.push({ id, reason: 'Sequence items invalid or duplicate' });
        continue;
      }
      valid.push({ ...q, prompt, explanation, items });
      continue;
    }

    if (q.type === 'concept_match') {
      const pairs = Array.isArray(q.pairs)
        ? q.pairs
            .filter((p) => p && typeof p.left === 'string' && typeof p.right === 'string')
            .map((p) => ({ left: p.left.trim(), right: p.right.trim() }))
            .filter((p) => p.left.length > 0 && p.right.length > 0)
        : [];
      const uniqueLeft = new Set(pairs.map((p) => normalizeForPassageMatch(p.left)));
      const uniqueRight = new Set(pairs.map((p) => normalizeForPassageMatch(p.right)));
      if (
        pairs.length < 3 ||
        pairs.length > 4 ||
        uniqueLeft.size !== pairs.length ||
        uniqueRight.size !== pairs.length ||
        pairs.some((p) => p.left.includes('_______') || p.right.includes('_______'))
      ) {
        rejected.push({ id, reason: 'Concept match pairs invalid or non-unique' });
        continue;
      }
      valid.push({ ...q, prompt, explanation, pairs });
      continue;
    }

    if (q.type === 'find_move') {
      try {
        const chess = new Chess(q.fen);
        const accepted = Array.isArray(q.acceptedUci)
          ? q.acceptedUci.map((u) => (typeof u === 'string' ? u.trim().toLowerCase() : '')).filter(Boolean)
          : [];
        if (accepted.length < 1 || accepted.length > 3) {
          rejected.push({ id, reason: 'find_move must specify 1-3 accepted moves' });
          continue;
        }
        let allLegal = true;
        for (const uci of accepted) {
          if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
            allLegal = false;
            break;
          }
          const probe = new Chess(chess.fen());
          const m = probe.move({
            from: uci.slice(0, 2) as Square,
            to: uci.slice(2, 4) as Square,
            promotion: uci.length > 4 ? uci[4] : 'q',
          });
          if (!m) {
            allLegal = false;
            break;
          }
        }
        if (!allLegal) {
          rejected.push({ id, reason: 'find_move contains illegal acceptedUci move for FEN' });
          continue;
        }
        valid.push({ ...q, prompt, explanation, acceptedUci: accepted });
      } catch {
        rejected.push({ id, reason: 'find_move has invalid FEN' });
      }
      continue;
    }

    // conceptual_mcq / scenario
    const options = Array.isArray(q.options)
      ? q.options.map((o) => (typeof o === 'string' ? o.trim() : ''))
      : [];
    if (options.length < 3 || options.length > 5 || options.some((o) => o.length < 2)) {
      rejected.push({ id, reason: 'Options array must contain 3-5 non-empty choices' });
      continue;
    }
    if (
      typeof q.correctIndex !== 'number' ||
      !Number.isInteger(q.correctIndex) ||
      q.correctIndex < 0 ||
      q.correctIndex >= options.length
    ) {
      rejected.push({ id, reason: 'correctIndex out of bounds' });
      continue;
    }
    if (options.some((o) => o.includes('_______') || OBVIOUS_ANSWER_LEAK_RE.test(o))) {
      rejected.push({ id, reason: 'Option contains blank placeholder or answer leak marker' });
      continue;
    }
    const normOptions = options.map(normalizeForPassageMatch);
    if (new Set(normOptions).size !== options.length) {
      rejected.push({ id, reason: 'Duplicate MCQ options detected' });
      continue;
    }
    const normPrompt = normalizeForPassageMatch(prompt);
    if (normOptions.some((o) => o === normPrompt && o.length > 15)) {
      rejected.push({ id, reason: 'Option trivially repeats question prompt' });
      continue;
    }

    valid.push({ ...q, prompt, explanation, options });
  }

  return {
    valid,
    rejected,
    needsFallback: rejected.length > 0 || valid.length === 0,
  };
}

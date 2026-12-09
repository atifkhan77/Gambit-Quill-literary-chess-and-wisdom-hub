import type {
  Book,
  Chapter,
  ConceptMatchQuestion,
  ConceptualMcqQuestion,
  GeneratorConfig,
  QuizQuestion,
  Quote,
  SequenceOrderQuestion,
} from '../types/game';
import { countWords, type ParsedRawBook, type ParsedRawChapter } from './bookParser';

const REFLECTIVE_MARKERS = [
  'must',
  'never',
  'truth',
  'power',
  'mind',
  'wisdom',
  'fear',
  'time',
  'secret',
  'choice',
  'courage',
  'patience',
  'reason',
  'silent',
  'quiet',
  'memory',
  'heart',
  'fortune',
  'honor',
  'shadow',
];

const PRINCIPLE_MARKERS =
  /\b(must|should|never|always|key is|true strength|wisdom|discipline|patience|composure|strategy|principle|focus|observe|requires)\b/i;

export function stripInlineQuoteMarkers(text: string): string {
  return text.replace(/\[\[quote:[^|\]]+\|([^\]]+)\]\]/g, '$1');
}

export function splitSentences(text: string): string[] {
  const cleaned = stripInlineQuoteMarkers(text).replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  return cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);
}

function scoreSentenceForQuote(sentence: string): number {
  const lower = sentence.toLowerCase();
  let score = 0;

  for (const marker of REFLECTIVE_MARKERS) {
    if (new RegExp(`\\b${marker}\\b`, 'i').test(lower)) {
      score += 3;
    }
  }
  if (/[;—:]/.test(sentence)) score += 3;
  if (sentence.length >= 80 && sentence.length <= 170) score += 2;
  if (/^(and |but |so |then |he said|she said)/i.test(lower)) score -= 2;

  return score;
}

function truncateExcerpt(text: string, maxLen = 115): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trimEnd()}...`;
}

function capitalizeClause(clause: string): string {
  const trimmed = clause.replace(/^[,;:\-—\s]+/, '').trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function lowercaseStart(clause: string): string {
  const trimmed = clause.replace(/^[,;:\-—\s]+/, '').replace(/[.!?]+$/, '').trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
}

function shuffleWithCorrectIndex(
  correctOption: string,
  distractors: string[]
): { options: string[]; correctIndex: number } {
  const normalizedCorrect = correctOption.trim();
  const uniqueDistractors: string[] = [];
  for (const d of distractors) {
    const trimmed = d.trim();
    if (trimmed && trimmed !== normalizedCorrect && !uniqueDistractors.includes(trimmed)) {
      uniqueDistractors.push(trimmed);
    }
    if (uniqueDistractors.length === 3) break;
  }

  const combined = [normalizedCorrect, ...uniqueDistractors];
  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }

  return {
    options: combined,
    correctIndex: combined.indexOf(normalizedCorrect),
  };
}

function buildAlteredStatement(sentence: string, variantSeed: number): string {
  const swaps: [RegExp, string][] = [
    [/\bnever\b/i, 'always'],
    [/\balways\b/i, 'rarely'],
    [/\bmust\b/i, 'need not'],
    [/\bcan\b/i, 'cannot'],
    [/\bwithout\b/i, 'exclusively through'],
    [/\bbefore\b/i, 'long after'],
    [/\btrue\b/i, 'trivial'],
    [/\bfirst\b/i, 'last'],
    [/\bstrength\b/i, 'hesitation'],
    [/\bquiet\b/i, 'impulsive'],
    [/\bwisdom\b/i, 'haste'],
    [/\bpatience\b/i, 'impatience'],
    [/\bcalm\b/i, 'frantic'],
    [/\bincreases\b/i, 'eliminates'],
    [/\bleads to\b/i, 'prevents'],
  ];

  for (let i = 0; i < swaps.length; i++) {
    const [pattern, replacement] = swaps[(i + variantSeed) % swaps.length];
    if (pattern.test(sentence)) {
      return truncateExcerpt(sentence.replace(pattern, replacement), 125);
    }
  }

  const prefixes = [
    'Ignore that reasoning entirely: ',
    'Do the reverse of the chapter’s advice: ',
    'Assume the author rejects this view and claims ',
  ];
  return truncateExcerpt(
    `${prefixes[variantSeed % prefixes.length]}${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}`,
    125
  );
}

function collectClauseDistractors(
  correctOption: string,
  sourceSentence: string,
  candidateSentences: string[],
  otherSentences: string[],
  seedOffset = 0
): string[] {
  const pool: string[] = [];

  // Prefer contrasting/altered readings of the source plus distinct chapter/book clauses
  pool.push(buildAlteredStatement(sourceSentence, seedOffset));
  pool.push(buildAlteredStatement(sourceSentence, seedOffset + 3));

  for (const s of candidateSentences) {
    if (s !== sourceSentence) {
      pool.push(truncateExcerpt(s, 118));
    }
  }
  for (const s of otherSentences) {
    pool.push(truncateExcerpt(s, 118));
  }

  pool.push(
    'Treat short-term urgency as more reliable than structured preparation.',
    'Discard careful observation and rely strictly on impulsive reaction.',
    'Wait passively for external luck rather than shaping the core structure.'
  );

  const unique: string[] = [];
  for (const item of pool) {
    const clean = item.trim();
    if (clean && clean !== correctOption.trim() && !unique.includes(clean)) {
      unique.push(clean);
    }
    if (unique.length === 3) break;
  }
  return unique;
}

function buildCauseEffectQuestion(
  id: string,
  sentences: string[],
  otherSentences: string[],
  usedSentences: Set<string>,
  chapterTitle: string
): ConceptualMcqQuestion | null {
  const markerPatterns: {
    regex: RegExp;
    kind: 'cause_first' | 'effect_first';
  }[] = [
    { regex: /^(.{20,}?)\s*,?\s*\bbecause\b\s+(.{20,})$/i, kind: 'effect_first' },
    { regex: /^Because\s+(.{20,}?),\s+(.{20,})$/i, kind: 'cause_first' },
    { regex: /^(.{20,}?)\s*,?\s*\btherefore\b\s+(.{20,})$/i, kind: 'cause_first' },
    { regex: /^(.{20,}?)\s*,?\s*\bconsequently\b\s+(.{20,})$/i, kind: 'cause_first' },
    { regex: /^(.{20,}?)\s*,?\s*\bas a result\b\s*,?\s*(.{20,})$/i, kind: 'cause_first' },
    { regex: /^(.{20,}?)\s+\bleads to\b\s+(.{18,})$/i, kind: 'cause_first' },
    { regex: /^(.{20,}?)\s+\bresults in\b\s+(.{18,})$/i, kind: 'cause_first' },
    { regex: /^(.{20,}?)\s+\bcauses\b\s+(.{18,})$/i, kind: 'cause_first' },
    { regex: /^(.{20,}?)\s*,?\s*\bwhich means\b\s+(.{20,})$/i, kind: 'cause_first' },
    { regex: /^(.{20,}?)\s*,?\s*\bso that\b\s+(.{20,})$/i, kind: 'cause_first' },
  ];

  for (const s of sentences) {
    if (usedSentences.has(s)) continue;
    for (const { regex, kind } of markerPatterns) {
      const m = s.match(regex);
      if (!m) continue;

      const causeRaw = kind === 'cause_first' ? m[1] : m[2];
      const effectRaw = kind === 'cause_first' ? m[2] : m[1];
      const cause = lowercaseStart(causeRaw);
      const effect = capitalizeClause(effectRaw);

      if (cause.length < 18 || effect.length < 18) continue;

      const correctOpt = truncateExcerpt(effect, 120);
      const distractors = collectClauseDistractors(
        correctOpt,
        s,
        sentences.filter((cand) => cand !== s),
        otherSentences,
        1
      );
      const { options, correctIndex } = shuffleWithCorrectIndex(correctOpt, distractors);
      if (options.length !== 4) continue;

      usedSentences.add(s);
      return {
        id,
        type: 'conceptual_mcq',
        cognitiveLevel: 'Analysis',
        prompt: `According to "${chapterTitle}", what consequence follows when ${truncateExcerpt(cause, 105)}?`,
        options,
        correctIndex,
        explanation: `Causal relationship in the chapter: because ${cause}, ${lowercaseStart(effect)}.`,
        sourceExcerpt: s,
      };
    }
  }

  return null;
}

function buildContrastQuestion(
  id: string,
  sentences: string[],
  otherSentences: string[],
  usedSentences: Set<string>,
  chapterTitle: string
): ConceptualMcqQuestion | null {
  const contrastRegex =
    /\b(however|whereas|unlike|in contrast|instead of|rather than|on the other hand|yet)\b/i;

  for (const s of sentences) {
    if (usedSentences.has(s) || !contrastRegex.test(s)) continue;

    const correctOpt = truncateExcerpt(s, 125);
    const distractors = collectClauseDistractors(
      correctOpt,
      s,
      sentences.filter((cand) => cand !== s),
      otherSentences,
      2
    );
    const { options, correctIndex } = shuffleWithCorrectIndex(correctOpt, distractors);
    if (options.length !== 4) continue;

    usedSentences.add(s);
    return {
      id,
      type: 'conceptual_mcq',
      cognitiveLevel: 'Comprehension',
      prompt: `How does "${chapterTitle}" distinguish its central approach from its opposing alternative?`,
      options,
      correctIndex,
      explanation: `The passage contrasts both paths directly: "${s}"`,
      sourceExcerpt: s,
    };
  }

  return null;
}

function buildScenarioQuestion(
  id: string,
  sentences: string[],
  otherSentences: string[],
  usedSentences: Set<string>,
  chapterTitle: string
): ConceptualMcqQuestion | null {
  const candidates = sentences.filter((s) => !usedSentences.has(s));
  const target =
    candidates.find((s) => PRINCIPLE_MARKERS.test(s)) ??
    candidates[Math.floor(candidates.length / 2)] ??
    sentences[0];

  if (!target) return null;

  const correctOpt = truncateExcerpt(target, 122);
  const distractors = collectClauseDistractors(
    correctOpt,
    target,
    sentences.filter((cand) => cand !== target),
    otherSentences,
    4
  );
  const { options, correctIndex } = shuffleWithCorrectIndex(correctOpt, distractors);
  if (options.length !== 4) return null;

  usedSentences.add(target);
  return {
    id,
    type: 'scenario',
    cognitiveLevel: 'Application',
    scenarioContext: `Imagine you are applying the core thesis from "${chapterTitle}" to a high-stakes decision where short-term impulses conflict with long-term clarity.`,
    prompt: `Which course of action best honors the chapter's reasoning?`,
    options,
    correctIndex,
    explanation: `Grounded in the chapter's guidance: "${target}"`,
    sourceExcerpt: target,
  };
}

function buildSequenceOrderQuestion(
  id: string,
  sentences: string[],
  chapterTitle: string
): SequenceOrderQuestion | null {
  if (sentences.length < 3) return null;

  const idxA = 0;
  const idxB = Math.floor(sentences.length / 2);
  const idxC = sentences.length - 1;
  const picked = Array.from(new Set([idxA, idxB, idxC]));
  if (picked.length < 3) return null;

  const items = picked.map((i) => truncateExcerpt(sentences[i], 88));
  if (new Set(items).size < 3) return null;

  return {
    id,
    type: 'sequence_order',
    cognitiveLevel: 'Analysis',
    prompt: `Arrange these key developments from "${chapterTitle}" in the logical progression presented in the text:`,
    items,
    explanation: `The chapter develops from its opening premise to its middle elaboration and concluding insight in this order.`,
    sourceExcerpt: `${truncateExcerpt(sentences[idxA], 100)} ... ${truncateExcerpt(sentences[idxC], 100)}`,
  };
}

function classifyThemeLabel(sentence: string, index: number): string {
  const lower = sentence.toLowerCase();
  if (/\b(because|therefore|leads to|results in|causes|since)\b/.test(lower)) {
    return 'Cause & Consequence Principle';
  }
  if (/\b(however|whereas|unlike|yet|instead|rather than)\b/.test(lower)) {
    return 'Strategic Contrast & Trade-Off';
  }
  if (/\b(must|should|never|always|discipline|patience|wisdom)\b/.test(lower)) {
    return 'Core Behavioral Rule';
  }
  if (/\b(time|clock|tempo|wait|moment|hour|delay)\b/.test(lower)) {
    return 'Timing & Patience Insight';
  }
  if (/\b(mind|fear|anger|calm|focus|clarity|attention)\b/.test(lower)) {
    return 'Mental Discipline Takeaway';
  }
  const labels = [
    'Opening Premise',
    'Operational Insight',
    'Concluding Synthesis',
  ];
  return labels[index % labels.length];
}

function buildConceptMatchQuestion(
  id: string,
  sentences: string[],
  chapterTitle: string
): ConceptMatchQuestion | null {
  const ranked = [...sentences].sort((a, b) => scoreSentenceForQuote(b) - scoreSentenceForQuote(a));
  const chosen: string[] = [];
  for (const s of ranked) {
    if (!chosen.includes(s)) chosen.push(s);
    if (chosen.length === 3) break;
  }
  if (chosen.length < 3) return null;

  const usedLabels = new Set<string>();
  const fallbackPool = [
    'Foundational Thesis',
    'Practical Application',
    'Reflective Synthesis',
    'Cause & Consequence Principle',
    'Strategic Contrast & Trade-Off',
  ];

  const pairs = chosen.map((s, idx) => {
    let label = classifyThemeLabel(s, idx);
    if (usedLabels.has(label)) {
      label = fallbackPool.find((f) => !usedLabels.has(f)) ?? `Insight #${idx + 1}`;
    }
    usedLabels.add(label);
    return {
      left: truncateExcerpt(s, 92),
      right: label,
    };
  });

  return {
    id,
    type: 'concept_match',
    cognitiveLevel: 'Comprehension',
    prompt: `Match each highlighted passage from "${chapterTitle}" with the conceptual role it expresses:`,
    pairs,
    explanation: `Each excerpt serves a distinct role in building "${chapterTitle}"'s central argument.`,
    sourceExcerpt: chosen[0],
  };
}

export interface ChapterAssetsResult {
  quotes: Quote[];
  quiz: QuizQuestion[];
  usedFallback?: boolean;
  errorMessage?: string;
}

export function generateOfflineChapterAssets(
  chapter: { id: string; chapterNumber: number; title: string; content: string },
  bookContext: {
    bookId: string;
    bookTitle: string;
    author: string;
    otherChapterSentences?: string[];
  }
): ChapterAssetsResult {
  const sentences = splitSentences(chapter.content);

  // 1. Quote Extraction (top 2 non-overlapping sentences between 60 and 220 chars)
  let quoteCandidates = sentences
    .filter((s) => s.length >= 60 && s.length <= 220)
    .map((s) => ({ text: s, score: scoreSentenceForQuote(s) }))
    .sort((a, b) => b.score - a.score);

  if (quoteCandidates.length === 0 && sentences.length > 0) {
    quoteCandidates = [...sentences]
      .sort((a, b) => b.length - a.length)
      .slice(0, 2)
      .map((s) => ({ text: s.slice(0, 220), score: 0 }));
  }

  const chosenQuoteTexts: string[] = [];
  for (const cand of quoteCandidates) {
    if (!chosenQuoteTexts.includes(cand.text)) {
      chosenQuoteTexts.push(cand.text);
    }
    if (chosenQuoteTexts.length === 2) break;
  }

  const quotes: Quote[] = chosenQuoteTexts.map((text, idx) => ({
    id: `${chapter.id}-q-${idx + 1}`,
    bookId: bookContext.bookId,
    chapterId: chapter.id,
    bookTitle: bookContext.bookTitle,
    author: bookContext.author,
    text,
    tag: 'Custom',
    isUnlockedByDefault: false,
    unlockTrigger: idx === 0 ? 'inline' : 'quiz',
    unlockHint:
      idx === 0
        ? `Click the highlighted passage in "${chapter.title}" of ${bookContext.bookTitle}.`
        : `Master "${chapter.title}" of ${bookContext.bookTitle} by passing its quiz.`,
    isCustom: true,
  }));

  // 2. Discourse-Aware Conceptual Quiz Generation (Zero fill-in-the-blank!)
  const quiz: QuizQuestion[] = [];
  const usedSentences = new Set<string>();
  const otherSentences = (bookContext.otherChapterSentences ?? []).filter(
    (s) => s.length >= 45 && !sentences.includes(s)
  );

  // Q1: Applied Scenario
  const scenarioQ = buildScenarioQuestion(
    `${chapter.id}-quiz-scenario`,
    sentences,
    otherSentences,
    usedSentences,
    chapter.title
  );
  if (scenarioQ) quiz.push(scenarioQ);

  // Q2: Cause-and-Effect (or Contrast / Conceptual Analysis)
  const causeQ = buildCauseEffectQuestion(
    `${chapter.id}-quiz-cause`,
    sentences,
    otherSentences,
    usedSentences,
    chapter.title
  );
  if (causeQ) {
    quiz.push(causeQ);
  } else {
    const contrastQ = buildContrastQuestion(
      `${chapter.id}-quiz-contrast`,
      sentences,
      otherSentences,
      usedSentences,
      chapter.title
    );
    if (contrastQ) quiz.push(contrastQ);
  }

  // Q3: Contrast & Trade-Off (if not used above) or Conceptual Comprehension
  if (!quiz.some((q) => q.id.includes('contrast'))) {
    const contrastQ = buildContrastQuestion(
      `${chapter.id}-quiz-contrast`,
      sentences,
      otherSentences,
      usedSentences,
      chapter.title
    );
    if (contrastQ) quiz.push(contrastQ);
  }

  // Q4: Causal Sequence Order
  const seqQ = buildSequenceOrderQuestion(`${chapter.id}-quiz-seq`, sentences, chapter.title);
  if (seqQ && quiz.length < 4) quiz.push(seqQ);

  // Q5: Concept Match (or include if fewer than 4)
  const matchQ = buildConceptMatchQuestion(`${chapter.id}-quiz-match`, sentences, chapter.title);
  if (matchQ && quiz.length < 4) quiz.push(matchQ);

  // Ensure at least 3 valid conceptual questions even on minimal chapters
  let fallbackCounter = 0;
  while (quiz.length < 3 && sentences.length > 0) {
    const s = sentences[fallbackCounter % sentences.length];
    fallbackCounter++;
    const correctOpt = truncateExcerpt(s, 118);
    const distractors = collectClauseDistractors(
      correctOpt,
      s,
      sentences.filter((cand) => cand !== s),
      otherSentences,
      fallbackCounter + 5
    );
    const { options, correctIndex } = shuffleWithCorrectIndex(correctOpt, distractors);
    if (options.length === 4) {
      quiz.push({
        id: `${chapter.id}-quiz-concept-${fallbackCounter}`,
        type: 'conceptual_mcq',
        cognitiveLevel: 'Comprehension',
        prompt: `Which thesis or core observation is directly supported in "${chapter.title}"?`,
        options,
        correctIndex,
        explanation: `Supported directly by the chapter passage: "${s}"`,
        sourceExcerpt: s,
      });
    } else {
      break;
    }
  }

  return { quotes, quiz: quiz.slice(0, 4) };
}

interface AIRawQuestion {
  type?: 'conceptual_mcq' | 'scenario' | 'sequence_order' | 'concept_match';
  cognitiveLevel?: 'Comprehension' | 'Application' | 'Analysis';
  prompt?: string;
  question?: string;
  scenarioContext?: string;
  options?: string[];
  correctIndex?: number;
  items?: string[];
  pairs?: Array<{ left: string; right: string }>;
  explanation?: string;
  sourceExcerpt?: string;
}

interface AIRawPayload {
  quotes?: string[];
  questions?: AIRawQuestion[];
}

function validateAIPayload(
  rawText: string,
  chapter: { id: string; title: string },
  bookContext: { bookId: string; bookTitle: string; author: string }
): ChapterAssetsResult | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as AIRawPayload;

    if (!Array.isArray(parsed.questions) || parsed.questions.length < 3) {
      return null;
    }

    const validQuestions: QuizQuestion[] = [];
    for (let i = 0; i < Math.min(4, parsed.questions.length); i++) {
      const q = parsed.questions[i];
      const promptText = (q?.prompt ?? q?.question ?? '').trim();
      const explanationText = typeof q?.explanation === 'string' ? q.explanation.trim() : '';

      // Reject empty prompts or legacy fill-in-the-blank trivia
      if (!promptText || promptText.includes('_______') || !explanationText) {
        continue;
      }

      const cognitiveLevel =
        q.cognitiveLevel === 'Application' ||
        q.cognitiveLevel === 'Analysis' ||
        q.cognitiveLevel === 'Comprehension'
          ? q.cognitiveLevel
          : 'Comprehension';
      const sourceExcerpt =
        typeof q.sourceExcerpt === 'string' && q.sourceExcerpt.trim().length > 0
          ? q.sourceExcerpt.trim()
          : undefined;

      if (q.type === 'sequence_order' && Array.isArray(q.items) && q.items.length >= 3) {
        const cleanItems = q.items
          .filter((item) => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim())
          .slice(0, 4);
        if (cleanItems.length >= 3) {
          validQuestions.push({
            id: `${chapter.id}-ai-q-${i + 1}`,
            type: 'sequence_order',
            cognitiveLevel,
            prompt: promptText,
            items: cleanItems,
            explanation: explanationText,
            sourceExcerpt,
          });
        }
        continue;
      }

      if (q.type === 'concept_match' && Array.isArray(q.pairs) && q.pairs.length >= 3) {
        const cleanPairs = q.pairs
          .filter(
            (p) =>
              p &&
              typeof p.left === 'string' &&
              p.left.trim().length > 0 &&
              typeof p.right === 'string' &&
              p.right.trim().length > 0
          )
          .slice(0, 3)
          .map((p) => ({ left: p.left.trim(), right: p.right.trim() }));
        if (cleanPairs.length === 3) {
          validQuestions.push({
            id: `${chapter.id}-ai-q-${i + 1}`,
            type: 'concept_match',
            cognitiveLevel,
            prompt: promptText,
            pairs: cleanPairs,
            explanation: explanationText,
            sourceExcerpt,
          });
        }
        continue;
      }

      if (
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        q.options.every((o) => typeof o === 'string' && o.trim().length > 0) &&
        typeof q.correctIndex === 'number' &&
        q.correctIndex >= 0 &&
        q.correctIndex <= 3
      ) {
        validQuestions.push({
          id: `${chapter.id}-ai-q-${i + 1}`,
          type: q.type === 'scenario' ? 'scenario' : 'conceptual_mcq',
          cognitiveLevel,
          scenarioContext:
            typeof q.scenarioContext === 'string' && q.scenarioContext.trim().length > 0
              ? q.scenarioContext.trim()
              : undefined,
          prompt: promptText,
          options: q.options.map((o) => o.trim()),
          correctIndex: q.correctIndex,
          explanation: explanationText,
          sourceExcerpt,
        });
      }
    }

    if (validQuestions.length < 3) return null;

    const validQuotes: Quote[] = (Array.isArray(parsed.quotes) ? parsed.quotes : [])
      .filter((t) => typeof t === 'string' && t.trim().length >= 25)
      .slice(0, 2)
      .map((text, idx) => ({
        id: `${chapter.id}-q-${idx + 1}`,
        bookId: bookContext.bookId,
        chapterId: chapter.id,
        bookTitle: bookContext.bookTitle,
        author: bookContext.author,
        text: text.trim().replace(/^["“]|["”]$/g, ''),
        tag: 'Custom',
        isUnlockedByDefault: false,
        unlockTrigger: idx === 0 ? 'inline' : 'quiz',
        unlockHint:
          idx === 0
            ? `Click the highlighted passage in "${chapter.title}" of ${bookContext.bookTitle}.`
            : `Master "${chapter.title}" of ${bookContext.bookTitle} by passing its quiz.`,
        isCustom: true,
      }));

    return {
      quotes: validQuotes,
      quiz: validQuestions,
    };
  } catch {
    return null;
  }
}

export async function generateAIChapterAssets(
  chapter: { id: string; chapterNumber: number; title: string; content: string },
  bookContext: {
    bookId: string;
    bookTitle: string;
    author: string;
    otherChapterSentences?: string[];
  },
  config: GeneratorConfig
): Promise<ChapterAssetsResult> {
  if (config.mode !== 'ai' || !config.apiKey?.trim()) {
    return generateOfflineChapterAssets(chapter, bookContext);
  }

  const excerpt = chapter.content.slice(0, 12000);
  const prompt = `Analyze this book chapter ("${chapter.title}" from "${bookContext.bookTitle}" by ${bookContext.author}) using Bloom's Taxonomy (Application & Analysis levels).
NEVER create fill-in-the-blank ("_______") questions or shallow vocabulary trivia.
Return ONLY valid JSON matching this schema:
{
  "quotes": ["verbatim impactful quote 1 (60-200 chars)", "verbatim impactful quote 2 (60-200 chars)"],
  "questions": [
    {
      "type": "scenario",
      "cognitiveLevel": "Application",
      "scenarioContext": "A realistic dilemma applying the chapter's principle",
      "prompt": "Applied judgment question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Why this choice reflects the author's principle",
      "sourceExcerpt": "Verbatim 1-2 sentence proof from the text"
    },
    {
      "type": "conceptual_mcq",
      "cognitiveLevel": "Analysis",
      "prompt": "Cause-and-effect or contrast analysis question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 1,
      "explanation": "Analytical reasoning grounded in the chapter",
      "sourceExcerpt": "Verbatim 1-2 sentence proof from the text"
    },
    {
      "type": "sequence_order",
      "cognitiveLevel": "Analysis",
      "prompt": "Order these causal/narrative steps from the chapter:",
      "items": ["Step 1", "Step 2", "Step 3"],
      "explanation": "Why this causal progression holds",
      "sourceExcerpt": "Verbatim 1-2 sentence proof from the text"
    },
    {
      "type": "concept_match",
      "cognitiveLevel": "Comprehension",
      "prompt": "Pair each passage or event with its underlying principle:",
      "pairs": [
        { "left": "Passage/event 1", "right": "Principle 1" },
        { "left": "Passage/event 2", "right": "Principle 2" },
        { "left": "Passage/event 3", "right": "Principle 3" }
      ],
      "explanation": "How these ideas connect",
      "sourceExcerpt": "Verbatim 1-2 sentence proof from the text"
    }
  ]
}
Provide exactly 2 quotes and 4 conceptual questions (including at least 1 scenario, 1 conceptual_mcq, and 1 sequence_order or concept_match).

CHAPTER TEXT:
${excerpt}`;

  try {
    const provider = config.provider ?? 'gemini';
    const apiKey = config.apiKey.trim();

    let rawResponseText = '';

    if (provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.4,
          },
        }),
      });
      if (!res.ok) {
        throw new Error(`Gemini API returned status ${res.status}`);
      }
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      rawResponseText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    } else {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          temperature: 0.4,
          messages: [
            {
              role: 'system',
              content:
                'You extract verbatim quotes and write conceptual, multi-format reading comprehension quizzes (never fill-in-the-blank trivia) as strict JSON.',
            },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (!res.ok) {
        throw new Error(`OpenAI API returned status ${res.status}`);
      }
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      rawResponseText = data.choices?.[0]?.message?.content ?? '';
    }

    const validated = validateAIPayload(rawResponseText, chapter, bookContext);
    if (!validated) {
      throw new Error('AI response did not match expected JSON schema.');
    }

    if (validated.quotes.length === 0) {
      const offline = generateOfflineChapterAssets(chapter, bookContext);
      validated.quotes = offline.quotes;
    }

    return { ...validated, usedFallback: false };
  } catch (err) {
    const offline = generateOfflineChapterAssets(chapter, bookContext);
    return {
      ...offline,
      usedFallback: true,
      errorMessage: err instanceof Error ? err.message : 'AI request failed',
    };
  }
}

function injectInlineQuoteMarker(content: string, inlineQuote: Quote | undefined): string {
  if (!inlineQuote) return content;
  const paragraphs = content.split('\n\n');
  const snippet = inlineQuote.text.slice(0, 40).toLowerCase();
  const matchIdx = paragraphs.findIndex((p) => p.toLowerCase().includes(snippet));
  const insertAfter = matchIdx >= 0 ? matchIdx : 0;

  const marker = `[[quote:${inlineQuote.id}|${inlineQuote.text}]]`;
  const next = [...paragraphs];
  next.splice(insertAfter + 1, 0, marker);
  return next.join('\n\n');
}

export async function buildImportedBookWithAssets(
  parsed: ParsedRawBook,
  selectedChapters: ParsedRawChapter[],
  metadata: {
    title: string;
    author: string;
    coverAccentColor: string;
  },
  generatorConfig: GeneratorConfig,
  onProgress?: (completed: number, total: number) => void
): Promise<{ book: Book; quotes: Quote[]; fallbackCount: number }> {
  const bookId = `book-custom-${Date.now()}`;
  const allSentences = selectedChapters.flatMap((ch) => splitSentences(ch.content));

  const builtChapters: Chapter[] = [];
  const allQuotes: Quote[] = [];
  let fallbackCount = 0;

  for (let i = 0; i < selectedChapters.length; i++) {
    const raw = selectedChapters[i];
    const chapterId = `${bookId}-ch-${i + 1}`;
    const wordCount = raw.wordCount || countWords(raw.content);

    const otherSentences = allSentences.filter((s) => !raw.content.includes(s)).slice(0, 12);

    const assets =
      generatorConfig.mode === 'ai'
        ? await generateAIChapterAssets(
            { id: chapterId, chapterNumber: i + 1, title: raw.title, content: raw.content },
            {
              bookId,
              bookTitle: metadata.title,
              author: metadata.author,
              otherChapterSentences: otherSentences,
            },
            generatorConfig
          )
        : generateOfflineChapterAssets(
            { id: chapterId, chapterNumber: i + 1, title: raw.title, content: raw.content },
            {
              bookId,
              bookTitle: metadata.title,
              author: metadata.author,
              otherChapterSentences: otherSentences,
            }
          );

    if (assets.usedFallback) fallbackCount++;

    const inlineQuote = assets.quotes.find((q) => q.unlockTrigger === 'inline');
    const finalContent = injectInlineQuoteMarker(raw.content, inlineQuote);

    builtChapters.push({
      id: chapterId,
      chapterNumber: i + 1,
      title: raw.title,
      content: finalContent,
      featuredQuoteIds: assets.quotes.map((q) => q.id),
      quiz: assets.quiz,
      wordCount,
    });

    allQuotes.push(...assets.quotes);
    onProgress?.(i + 1, selectedChapters.length);
  }

  const totalWords = builtChapters.reduce((sum, ch) => sum + (ch.wordCount ?? 0), 0);

  const book: Book = {
    id: bookId,
    title: metadata.title.trim() || parsed.title,
    author: metadata.author.trim() || parsed.author,
    coverAccentColor: metadata.coverAccentColor,
    genre: 'Imported Edition',
    description: `Custom imported book (${builtChapters.length} ${
      builtChapters.length === 1 ? 'chapter' : 'chapters'
    }, ${totalWords.toLocaleString()} words).`,
    source: 'custom',
    importedAt: Date.now(),
    chapters: builtChapters,
  };

  return { book, quotes: allQuotes, fallbackCount };
}

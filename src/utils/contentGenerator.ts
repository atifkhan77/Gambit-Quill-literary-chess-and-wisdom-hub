import type { Book, Chapter, GeneratorConfig, QuizQuestion, Quote } from '../types/game';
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

const STOPWORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'almost', 'alone', 'along', 'already',
  'always', 'among', 'another', 'around', 'because', 'before', 'behind', 'being', 'below',
  'between', 'beyond', 'could', 'every', 'first', 'found', 'great', 'having', 'hence',
  'however', 'inside', 'instead', 'itself', 'later', 'little', 'might', 'never', 'nothing',
  'often', 'other', 'others', 'outside', 'perhaps', 'quite', 'rather', 'really', 'should',
  'since', 'small', 'something', 'still', 'study', 'their', 'there', 'these', 'thing',
  'things', 'think', 'those', 'though', 'three', 'through', 'toward', 'under', 'until',
  'using', 'where', 'which', 'while', 'without', 'would', 'years', 'yours',
]);

const FALLBACK_VOCAB = [
  'harmony', 'discipline', 'reflection', 'patience', 'solitude', 'clarity',
  'fortitude', 'vigilance', 'strategy', 'balance', 'compassion', 'foresight',
  'curiosity', 'integrity', 'serenity', 'ambition',
];

function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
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
  // Penalize sentences starting with weak conjunctions or dialogue tags
  if (/^(and |but |so |then |he said|she said)/i.test(lower)) score -= 2;

  return score;
}

function shuffleWithCorrectIndex(
  correctOption: string,
  distractors: string[]
): { options: string[]; correctIndex: number } {
  const uniqueDistractors: string[] = [];
  for (const d of distractors) {
    const trimmed = d.trim();
    if (trimmed && trimmed !== correctOption.trim() && !uniqueDistractors.includes(trimmed)) {
      uniqueDistractors.push(trimmed);
    }
    if (uniqueDistractors.length === 3) break;
  }

  const combined = [correctOption.trim(), ...uniqueDistractors];
  // Deterministic-friendly Fisher-Yates shuffle
  for (let i = combined.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [combined[i], combined[j]] = [combined[j], combined[i]];
  }

  return {
    options: combined,
    correctIndex: combined.indexOf(correctOption.trim()),
  };
}

function extractCandidateKeywords(text: string): string[] {
  const words = text.match(/\b[A-Za-z]{5,14}\b/g) ?? [];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const w of words) {
    const lower = w.toLowerCase();
    if (STOPWORDS.has(lower) || seen.has(lower)) continue;
    seen.add(lower);
    unique.push(lower);
  }
  return unique;
}

function buildClozeQuestion(
  id: string,
  sentence: string,
  bookVocabPool: string[]
): QuizQuestion | null {
  const matches = Array.from(sentence.matchAll(/\b([A-Za-z]{5,14})\b/g)).filter(
    (m) => !STOPWORDS.has(m[1].toLowerCase())
  );
  if (matches.length === 0) return null;

  // Prefer a keyword near the middle/end of the sentence
  const targetMatch = matches[Math.floor(matches.length / 2)];
  const answer = targetMatch[1];
  const answerLower = answer.toLowerCase();

  const blanked =
    sentence.slice(0, targetMatch.index) +
    '_______' +
    sentence.slice((targetMatch.index ?? 0) + answer.length);

  const distractorCandidates = bookVocabPool
    .filter((w) => w.toLowerCase() !== answerLower && Math.abs(w.length - answer.length) <= 5)
    .concat(FALLBACK_VOCAB.filter((w) => w !== answerLower));

  // Match capitalization of the original word if needed
  const formatWord = (w: string) =>
    answer[0] === answer[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w;

  const distractors: string[] = [];
  for (const cand of distractorCandidates) {
    const formatted = formatWord(cand);
    if (formatted !== answer && !distractors.includes(formatted)) {
      distractors.push(formatted);
    }
    if (distractors.length === 3) break;
  }

  if (distractors.length < 3) return null;

  const { options, correctIndex } = shuffleWithCorrectIndex(answer, distractors);
  return {
    id,
    question: `Complete this passage from the chapter: "${blanked}"`,
    options,
    correctIndex,
    explanation: `Source passage: "${sentence}"`,
  };
}

function truncateExcerpt(text: string, maxLen = 115): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trimEnd()}...`;
}

function buildAlteredStatement(sentence: string, variantSeed: number): string {
  const swaps: [RegExp, string][] = [
    [/\bnever\b/i, 'always'],
    [/\balways\b/i, 'rarely'],
    [/\bmust\b/i, 'need not'],
    [/\bcan\b/i, 'cannot'],
    [/\bwithout\b/i, 'exclusively with'],
    [/\bbefore\b/i, 'long after'],
    [/\btrue\b/i, 'trivial'],
    [/\bfirst\b/i, 'last'],
    [/\bstrength\b/i, 'hesitation'],
    [/\bquiet\b/i, 'frantic'],
    [/\bwisdom\b/i, 'impatience'],
  ];

  for (let i = 0; i < swaps.length; i++) {
    const [pattern, replacement] = swaps[(i + variantSeed) % swaps.length];
    if (pattern.test(sentence)) {
      return truncateExcerpt(sentence.replace(pattern, replacement), 125);
    }
  }

  const prefixes = [
    'The chapter argues the exact opposite: ',
    'According to a contrasting view rejected here: ',
    'The text insists that none of this applies when ',
  ];
  return truncateExcerpt(
    `${prefixes[variantSeed % prefixes.length]}${sentence.charAt(0).toLowerCase()}${sentence.slice(1)}`,
    125
  );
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
  const vocabPool = extractCandidateKeywords(chapter.content);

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

  // 2. Quiz Generation (3–4 MCQs)
  const quiz: QuizQuestion[] = [];
  const usedSentences = new Set<string>();
  const otherSentences = (bookContext.otherChapterSentences ?? []).filter(
    (s) => s.length >= 45 && !sentences.includes(s)
  );

  // Ranked sentences for cloze and comprehension
  const ranked = [...sentences].sort(
    (a, b) => scoreSentenceForQuote(b) - scoreSentenceForQuote(a)
  );

  // Type 1: Passage Completion (Cloze)
  for (const s of ranked) {
    const q = buildClozeQuestion(`${chapter.id}-quiz-1`, s, vocabPool);
    if (q) {
      quiz.push(q);
      usedSentences.add(s);
      break;
    }
  }

  // Type 2: Sequence / Context Check
  if (sentences.length >= 2) {
    const firstIdx = Math.min(0, sentences.length - 2);
    const secondIdx = Math.min(Math.max(1, Math.floor(sentences.length / 3)), sentences.length - 1);
    const leadSentence = sentences[firstIdx];
    const followSentence = sentences[secondIdx];
    usedSentences.add(followSentence);

    const correctOpt = truncateExcerpt(followSentence, 120);
    const distractors: string[] = [
      ...otherSentences.slice(0, 3).map((s) => truncateExcerpt(s, 120)),
      buildAlteredStatement(followSentence, 0),
      buildAlteredStatement(leadSentence, 1),
      'The chapter abruptly abandons this topic to list unrelated mathematical tables.',
    ];

    const { options, correctIndex } = shuffleWithCorrectIndex(correctOpt, distractors);
    if (options.length === 4) {
      quiz.push({
        id: `${chapter.id}-quiz-2`,
        question: `Following the idea "${truncateExcerpt(leadSentence, 95)}", which development appears in "${chapter.title}"?`,
        options,
        correctIndex,
        explanation: `Source passage: "${followSentence}"`,
      });
    }
  }

  // Type 3: Quote Attribution / Accurate Recall
  const recallTarget =
    ranked.find((s) => !usedSentences.has(s) && s.length >= 45) ?? sentences[0];
  if (recallTarget) {
    usedSentences.add(recallTarget);
    const correctOpt = truncateExcerpt(recallTarget, 125);
    const distractors = [
      buildAlteredStatement(recallTarget, 0),
      buildAlteredStatement(recallTarget, 2),
      otherSentences[0]
        ? truncateExcerpt(otherSentences[0], 125)
        : buildAlteredStatement(recallTarget, 4),
    ];

    const { options, correctIndex } = shuffleWithCorrectIndex(correctOpt, distractors);
    if (options.length === 4) {
      quiz.push({
        id: `${chapter.id}-quiz-3`,
        question: `Which statement accurately reflects a key passage in "${chapter.title}"?`,
        options,
        correctIndex,
        explanation: `Exact chapter passage: "${recallTarget}"`,
      });
    }
  }

  // Type 4: Second-half Cloze / Detail Check (aim for 4 questions on substantial chapters)
  const secondHalf = sentences.slice(Math.floor(sentences.length / 2));
  for (const s of secondHalf) {
    if (usedSentences.has(s)) continue;
    const q = buildClozeQuestion(`${chapter.id}-quiz-4`, s, vocabPool);
    if (q) {
      quiz.push(q);
      usedSentences.add(s);
      break;
    }
  }

  // Ensure at least 3 valid 4-option questions even on brief chapters
  let fallbackCounter = 0;
  while (quiz.length < 3 && sentences.length > 0) {
    const s = sentences[fallbackCounter % sentences.length];
    fallbackCounter++;
    const correctOpt = truncateExcerpt(s, 115);
    const distractors = [
      buildAlteredStatement(s, fallbackCounter),
      buildAlteredStatement(s, fallbackCounter + 1),
      `This section explicitly denies that ${chapter.title.toLowerCase()} plays any role.`,
    ];
    const { options, correctIndex } = shuffleWithCorrectIndex(correctOpt, distractors);
    if (options.length === 4) {
      quiz.push({
        id: `${chapter.id}-quiz-f-${fallbackCounter}`,
        question: `Which observation is supported by "${chapter.title}"?`,
        options,
        correctIndex,
        explanation: `Supported by the text: "${s}"`,
      });
    } else {
      break;
    }
  }

  return { quotes, quiz };
}

interface AIRawPayload {
  quotes?: string[];
  questions?: {
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }[];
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
      if (
        typeof q?.question === 'string' &&
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        q.options.every((o) => typeof o === 'string' && o.trim().length > 0) &&
        typeof q.correctIndex === 'number' &&
        q.correctIndex >= 0 &&
        q.correctIndex <= 3 &&
        typeof q.explanation === 'string' &&
        q.explanation.trim().length > 0
      ) {
        validQuestions.push({
          id: `${chapter.id}-ai-q-${i + 1}`,
          question: q.question.trim(),
          options: q.options.map((o) => o.trim()),
          correctIndex: q.correctIndex,
          explanation: q.explanation.trim(),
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
  const prompt = `Analyze this book chapter ("${chapter.title}" from "${bookContext.bookTitle}" by ${bookContext.author}) and return ONLY valid JSON matching this schema:
{
  "quotes": ["verbatim impactful quote 1 (60-200 chars)", "verbatim impactful quote 2 (60-200 chars)"],
  "questions": [
    {
      "question": "Conceptual multiple choice question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Brief explanation grounded in the chapter text"
    }
  ]
}
Provide exactly 2 quotes and 4 questions.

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
                'You extract verbatim quotes and write multiple-choice reading comprehension quizzes as strict JSON.',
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

    // Backfill quotes offline if AI returned fewer than 1 quote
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

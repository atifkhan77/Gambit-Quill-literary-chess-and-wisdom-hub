import type { InitProgressReport, MLCEngineInterface } from '@mlc-ai/web-llm';
import type {
  AiEngineMode,
  ConceptMatchQuestion,
  ConceptualMcqQuestion,
  GeneratorConfig,
  QuizQuestion,
  SequenceOrderQuestion,
  WebLlmModelId,
} from '../types/game';
import { GEMINI_MODEL, readGeminiKey } from './geminiKeyStore';
import {
  AI_TUTOR_SYSTEM_PROMPT,
  buildQuizGenerationUserPrompt,
  buildTutorFollowUpPrompt,
  CONCEPTUAL_QUIZ_SYSTEM_PROMPT,
  GEMINI_QUIZ_RESPONSE_SCHEMA,
} from './promptTemplates';
import { computePassageMatchScore, validateGeneratedQuiz } from './quizValidator';

export type AiEngineTierUsed = 'gemini_api' | 'chrome_ai' | 'webllm' | 'semantic';

export interface AiModelMetadata {
  id: WebLlmModelId;
  label: string;
  sizeLabel: string;
  description: string;
  recommended?: boolean;
}

export const WEBLLM_MODELS: AiModelMetadata[] = [
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    label: 'Qwen 2.5 (1.5B)',
    sizeLabel: '~1.1 GB',
    description: 'Recommended — sharpest structured JSON and philosophical reasoning quality.',
    recommended: true,
  },
  {
    id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC',
    label: 'Llama 3.2 (1B)',
    sizeLabel: '~880 MB',
    description: 'Lightweight — faster initial download for lower-VRAM GPUs.',
  },
];

export interface AiProgressEvent {
  progress: number; // 0 to 1
  text: string;
}

export interface AiGenerationResult {
  quiz: QuizQuestion[];
  quotes: string[];
  engineUsed: AiEngineTierUsed;
  usedFallback?: boolean;
  errorMessage?: string;
}

export interface AiCapabilityStatus {
  hasWebGpu: boolean;
  hasChromeAi: boolean;
  hasGeminiKey: boolean;
  webLlmCached: boolean;
  activeTier: AiEngineTierUsed;
  badgeLabel: string;
}

let lastAiFallbackNotice: string | null = null;
const aiNoticeListeners = new Set<(notice: string | null) => void>();

export function getLastAiFallbackNotice(): string | null {
  return lastAiFallbackNotice;
}

export function subscribeAiFallbackNotice(cb: (notice: string | null) => void): () => void {
  aiNoticeListeners.add(cb);
  return () => {
    aiNoticeListeners.delete(cb);
  };
}

function publishAiFallbackNotice(notice: string | null) {
  lastAiFallbackNotice = notice;
  for (const cb of aiNoticeListeners) {
    cb(notice);
  }
}

interface ChromeLanguageModelSession {
  prompt: (input: string) => Promise<string>;
  destroy?: () => void;
}

interface ChromeLanguageModelApi {
  availability?: () => Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  create: (options?: { systemPrompt?: string }) => Promise<ChromeLanguageModelSession>;
}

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

// Singleton Worker engine cache per modelId
let cachedEngine: MLCEngineInterface | null = null;
let cachedEngineModelId: WebLlmModelId | null = null;
let initializingPromise: Promise<MLCEngineInterface> | null = null;

interface GpuLike {
  requestAdapter?: () => Promise<unknown | null>;
}

function getNavigatorGpu(): GpuLike | undefined {
  if (typeof navigator === 'undefined' || !('gpu' in navigator)) return undefined;
  return (navigator as unknown as { gpu?: GpuLike }).gpu;
}

export function isWebGpuSupported(): boolean {
  return Boolean(getNavigatorGpu());
}

export async function validateWebGpuHardware(): Promise<void> {
  const gpu = getNavigatorGpu();
  if (!gpu) {
    throw new Error(
      'WebGPU is not supported in this browser. Use Chrome/Edge 113+ or switch to Standard TF-IDF / Gemini API.'
    );
  }
  const adapter = await gpu.requestAdapter?.();
  if (!adapter) {
    throw new Error(
      'No active WebGPU graphics adapter found. Enable Hardware Acceleration in browser settings.'
    );
  }
}

export async function resolveWebLlmModelId(requested: WebLlmModelId): Promise<string> {
  try {
    const { prebuiltAppConfig } = await import('@mlc-ai/web-llm');
    const list = prebuiltAppConfig?.model_list ?? [];
    if (list.some((m) => m.model_id === requested)) {
      return requested;
    }
    const familyPrefix = requested.includes('Llama-3.2-1B-Instruct')
      ? 'Llama-3.2-1B-Instruct'
      : 'Qwen2.5-1.5B-Instruct';
    const preferred =
      list.find((m) => m.model_id.includes(familyPrefix) && m.model_id.includes('q4f16_1')) ??
      list.find((m) => m.model_id.includes(familyPrefix));
    return preferred?.model_id ?? requested;
  } catch {
    return requested;
  }
}

function getChromeLanguageModel(): ChromeLanguageModelApi | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { LanguageModel?: ChromeLanguageModelApi };
  return win.LanguageModel ?? null;
}

export async function checkChromeAiAvailable(): Promise<boolean> {
  const lm = getChromeLanguageModel();
  if (!lm || typeof lm.create !== 'function') return false;
  if (typeof lm.availability !== 'function') return true;
  try {
    const status = await lm.availability();
    return status === 'available';
  } catch {
    return false;
  }
}

export async function isWebLlmModelCached(modelId: WebLlmModelId): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const keys = await caches.keys();
    const hasWebLlmStore = keys.some((k) => k.toLowerCase().includes('webllm'));
    if (!hasWebLlmStore) return false;
    const resolvedId = await resolveWebLlmModelId(modelId);
    const { hasModelInCache } = await import('@mlc-ai/web-llm');
    return await hasModelInCache(resolvedId);
  } catch {
    return false;
  }
}

async function initViaWebWorker(
  resolvedModelId: string,
  initProgressCallback: (report: InitProgressReport) => void
): Promise<MLCEngineInterface> {
  const { CreateWebWorkerMLCEngine } = await import('@mlc-ai/web-llm');
  const worker = new Worker(new URL('../workers/webLlm.worker.ts', import.meta.url), {
    type: 'module',
  });

  let detachError = () => {};
  const workerErrorPromise = new Promise<never>((_, reject) => {
    const onError = (evt: Event) => {
      const msg =
        'message' in evt && typeof (evt as ErrorEvent).message === 'string' && (evt as ErrorEvent).message
          ? (evt as ErrorEvent).message
          : 'Web Worker script failed to load';
      reject(new Error(`Worker load error: ${msg}`));
    };
    worker.addEventListener('error', onError, { once: true });
    detachError = () => worker.removeEventListener('error', onError);
  });

  try {
    return await Promise.race([
      CreateWebWorkerMLCEngine(worker, resolvedModelId, { initProgressCallback }),
      workerErrorPromise,
    ]);
  } catch (err) {
    try {
      worker.terminate();
    } catch {
      // Ignore worker termination cleanup error
    }
    throw err;
  } finally {
    detachError();
  }
}

export async function getOrInitWebLlmEngine(
  modelId: WebLlmModelId,
  onProgress?: (evt: AiProgressEvent) => void
): Promise<MLCEngineInterface> {
  await validateWebGpuHardware();

  if (cachedEngine && cachedEngineModelId === modelId) {
    return cachedEngine;
  }

  if (initializingPromise && cachedEngineModelId === modelId) {
    return initializingPromise;
  }

  if (cachedEngine && cachedEngineModelId !== modelId) {
    try {
      await cachedEngine.unload();
    } catch {
      // Ignore cleanup errors when swapping models
    }
    cachedEngine = null;
  }

  cachedEngineModelId = modelId;
  initializingPromise = (async () => {
    const resolvedModelId = await resolveWebLlmModelId(modelId);
    const { CreateMLCEngine } = await import('@mlc-ai/web-llm');
    const initProgressCallback = (report: InitProgressReport) => {
      onProgress?.({
        progress: report.progress,
        text: report.text,
      });
    };

    let engine: MLCEngineInterface;
    try {
      engine = await initViaWebWorker(resolvedModelId, initProgressCallback);
    } catch (workerErr) {
      const workerMsg =
        workerErr instanceof Error ? workerErr.message : String(workerErr);
      onProgress?.({
        progress: 0.05,
        text: `Worker unavailable (${workerMsg}); falling back to direct WebGPU engine...`,
      });
      engine = await CreateMLCEngine(resolvedModelId, {
        initProgressCallback,
      });
    }

    cachedEngine = engine;
    initializingPromise = null;
    return engine;
  })().catch((err) => {
    cachedEngine = null;
    cachedEngineModelId = null;
    initializingPromise = null;
    throw err;
  });

  return initializingPromise;
}

export async function preloadWebLlmModel(
  modelId: WebLlmModelId,
  onProgress?: (evt: AiProgressEvent) => void
): Promise<void> {
  await getOrInitWebLlmEngine(modelId, onProgress);
}

export async function clearWebLlmModelCache(modelId: WebLlmModelId): Promise<void> {
  if (cachedEngine && cachedEngineModelId === modelId) {
    try {
      await cachedEngine.unload();
    } catch {
      // Ignore unload failure
    }
    cachedEngine = null;
    cachedEngineModelId = null;
  }

  if (typeof caches !== 'undefined') {
    const resolvedId = await resolveWebLlmModelId(modelId);
    const { deleteModelAllInfoInCache } = await import('@mlc-ai/web-llm');
    await deleteModelAllInfoInCache(resolvedId);
  }
}

function resolveEffectiveGeminiKey(userId?: string, explicitKey?: string): string {
  const cleanExplicit = explicitKey?.trim();
  if (cleanExplicit) return cleanExplicit;
  if (userId) return readGeminiKey(userId).apiKey.trim();
  return '';
}

export async function detectAiCapabilities(
  config: GeneratorConfig,
  userId?: string,
  explicitGeminiKey?: string
): Promise<AiCapabilityStatus> {
  const hasWebGpu = isWebGpuSupported();
  const hasGeminiKey = Boolean(resolveEffectiveGeminiKey(userId, explicitGeminiKey));
  const hasChromeAi = await checkChromeAiAvailable();
  const webLlmCached = hasWebGpu ? await isWebLlmModelCached(config.webLlmModel) : false;

  const activeTier = resolveEffectiveTier(config.mode, {
    hasGeminiKey,
    hasChromeAi,
    hasWebGpu,
    webLlmCached,
  });

  const badgeMap: Record<AiEngineTierUsed, string> = {
    gemini_api: 'Gemini Cloud',
    chrome_ai: 'Chrome AI',
    webllm: 'Local Neural AI',
    semantic: 'Standard Engine',
  };

  return {
    hasWebGpu,
    hasChromeAi,
    hasGeminiKey,
    webLlmCached,
    activeTier,
    badgeLabel: badgeMap[activeTier],
  };
}

function resolveEffectiveTier(
  mode: AiEngineMode,
  caps: {
    hasGeminiKey: boolean;
    hasChromeAi: boolean;
    hasWebGpu: boolean;
    webLlmCached: boolean;
  }
): AiEngineTierUsed {
  if (mode === 'gemini_api') {
    return caps.hasGeminiKey ? 'gemini_api' : 'semantic';
  }
  if (mode === 'webllm') {
    return caps.hasWebGpu ? 'webllm' : 'semantic';
  }
  if (mode === 'semantic') {
    return 'semantic';
  }
  // Auto capability ladder:
  // 1. Gemini API -> 2. Chrome Built-in Gemini Nano -> 3. Cached WebLLM -> 4. Semantic Fallback
  if (caps.hasGeminiKey) return 'gemini_api';
  if (caps.hasChromeAi) return 'chrome_ai';
  if (caps.hasWebGpu && caps.webLlmCached) return 'webllm';
  return 'semantic';
}

function tokenizeWords(text: string): string[] {
  return (text.toLowerCase().match(/\b[a-z]{4,}\b/g) ?? []).filter((w) => !STOPWORDS.has(w));
}

function computeTfIdfVectors(paragraphs: string[]): {
  topKeywords: string[];
  paragraphScores: number[];
  vectors: Map<string, number>[];
} {
  const docCount = Math.max(1, paragraphs.length);
  const tokenized = paragraphs.map((p) => tokenizeWords(p));
  const df = new Map<string, number>();

  for (const tokens of tokenized) {
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  const globalTermScores = new Map<string, number>();
  const vectors: Map<string, number>[] = [];
  const paragraphScores: number[] = [];

  for (let i = 0; i < tokenized.length; i++) {
    const tokens = tokenized[i];
    const tf = new Map<string, number>();
    for (const t of tokens) {
      tf.set(t, (tf.get(t) ?? 0) + 1);
    }

    const vec = new Map<string, number>();
    let scoreSum = 0;
    const len = Math.max(1, tokens.length);

    for (const [term, count] of tf.entries()) {
      const idf = Math.log(1 + docCount / (1 + (df.get(term) ?? 1)));
      const weight = (count / len) * idf;
      vec.set(term, weight);
      scoreSum += weight;
      globalTermScores.set(term, (globalTermScores.get(term) ?? 0) + weight);
    }

    // Boost paragraphs containing analytical/causal discourse depth
    const raw = paragraphs[i];
    if (/\b(because|therefore|however|whereas|consequently|unlike|principle|key)\b/i.test(raw)) {
      scoreSum += 0.25;
    }

    vectors.push(vec);
    paragraphScores.push(scoreSum);
  }

  const topKeywords = Array.from(globalTermScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([term]) => term);

  return { topKeywords, paragraphScores, vectors };
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [term, valA] of a.entries()) {
    normA += valA * valA;
    const valB = b.get(term);
    if (valB) dot += valA * valB;
  }
  for (const valB of b.values()) {
    normB += valB * valB;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Compresses chapters > maxChars (default 9,500) by preserving opening thesis,
 * highest TF-IDF concept paragraphs (in reading order), and concluding synthesis.
 */
export function compressChapterForAiContext(chapterText: string, maxChars = 9500): string {
  const cleaned = chapterText
    .replace(/\[\[quote:[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\r\n/g, '\n')
    .trim();

  if (cleaned.length <= maxChars) return cleaned;

  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  if (paragraphs.length <= 2) {
    const half = Math.floor(maxChars * 0.65);
    const tail = Math.max(0, maxChars - half - 20);
    return `${cleaned.slice(0, half).trimEnd()}\n\n[...]\n\n${cleaned.slice(cleaned.length - tail).trimStart()}`;
  }

  const { paragraphScores } = computeTfIdfVectors(paragraphs);
  const selectedIndices = new Set<number>([0, paragraphs.length - 1]);

  let totalLen = paragraphs[0].length + paragraphs[paragraphs.length - 1].length + 12;
  const rankedMiddle = paragraphs
    .map((p, idx) => ({ idx, score: paragraphScores[idx], len: p.length }))
    .filter((item) => item.idx > 0 && item.idx < paragraphs.length - 1)
    .sort((a, b) => b.score - a.score);

  for (const item of rankedMiddle) {
    if (totalLen + item.len + 12 <= maxChars) {
      selectedIndices.add(item.idx);
      totalLen += item.len + 12;
    }
  }

  const ordered = Array.from(selectedIndices).sort((a, b) => a - b);
  const assembled = ordered.map((idx) => paragraphs[idx]).join('\n\n');
  if (assembled.length <= maxChars) return assembled;
  return assembled.slice(0, maxChars).trimEnd();
}

/**
 * Safely parses JSON from LLM output, repairing markdown fences or trailing text
 * around the outermost JSON object.
 */
export function extractJsonObjectWithRepair(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  if (!trimmed) return null;

  try {
    const direct = JSON.parse(trimmed) as unknown;
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Attempt balanced-brace recovery below
  }

  const startIdx = trimmed.indexOf('{');
  if (startIdx < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = startIdx; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          const candidate = trimmed.slice(startIdx, i + 1);
          try {
            const parsed = JSON.parse(candidate) as unknown;
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              return parsed as Record<string, unknown>;
            }
          } catch {
            return null;
          }
        }
      }
    }
  }

  return null;
}

interface RawAiQuestionShape {
  type?: string;
  cognitiveLevel?: string;
  scenarioContext?: string;
  prompt?: string;
  question?: string;
  options?: unknown;
  correctIndex?: unknown;
  items?: unknown;
  pairs?: unknown;
  explanation?: unknown;
  sourceExcerpt?: unknown;
}

export function validateAiQuizPayload(
  rawText: string,
  chapterId: string
): { quotes: string[]; quiz: QuizQuestion[] } | null {
  const parsed = extractJsonObjectWithRepair(rawText);
  if (!parsed || !Array.isArray(parsed.questions)) return null;

  const validQuestions: QuizQuestion[] = [];
  const rawQuestions = parsed.questions as RawAiQuestionShape[];

  for (let i = 0; i < Math.min(5, rawQuestions.length); i++) {
    const q = rawQuestions[i];
    if (!q || typeof q !== 'object') continue;

    const promptText = String(q.prompt ?? q.question ?? '').trim();
    const explanationText = typeof q.explanation === 'string' ? q.explanation.trim() : '';
    if (!promptText || promptText.includes('_______') || !explanationText) continue;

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

    if (q.type === 'sequence_order' && Array.isArray(q.items)) {
      const cleanItems = q.items
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim())
        .slice(0, 4);
      if (cleanItems.length >= 3 && !cleanItems.some((item) => item.includes('_______'))) {
        validQuestions.push({
          id: `${chapterId}-ai-q-${validQuestions.length + 1}`,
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

    if (q.type === 'concept_match' && Array.isArray(q.pairs)) {
      const cleanPairs = q.pairs
        .filter(
          (p): p is { left: string; right: string } =>
            Boolean(p) &&
            typeof p === 'object' &&
            typeof (p as { left?: unknown }).left === 'string' &&
            typeof (p as { right?: unknown }).right === 'string' &&
            (p as { left: string }).left.trim().length > 0 &&
            (p as { right: string }).right.trim().length > 0
        )
        .slice(0, 3)
        .map((p) => ({ left: p.left.trim(), right: p.right.trim() }));

      if (cleanPairs.length === 3) {
        validQuestions.push({
          id: `${chapterId}-ai-q-${validQuestions.length + 1}`,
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
      q.options.every(
        (o): o is string => typeof o === 'string' && o.trim().length > 0 && !o.includes('_______')
      ) &&
      typeof q.correctIndex === 'number' &&
      q.correctIndex >= 0 &&
      q.correctIndex <= 3
    ) {
      validQuestions.push({
        id: `${chapterId}-ai-q-${validQuestions.length + 1}`,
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

  if (validQuestions.length === 0) return null;

  const validQuotes = (Array.isArray(parsed.quotes) ? parsed.quotes : [])
    .filter((t): t is string => typeof t === 'string' && t.trim().length >= 25)
    .slice(0, 2)
    .map((t) => t.trim().replace(/^["“]|["”]$/g, ''));

  return { quotes: validQuotes, quiz: validQuestions };
}

function truncateClean(text: string, maxLen = 118): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trimEnd()}...`;
}

function shuffleWithCorrect<T>(correct: T, distractors: T[]): { options: T[]; correctIndex: number } {
  const pool: T[] = [correct];
  for (const d of distractors) {
    if (!pool.includes(d)) pool.push(d);
    if (pool.length === 4) break;
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return {
    options: pool,
    correctIndex: pool.indexOf(correct),
  };
}

/**
 * Tier 4 Semantic TF-IDF Concept Analyzer: extracts concept themes, scores sentences by
 * TF-IDF information density, and constructs 4 conceptual non-cloze questions.
 */
export function generateSemanticFallbackQuiz(params: {
  chapterId: string;
  chapterTitle: string;
  chapterText: string;
  otherChapterSentences?: string[];
}): { quotes: string[]; quiz: QuizQuestion[] } {
  const cleaned = params.chapterText
    .replace(/\[\[quote:[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25);

  const paragraphs = params.chapterText
    .replace(/\[\[quote:[^|\]]+\|([^\]]+)\]\]/g, '$1')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  const { topKeywords, vectors } = computeTfIdfVectors(
    sentences.length > 0 ? sentences : paragraphs
  );

  const rankedSentences = sentences
    .map((s, idx) => {
      const vec = vectors[idx] ?? new Map<string, number>();
      let tfidfSum = 0;
      for (const v of vec.values()) tfidfSum += v;
      if (/\b(because|therefore|however|whereas|must|never|principle|key)\b/i.test(s)) {
        tfidfSum += 0.3;
      }
      return { text: s, idx, score: tfidfSum, vec };
    })
    .sort((a, b) => b.score - a.score);

  const quotes = rankedSentences
    .filter((item) => item.text.length >= 50 && item.text.length <= 220)
    .slice(0, 2)
    .map((item) => item.text);

  const themeFocus = topKeywords.slice(0, 3).join(', ') || params.chapterTitle;
  const fallbackDistractors = [
    ...(params.otherChapterSentences ?? []).map((s) => truncateClean(s, 118)),
    'Prioritize immediate impulse and noise over patient long-term positioning.',
    'Isolate individual moves from their wider structural consequences.',
    'Treat temporary surface appearances as more decisive than underlying causes.',
  ];

  const quiz: QuizQuestion[] = [];
  const usedIdx = new Set<number>();

  // 1. Applied Scenario Question anchored on highest-principle/TF-IDF insight
  const principleCandidate =
    rankedSentences.find((s) =>
      /\b(must|should|never|always|key|principle|discipline|clarity|patience|strategy)\b/i.test(
        s.text
      )
    ) ?? rankedSentences[0];

  if (principleCandidate) {
    usedIdx.add(principleCandidate.idx);
    const siblingsBySimilarity = rankedSentences
      .filter((s) => s.idx !== principleCandidate.idx)
      .sort(
        (a, b) =>
          cosineSimilarity(b.vec, principleCandidate.vec) -
          cosineSimilarity(a.vec, principleCandidate.vec)
      )
      .map((s) => `Misapply the principle as an extreme rule: ${truncateClean(s.text, 82)}`);

    const correctOpt = truncateClean(principleCandidate.text, 120);
    const { options, correctIndex } = shuffleWithCorrect(correctOpt, [
      ...siblingsBySimilarity.slice(0, 2),
      ...fallbackDistractors,
    ]);
    if (options.length === 4) {
      const q1: ConceptualMcqQuestion = {
        id: `${params.chapterId}-sem-scenario`,
        type: 'scenario',
        cognitiveLevel: 'Application',
        scenarioContext: `You face a demanding decision involving ${themeFocus}. Applying the central reasoning of "${params.chapterTitle}", short-term urgency threatens to derail careful judgment.`,
        prompt: `Which course of action aligns faithfully with the chapter's underlying principle?`,
        options,
        correctIndex,
        explanation: `The chapter highlights this exact principle ("${truncateClean(principleCandidate.text, 95)}") while warning against reactive extremes.`,
        sourceExcerpt: principleCandidate.text,
      };
      quiz.push(q1);
    }
  }

  // 2. Causal / Contrast Conceptual Analysis
  const causalOrContrast =
    rankedSentences.find(
      (s) =>
        !usedIdx.has(s.idx) &&
        /\b(because|therefore|consequently|however|whereas|unlike|leads to|results in|yet)\b/i.test(
          s.text
        )
    ) ?? rankedSentences.find((s) => !usedIdx.has(s.idx));

  if (causalOrContrast) {
    usedIdx.add(causalOrContrast.idx);
    const correctOpt = truncateClean(causalOrContrast.text, 122);
    const { options, correctIndex } = shuffleWithCorrect(correctOpt, [
      'The chapter argues that ignoring long-term consequences strengthens your position automatically.',
      'According to the text, immediate tactical haste outweighs structural awareness in every case.',
      ...fallbackDistractors,
    ]);

    if (options.length === 4) {
      const q2: ConceptualMcqQuestion = {
        id: `${params.chapterId}-sem-analysis`,
        type: 'conceptual_mcq',
        cognitiveLevel: 'Analysis',
        prompt: `What core causal insight or contrast explains the reasoning in "${params.chapterTitle}"?`,
        options,
        correctIndex,
        explanation: `Grounded in the section's high-signal argument: "${causalOrContrast.text}"`,
        sourceExcerpt: causalOrContrast.text,
      };
      quiz.push(q2);
    }
  }

  // 3. Causal / Logical Sequence Order
  if (sentences.length >= 3) {
    const indices = Array.from(
      new Set([0, Math.floor(sentences.length / 2), sentences.length - 1])
    );
    const items = indices.map((i) => truncateClean(sentences[i], 88));
    if (items.length >= 3 && new Set(items).size >= 3) {
      const q3: SequenceOrderQuestion = {
        id: `${params.chapterId}-sem-sequence`,
        type: 'sequence_order',
        cognitiveLevel: 'Analysis',
        prompt: `Order the thematic progression across "${params.chapterTitle}" from opening premise to synthesis:`,
        items,
        explanation: `The argument unfolds step-by-step from the opening thesis through the central development to the concluding insight.`,
        sourceExcerpt: `${truncateClean(sentences[indices[0]], 95)} ... ${truncateClean(sentences[indices[indices.length - 1]], 95)}`,
      };
      quiz.push(q3);
    }
  }

  // 4. Semantic Concept Match (3 key ideas paired with inferred thematic roles)
  if (rankedSentences.length >= 3) {
    const selected = rankedSentences.slice(0, 3);
    const labelsUsed = new Set<string>();
    const themeRoles = [
      'Core Strategic Mechanism',
      'Psychological / Behavioral Constraint',
      'Long-Term Outcome Principle',
      'Contrast Against Common Trap',
    ];

    const pairs = selected.map((item, i) => {
      const lower = item.text.toLowerCase();
      let rightLabel = themeRoles[i % themeRoles.length];
      if (/\b(because|therefore|leads to|results in)\b/.test(lower)) {
        rightLabel = 'Cause & Second-Order Effect';
      } else if (/\b(however|whereas|unlike|yet)\b/.test(lower)) {
        rightLabel = 'Contrast Against Common Trap';
      } else if (/\b(must|should|never|always|discipline|patience)\b/.test(lower)) {
        rightLabel = 'Guiding Behavioral Rule';
      }
      if (labelsUsed.has(rightLabel)) {
        rightLabel = themeRoles.find((r) => !labelsUsed.has(r)) ?? `Concept Pillar #${i + 1}`;
      }
      labelsUsed.add(rightLabel);
      return {
        left: truncateClean(item.text, 92),
        right: rightLabel,
      };
    });

    const q4: ConceptMatchQuestion = {
      id: `${params.chapterId}-sem-match`,
      type: 'concept_match',
      cognitiveLevel: 'Comprehension',
      prompt: `Match each core passage from "${params.chapterTitle}" with the conceptual principle it illustrates:`,
      pairs,
      explanation: `These three high-density insights anchor the chapter's mental model around ${themeFocus}.`,
      sourceExcerpt: selected[0].text,
    };
    quiz.push(q4);
  }

  // Backfill up to 3 conceptual questions if chapter was ultra-short
  let backfillIdx = 0;
  while (quiz.length < 3 && sentences.length > 0) {
    const s = sentences[backfillIdx % sentences.length];
    backfillIdx++;
    const correctOpt = truncateClean(s, 118);
    const { options, correctIndex } = shuffleWithCorrect(correctOpt, [
      ...fallbackDistractors,
      `The text denies every premise connected to ${themeFocus}.`,
    ]);
    if (options.length === 4) {
      quiz.push({
        id: `${params.chapterId}-sem-concept-${backfillIdx}`,
        type: 'conceptual_mcq',
        cognitiveLevel: 'Comprehension',
        prompt: `Which thesis about ${themeFocus} is directly defended in "${params.chapterTitle}"?`,
        options,
        correctIndex,
        explanation: `Supported by the source passage: "${s}"`,
        sourceExcerpt: s,
      });
    } else {
      break;
    }
  }

  return {
    quotes,
    quiz: quiz.slice(0, 4),
  };
}

async function callGeminiStructured(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  useQuizSchema: boolean
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    GEMINI_MODEL
  )}:generateContent`;

  const generationConfig: Record<string, unknown> = {
    temperature: 0.4,
  };
  if (useQuizSchema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = GEMINI_QUIZ_RESPONSE_SCHEMA;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey.trim(),
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ parts: [{ text: userPrompt }] }],
      generationConfig,
    }),
  });

  if (!res.ok) {
    let errDetail = `status ${res.status}`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) errDetail = `${res.status}: ${errBody.error.message}`;
    } catch {
      // Ignore parse failure
    }
    throw new Error(`Gemini API failed (${errDetail})`);
  }
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
}

async function callChromeBuiltInAi(systemPrompt: string, userPrompt: string): Promise<string> {
  const lm = getChromeLanguageModel();
  if (!lm) throw new Error('Chrome Built-in Prompt API unavailable.');
  const session = await lm.create({ systemPrompt });
  try {
    return await session.prompt(userPrompt);
  } finally {
    session.destroy?.();
  }
}

async function callWebLlmWorker(
  modelId: WebLlmModelId,
  systemPrompt: string,
  userPrompt: string,
  jsonMode: boolean,
  onProgress?: (evt: AiProgressEvent) => void
): Promise<string> {
  const engine = await getOrInitWebLlmEngine(modelId, onProgress);
  const reply = await engine.chat.completions.create({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: 0.35,
    ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
  });
  return reply.choices[0]?.message?.content ?? '';
}

export async function generateConceptualQuizWithAI(params: {
  chapterId: string;
  chapterTitle: string;
  bookTitle: string;
  author: string;
  chapterText: string;
  config: GeneratorConfig;
  userId?: string;
  geminiApiKey?: string;
  otherChapterSentences?: string[];
  onProgress?: (evt: AiProgressEvent) => void;
}): Promise<AiGenerationResult> {
  const { config, userId, geminiApiKey } = params;
  const effectiveGeminiKey = resolveEffectiveGeminiKey(userId, geminiApiKey);
  const condensedText = compressChapterForAiContext(params.chapterText, 9500);
  const userPrompt = buildQuizGenerationUserPrompt({
    chapterTitle: params.chapterTitle,
    bookTitle: params.bookTitle,
    author: params.author,
    condensedText,
    questionCount: config.questionCount || 4,
  });

  const caps = await detectAiCapabilities(config, userId, geminiApiKey);

  const tryTier = async (
    tier: AiEngineTierUsed
  ): Promise<{ quotes: string[]; quiz: QuizQuestion[] } | null> => {
    if (tier === 'gemini_api' && effectiveGeminiKey) {
      const raw = await callGeminiStructured(
        effectiveGeminiKey,
        CONCEPTUAL_QUIZ_SYSTEM_PROMPT,
        userPrompt,
        true
      );
      return validateAiQuizPayload(raw, params.chapterId);
    }
    if (tier === 'chrome_ai') {
      const raw = await callChromeBuiltInAi(CONCEPTUAL_QUIZ_SYSTEM_PROMPT, userPrompt);
      return validateAiQuizPayload(raw, params.chapterId);
    }
    if (tier === 'webllm' && isWebGpuSupported()) {
      const raw = await callWebLlmWorker(
        config.webLlmModel,
        CONCEPTUAL_QUIZ_SYSTEM_PROMPT,
        userPrompt,
        true,
        params.onProgress
      );
      return validateAiQuizPayload(raw, params.chapterId);
    }
    return null;
  };

  // Ordered candidate neural tiers to attempt before falling back to TF-IDF semantic analyzer
  const candidateTiers: AiEngineTierUsed[] = [];
  if (config.mode === 'auto') {
    if (caps.hasGeminiKey) candidateTiers.push('gemini_api');
    if (caps.hasChromeAi) candidateTiers.push('chrome_ai');
    if (caps.hasWebGpu && caps.webLlmCached) candidateTiers.push('webllm');
  } else if (caps.activeTier !== 'semantic') {
    candidateTiers.push(caps.activeTier);
    // In explicit gemini_api mode, also allow falling through on 404/model errors to available local tiers
    if (caps.activeTier === 'gemini_api') {
      if (caps.hasChromeAi) candidateTiers.push('chrome_ai');
      if (caps.hasWebGpu && caps.webLlmCached) candidateTiers.push('webllm');
    }
  }

  const targetCount = config.questionCount || 4;
  let lastErrorMsg: string | undefined;
  for (const tier of candidateTiers) {
    try {
      const result = await tryTier(tier);
      if (result) {
        const validation = validateGeneratedQuiz(result.quiz, params.chapterText);
        if (validation.valid.length === 0) {
          lastErrorMsg = `Tier ${tier} failed grounding validation (${validation.rejected.length} dropped).`;
          continue;
        }

        const verifiedQuotes = result.quotes.filter(
          (quote) => computePassageMatchScore(quote, params.chapterText) >= 0.85
        );

        let finalQuiz = [...validation.valid];
        let finalQuotes = verifiedQuotes;
        let usedValidationFallback = false;

        if (validation.rejected.length > 0 || finalQuiz.length < targetCount || finalQuotes.length === 0) {
          const semantic = generateSemanticFallbackQuiz({
            chapterId: params.chapterId,
            chapterTitle: params.chapterTitle,
            chapterText: params.chapterText,
            otherChapterSentences: params.otherChapterSentences,
          });
          if (finalQuiz.length < targetCount) {
            const seenPrompts = new Set(finalQuiz.map((q) => q.prompt.toLowerCase()));
            for (const sq of semantic.quiz) {
              if (finalQuiz.length >= targetCount) break;
              if (!seenPrompts.has(sq.prompt.toLowerCase())) {
                finalQuiz.push(sq);
                seenPrompts.add(sq.prompt.toLowerCase());
              }
            }
          }
          if (finalQuotes.length === 0) {
            finalQuotes = semantic.quotes;
          }
          if (validation.rejected.length > 0) {
            usedValidationFallback = true;
            lastErrorMsg = `Verified ${validation.valid.length} AI question(s); dropped ${validation.rejected.length} ungrounded item(s) and backfilled offline.`;
          }
        }

        const usedValidation = Boolean(lastErrorMsg) || usedValidationFallback;
        publishAiFallbackNotice(usedValidation ? lastErrorMsg ?? 'Fallback engine used' : null);

        return {
          quotes: finalQuotes,
          quiz: finalQuiz.slice(0, targetCount),
          engineUsed: tier,
          usedFallback: usedValidation,
          errorMessage: lastErrorMsg,
        };
      }
      lastErrorMsg = `Tier ${tier} output could not be validated.`;
    } catch (err) {
      lastErrorMsg = err instanceof Error ? err.message : `${tier} generation failed`;
    }
  }

  const semantic = generateSemanticFallbackQuiz({
    chapterId: params.chapterId,
    chapterTitle: params.chapterTitle,
    chapterText: params.chapterText,
    otherChapterSentences: params.otherChapterSentences,
  });

  const fallbackUsed = candidateTiers.length > 0;
  publishAiFallbackNotice(
    fallbackUsed ? lastErrorMsg ?? 'Neural AI unavailable; using Standard TF-IDF Engine' : null
  );

  return {
    ...semantic,
    engineUsed: 'semantic',
    usedFallback: fallbackUsed,
    errorMessage: lastErrorMsg,
  };
}

export async function askAiTutorFollowUp(params: {
  chapterTitle: string;
  question: QuizQuestion;
  userAnswerSummary: string;
  config: GeneratorConfig;
  userId?: string;
  geminiApiKey?: string;
}): Promise<{ explanation: string; engineUsed: AiEngineTierUsed }> {
  const caps = await detectAiCapabilities(params.config, params.userId, params.geminiApiKey);
  const effectiveKey = resolveEffectiveGeminiKey(params.userId, params.geminiApiKey);
  const prompt = buildTutorFollowUpPrompt({
    chapterTitle: params.chapterTitle,
    question: params.question,
    userAnswerSummary: params.userAnswerSummary,
  });

  try {
    if (caps.activeTier === 'gemini_api' && effectiveKey) {
      const text = await callGeminiStructured(effectiveKey, AI_TUTOR_SYSTEM_PROMPT, prompt, false);
      if (text.trim()) return { explanation: text.trim(), engineUsed: 'gemini_api' };
    } else if (caps.activeTier === 'chrome_ai') {
      const text = await callChromeBuiltInAi(AI_TUTOR_SYSTEM_PROMPT, prompt);
      if (text.trim()) return { explanation: text.trim(), engineUsed: 'chrome_ai' };
    } else if (caps.activeTier === 'webllm') {
      const text = await callWebLlmWorker(
        params.config.webLlmModel,
        AI_TUTOR_SYSTEM_PROMPT,
        prompt,
        false
      );
      if (text.trim()) return { explanation: text.trim(), engineUsed: 'webllm' };
    }
  } catch {
    // Gracefully fall back to grounded chapter synthesis
  }

  const proof = params.question.sourceExcerpt
    ? ` Grounded passage: "${params.question.sourceExcerpt}".`
    : '';
  return {
    explanation: `In "${params.chapterTitle}", the core mechanism behind this challenge is: ${params.question.explanation}${proof}`,
    engineUsed: 'semantic',
  };
}

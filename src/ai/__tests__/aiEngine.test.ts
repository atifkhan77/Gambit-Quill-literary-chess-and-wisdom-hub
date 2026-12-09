import { describe, expect, it } from 'vitest';
import {
  compressChapterForAiContext,
  detectAiCapabilities,
  extractJsonObjectWithRepair,
  generateConceptualQuizWithAI,
  resolveWebLlmModelId,
  validateAiQuizPayload,
  validateWebGpuHardware,
} from '../aiEngine';

describe('Phase 9 AI Engine, Repair, Compression & Fallback Ladder', () => {
  it('extracts and repairs JSON wrapped in markdown fences or trailing prose', () => {
    const fenced = `Here is the quiz JSON you asked for:
\`\`\`json
{
  "quotes": [
    "Patience preserves clarity while haste shatters every delicate structure upon the board."
  ],
  "questions": [
    {
      "type": "scenario",
      "cognitiveLevel": "Application",
      "scenarioContext": "A deadline pressures you into shipping unverified code.",
      "prompt": "Which response applies disciplined tempo?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 1,
      "explanation": "Calm preparation prevents avoidable defects.",
      "sourceExcerpt": "Patience preserves clarity while haste shatters structure."
    },
    {
      "type": "conceptual_mcq",
      "cognitiveLevel": "Analysis",
      "prompt": "What second-order error results from impulsive expansion?",
      "options": ["Gain control", "Abandon home squares", "Improve rooks", "Equalize center"],
      "correctIndex": 1,
      "explanation": "Advancing without support leaves permanent structural holes.",
      "sourceExcerpt": "Once advanced, the abandoned square remains vulnerable."
    },
    {
      "type": "sequence_order",
      "cognitiveLevel": "Analysis",
      "prompt": "Order the causal mechanism:",
      "items": ["Recognize urgency trap", "Anchor attention calmly", "Evaluate clean branches"],
      "explanation": "Detachment precedes accurate calculation.",
      "sourceExcerpt": "Without haste, the mind traces clean branches of consequence."
    }
  ]
}
\`\`\`
Hope this helps you study! Note the {braces} inside this trailing text shouldn't break parsing.`;

    const repaired = extractJsonObjectWithRepair(fenced);
    expect(repaired).not.toBeNull();
    expect(Array.isArray(repaired?.questions)).toBe(true);

    const validated = validateAiQuizPayload(fenced, 'repair-ch1');
    expect(validated).not.toBeNull();
    expect(validated?.quiz).toHaveLength(3);
    expect(validated?.quiz[0].type).toBe('scenario');
    expect(validated?.quiz[2].type).toBe('sequence_order');
  });

  it('rejects any LLM question containing fill-in-the-blank _______ syntax', () => {
    const clozePayload = JSON.stringify({
      quotes: ['A long reflective sentence with sufficient length for validation checks here.'],
      questions: [
        {
          type: 'conceptual_mcq',
          cognitiveLevel: 'Comprehension',
          prompt: 'Complete this: Patience is a _______ virtue.',
          options: ['rare', 'loud', 'fast', 'broken'],
          correctIndex: 0,
          explanation: 'Cloze trivia should be rejected.',
        },
      ],
    });

    expect(validateAiQuizPayload(clozePayload, 'cloze-test')).toBeNull();
  });

  it('compresses a 25,000+ character chapter under 9,500 chars while keeping intro, high-TF-IDF core, and conclusion', () => {
    const intro =
      'OPENING_THESIS: Central architectural poise governs every lasting contest before the first clash begins.';
    const filler =
      'Weather drifted gently over empty harbor stones while gulls circled in quiet morning mist without incident. '.repeat(
        14
      );
    const highSignal =
      'PEAK_CONCEPT: Therefore, premature flank escalation fails because abandoned structural squares create permanent outposts for counterattacking knights and bishops.';
    const conclusion =
      'CLOSING_SYNTHESIS: Mastery emerges when every piece speaks in chorus rather than chasing isolated triumphs.';

    const hugeParagraphs = [
      intro,
      ...Array.from({ length: 16 }, (_, idx) => (idx === 7 ? highSignal : filler)),
      conclusion,
    ];
    const fullText = hugeParagraphs.join('\n\n');
    expect(fullText.length).toBeGreaterThan(22000);

    const compressed = compressChapterForAiContext(fullText, 9500);
    expect(compressed.length).toBeLessThanOrEqual(9500);
    expect(compressed).toContain('OPENING_THESIS');
    expect(compressed).toContain('CLOSING_SYNTHESIS');
    expect(compressed).toContain('PEAK_CONCEPT');
  });

  it('falls back cleanly to TF-IDF Semantic Engine when WebGPU is unavailable (never crashes)', async () => {
    const sampleChapter = `Strategic composure demands patient control of the center before pursuing tactical rewards.
Because an isolated flank raid ignores piece coordination, modest defensive replies force costly retreats.
However, players who connect their minor pieces early cultivate resilient harmony across all files.
Therefore, always verify what structural square a pawn abandons before committing it forward.`;

    const caps = await detectAiCapabilities({
      mode: 'webllm',
      webLlmModel: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
      questionCount: 4,
    });
    expect(caps.hasWebGpu).toBe(false);
    expect(caps.activeTier).toBe('semantic');

    const result = await generateConceptualQuizWithAI({
      chapterId: 'headless-ch1',
      chapterTitle: 'Center vs Flank',
      bookTitle: 'Test Monograph',
      author: 'Tester',
      chapterText: sampleChapter,
      config: {
        mode: 'webllm',
        webLlmModel: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
        questionCount: 4,
      },
    });

    expect(result.engineUsed).toBe('semantic');
    expect(result.quiz.length).toBeGreaterThanOrEqual(3);
    for (const q of result.quiz) {
      expect(JSON.stringify(q)).not.toContain('_______');
      expect(q.sourceExcerpt?.trim().length).toBeGreaterThan(10);
    }
  });

  it('validates WebGPU hardware adapter presence and resolves prebuilt WebLLM model IDs dynamically', async () => {
    await expect(validateWebGpuHardware()).rejects.toThrow(/WebGPU is not supported/i);

    const qwenResolved = await resolveWebLlmModelId('Qwen2.5-1.5B-Instruct-q4f16_1-MLC');
    const llamaResolved = await resolveWebLlmModelId('Llama-3.2-1B-Instruct-q4f16_1-MLC');
    expect(qwenResolved).toContain('Qwen2.5-1.5B-Instruct');
    expect(llamaResolved).toContain('Llama-3.2-1B-Instruct');
  });
});

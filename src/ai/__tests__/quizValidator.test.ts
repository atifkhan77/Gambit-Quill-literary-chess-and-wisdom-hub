import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  generateConceptualQuizWithAI,
  generateSemanticFallbackQuiz,
} from '../aiEngine';
import { computePassageMatchScore, validateGeneratedQuiz } from '../quizValidator';
import type { QuizQuestion } from '../../types/game';

const CHAPTER_TEXT = `Quiet preparation precedes every lasting triumph across both chess and deliberate work. Players who rush tactical attacks without securing king safety create permanent structural weaknesses on their own back rank. By contrast, patient positional maneuvering forces the opponent to defend multiple fronts simultaneously until a concrete tactic emerges cleanly. Discipline is the bridge between abstract insight and consistent execution.`;

describe('AI Quiz Validator & Grounded Fallback', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('scores verbatim and near-verbatim excerpts accurately while rejecting fabricated quotes', () => {
    expect(
      computePassageMatchScore(
        'Players who rush tactical attacks without securing king safety create permanent structural weaknesses on their own back rank.',
        CHAPTER_TEXT
      )
    ).toBeGreaterThanOrEqual(0.95);

    expect(
      computePassageMatchScore(
        'Julius Caesar crossed the Rubicon with three legions in winter.',
        CHAPTER_TEXT
      )
    ).toBeLessThan(0.3);
  });

  it('filters hallucinated, duplicate, leaky, and fill-in-the-blank questions', () => {
    const questions: QuizQuestion[] = [
      {
        id: 'valid-mcq',
        type: 'scenario',
        cognitiveLevel: 'Application',
        scenarioContext: 'You hold a slight positional edge but feel tempted to sacrifice prematurely.',
        prompt: 'What principle from the chapter should guide your next decision?',
        options: [
          'Improve piece harmony and king safety before launching a concrete strike.',
          'Sacrifice pawns blindly to create visual complexity immediately.',
          'Abandon defense completely in favor of speculative flank advances.',
          'Avoid studying the center and trade pieces indiscriminately.',
        ],
        correctIndex: 0,
        explanation: 'The chapter emphasizes securing safety and harmony before tactical strikes.',
        sourceExcerpt:
          'Quiet preparation precedes every lasting triumph across both chess and deliberate work.',
      },
      {
        id: 'hallucinated-quote',
        type: 'conceptual_mcq',
        cognitiveLevel: 'Analysis',
        prompt: 'Why did Rome fall according to the text?',
        options: ['Overextension', 'Monetary debasement', 'Winter storms', 'All of these'],
        correctIndex: 0,
        explanation: 'Mock hallucination',
        sourceExcerpt: 'Rome collapsed because trade routes froze in January.',
      },
      {
        id: 'blank-question',
        type: 'conceptual_mcq',
        cognitiveLevel: 'Comprehension',
        prompt: '_______ is the bridge between insight and execution.',
        options: ['Discipline', 'Luck', 'Speed', 'Chaos'],
        correctIndex: 0,
        explanation: 'Contains forbidden blank marker.',
        sourceExcerpt: 'Discipline is the bridge between abstract insight and consistent execution.',
      },
      {
        id: 'dup-options',
        type: 'conceptual_mcq',
        cognitiveLevel: 'Analysis',
        prompt: 'What creates back-rank weaknesses?',
        options: ['Rushing attacks', 'rushing attacks!', 'Patient prep', 'Endgame study'],
        correctIndex: 0,
        explanation: 'Has duplicate option',
        sourceExcerpt:
          'Players who rush tactical attacks without securing king safety create permanent structural weaknesses.',
      },
    ];

    const res = validateGeneratedQuiz(questions, CHAPTER_TEXT);
    expect(res.valid.map((q) => q.id)).toEqual(['valid-mcq']);
    expect(res.rejected.map((r) => r.id)).toEqual([
      'hallucinated-quote',
      'blank-question',
      'dup-options',
    ]);
    expect(res.needsFallback).toBe(true);
  });

  it('passes all TF-IDF semantic fallback questions through validateGeneratedQuiz', () => {
    const semantic = generateSemanticFallbackQuiz({
      chapterId: 'ch-test',
      chapterTitle: 'Quiet Preparation',
      chapterText: CHAPTER_TEXT,
    });

    const validation = validateGeneratedQuiz(semantic.quiz, CHAPTER_TEXT);
    expect(validation.rejected).toEqual([]);
    expect(validation.valid.length).toBe(semantic.quiz.length);
  });

  it('drops ungrounded Gemini questions and backfills via TF-IDF fallback with warning flag', async () => {
    const fakeAiPayload = {
      quotes: [
        'Discipline is the bridge between abstract insight and consistent execution.',
        'Invented quote never present anywhere in the book.',
      ],
      questions: [
        {
          type: 'scenario',
          cognitiveLevel: 'Application',
          scenarioContext: 'Applying patience under pressure.',
          prompt: 'Which choice reflects the passage guidance?',
          options: [
            'Secure king safety before pushing tactical strikes.',
            'Ignore defense completely.',
            'Play impulsively.',
            'Give away your queen.',
          ],
          correctIndex: 0,
          explanation: 'Grounded in the second sentence.',
          sourceExcerpt:
            'Players who rush tactical attacks without securing king safety create permanent structural weaknesses on their own back rank.',
        },
        {
          type: 'conceptual_mcq',
          cognitiveLevel: 'Analysis',
          prompt: 'Hallucinated question prompt',
          options: ['One', 'Two', 'Three', 'Four'],
          correctIndex: 1,
          explanation: 'Hallucinated explanation',
          sourceExcerpt: 'This passage does not exist in the chapter at all.',
        },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify(fakeAiPayload) }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const res = await generateConceptualQuizWithAI({
      chapterId: 'ch-gemini',
      chapterTitle: 'Quiet Preparation',
      bookTitle: 'Test Monograph',
      author: 'Author',
      chapterText: CHAPTER_TEXT,
      geminiApiKey: 'AIza-mock-test-key',
      config: {
        mode: 'gemini_api',
        webLlmModel: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
        questionCount: 4,
      },
    });

    expect(res.usedFallback).toBe(true);
    expect(res.errorMessage).toMatch(/dropped 1 ungrounded/i);
    expect(res.quiz.length).toBeGreaterThanOrEqual(3);
    expect(res.quotes).not.toContain('Invented quote never present anywhere in the book.');
    expect(validateGeneratedQuiz(res.quiz, CHAPTER_TEXT).rejected).toEqual([]);
  });
});

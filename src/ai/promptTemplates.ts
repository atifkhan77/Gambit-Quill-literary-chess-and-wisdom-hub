import type { QuizQuestion } from '../types/game';
import { isConceptMatchQuestion, isSequenceQuestion } from '../utils/quizScoring';

export const CONCEPTUAL_QUIZ_SYSTEM_PROMPT = `You are an expert literary philosopher and Socratic tutor for "Gambit & Quill".
Analyze the chapter's core mental models, hidden trade-offs, causal chains, and counter-intuitive arguments.

STRICT RULES:
1. NEVER ask trivial memory or fill-in-the-blank ("_______") questions (no "What word did the author use..." or "In what year...").
2. Generate exactly 4 conceptual questions in valid JSON:
   - Question 1 ("type": "scenario", "cognitiveLevel": "Application"): Invent a realistic modern or historical dilemma NOT directly copied from the text, and ask which decision best applies the chapter's core principle. Include "scenarioContext" and 4 plausible options ("correctIndex" 0-3).
   - Question 2 ("type": "conceptual_mcq", "cognitiveLevel": "Analysis"): Ask what subtle failure mode or second-order consequence occurs when someone ignores the chapter's warning or premise. Include 4 plausible options ("correctIndex" 0-3).
   - Question 3 ("type": "sequence_order", "cognitiveLevel": "Analysis"): Provide "items" as an array of 3 or 4 chronological/causal stages in the CORRECT order showing how the chapter's mechanism unfolds from initial condition to outcome.
   - Question 4 ("type": "concept_match", "cognitiveLevel": "Comprehension"): Provide "pairs" as 3 objects ({ "left": "...", "right": "..." }) matching concrete behaviors/situations from the chapter ("left") to the underlying psychological or strategic principles they illustrate ("right").
3. Write plausible distractors representing common cognitive traps (half-truths, overreactions, or opposite instincts) rather than obviously silly choices.
4. For EVERY question, include "sourceExcerpt" (exact 1-sentence quote from the chapter) and a rich 2-sentence "explanation" explaining both why the right answer works and why tempting distractors fail.
5. Also extract 2 verbatim impactful quotes (60-200 chars each) in "quotes".

Respond ONLY with strict JSON matching:
{
  "quotes": ["...", "..."],
  "questions": [...]
}`;

export const GEMINI_QUIZ_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    quotes: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: {
            type: 'STRING',
            enum: ['scenario', 'conceptual_mcq', 'sequence_order', 'concept_match'],
          },
          cognitiveLevel: {
            type: 'STRING',
            enum: ['Application', 'Analysis', 'Comprehension'],
          },
          scenarioContext: { type: 'STRING' },
          prompt: { type: 'STRING' },
          options: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
          correctIndex: { type: 'INTEGER' },
          items: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
          pairs: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                left: { type: 'STRING' },
                right: { type: 'STRING' },
              },
              required: ['left', 'right'],
            },
          },
          explanation: { type: 'STRING' },
          sourceExcerpt: { type: 'STRING' },
        },
        required: ['type', 'cognitiveLevel', 'prompt', 'explanation', 'sourceExcerpt'],
      },
    },
  },
  required: ['quotes', 'questions'],
} as const;

export function buildQuizGenerationUserPrompt(params: {
  chapterTitle: string;
  bookTitle: string;
  author: string;
  condensedText: string;
  questionCount: number;
}): string {
  return `Book: "${params.bookTitle}" by ${params.author}
Chapter: "${params.chapterTitle}"
Target Questions: ${params.questionCount}

CHAPTER EXCERPT:
${params.condensedText}

Return ONLY valid JSON with "quotes" (2 verbatim strings) and "questions" (${params.questionCount} multi-format conceptual questions covering scenario, conceptual_mcq, sequence_order, and concept_match).`;
}

export const AI_TUTOR_SYSTEM_PROMPT = `You are a concise, insightful Socratic literary tutor in "Gambit & Quill".
Explain clearly in 3 sentences why the correct reasoning holds in the chapter and what subtle cognitive trap makes the tempting alternative fail. Keep tone warm, analytical, and grounded directly in the chapter excerpt.`;

export function buildTutorFollowUpPrompt(params: {
  question: QuizQuestion;
  userAnswerSummary: string;
  chapterTitle: string;
}): string {
  const q = params.question;
  let answerKey = '';
  if (isSequenceQuestion(q)) {
    answerKey = `Correct order: ${q.items.join(' -> ')}`;
  } else if (isConceptMatchQuestion(q)) {
    answerKey = `Correct pairs: ${q.pairs.map((p) => `${p.left} = ${p.right}`).join('; ')}`;
  } else if (q.type === 'find_move') {
    answerKey = `Accepted UCI moves: ${q.acceptedUci.join(', ')}`;
  } else {
    answerKey = `Correct option: "${q.options[q.correctIndex] ?? ''}"`;
  }

  return `Chapter: "${params.chapterTitle}"
Question (${q.type ?? 'conceptual_mcq'}): ${q.prompt}
${answerKey}
Reader's attempt: ${params.userAnswerSummary}
Passage proof: "${q.sourceExcerpt ?? q.explanation}"

Write a conversational 3-sentence Socratic explanation tailored to the reader's attempt—highlighting why the correct logic holds and how to avoid the trap.`;
}

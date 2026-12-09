import { describe, expect, it } from 'vitest';
import { BOOKS } from '../../data/seedData';
import type { Book } from '../../types/game';
import {
  getAllCustomBooks,
  getCustomBooksForUser,
  needsConceptualQuizUpgrade,
  resetMemoryBookStoreForTests,
  saveCustomBookForUser,
} from '../bookStorage';
import { generateOfflineChapterAssets } from '../contentGenerator';
import {
  evaluateConceptMatch,
  evaluateSequenceOrder,
  getQuestionFormatLabel,
} from '../quizScoring';

describe('Phase 8 Conceptual Multi-Format Quiz Engine', () => {
  it('generates zero fill-in-the-blank strings across narrative, philosophical, and technical texts', () => {
    const samples = [
      {
        title: 'Of Calm Strategy',
        text: `A hurried commander reacts to shadows because fear clouds distant judgment. However, a patient strategist studies the center first so that every reserve piece joins the contest in harmony. You must guard your quiet squares before advancing on the wing. Therefore, sustained composure always outlasts noisy improvisation.`,
      },
      {
        title: 'The Copper Boiler Mystery',
        text: `Inspector Clara examined the soot along the cellar stairs because nobody else believed the room was entered. In contrast, the proprietor claimed the door stayed bolted since Monday. She tapped the hollow mahogany casing, which revealed space for a concealed operator inside. Consequently, the brass gear theory collapsed within five minutes.`,
      },
      {
        title: 'Modular State Pipelines',
        text: `Distributed caches reduce database tail latency because hot keys stay in fast memory. However, stale cache entries cause subtle bugs when invalidation lags behind writes. Engineers should keep schemas backward-compatible so that rolling deploys never break active workers. As a result, system reliability scales calmly under heavy load.`,
      },
    ];

    for (let i = 0; i < samples.length; i++) {
      const assets = generateOfflineChapterAssets(
        {
          id: `sample-${i}`,
          chapterNumber: i + 1,
          title: samples[i].title,
          content: samples[i].text,
        },
        {
          bookId: 'sample-book',
          bookTitle: 'Anthology of Mind',
          author: 'Test Author',
          otherChapterSentences: [
            'Other sections explore maritime maps drawn on durable vellum sheets.',
            'Careful historians cross-check diaries against ledger dates before publishing.',
          ],
        }
      );

      expect(assets.quiz.length).toBeGreaterThanOrEqual(3);

      const typesSeen = new Set(assets.quiz.map((q) => q.type ?? 'conceptual_mcq'));
      expect(typesSeen.has('scenario')).toBe(true);
      expect(typesSeen.has('conceptual_mcq')).toBe(true);
      expect(typesSeen.has('sequence_order')).toBe(true);

      for (const q of assets.quiz) {
        const serialized = JSON.stringify(q);
        expect(serialized).not.toContain('_______');
        expect(q.sourceExcerpt?.trim().length).toBeGreaterThan(10);
      }
    }
  });

  it('includes all 4 Phase 8 question formats in seed book 1 chapter 1 and non-empty sourceExcerpts across all books', () => {
    const book1Ch1Types = new Set(BOOKS[0].chapters[0].quiz.map((q) => q.type));
    expect(book1Ch1Types.has('scenario')).toBe(true);
    expect(book1Ch1Types.has('conceptual_mcq')).toBe(true);
    expect(book1Ch1Types.has('sequence_order')).toBe(true);
    expect(book1Ch1Types.has('concept_match')).toBe(true);

    for (const book of BOOKS) {
      for (const ch of book.chapters) {
        for (const q of ch.quiz) {
          expect(q.sourceExcerpt?.trim().length).toBeGreaterThan(15);
          expect(q.cognitiveLevel).toBeDefined();
          expect(q.prompt).not.toContain('_______');
        }
      }
    }
  });

  it('evaluates sequence_order submissions accurately for exact and partial orders', () => {
    const expected = ['Step A', 'Step B', 'Step C'];
    const exact = evaluateSequenceOrder(['Step A', 'Step B', 'Step C'], expected);
    expect(exact.isCorrect).toBe(true);
    expect(exact.exactMatches).toBe(3);
    expect(exact.slotResults).toEqual([true, true, true]);

    const partial = evaluateSequenceOrder(['Step A', 'Step C', 'Step B'], expected);
    expect(partial.isCorrect).toBe(false);
    expect(partial.exactMatches).toBe(1);
    expect(partial.slotResults).toEqual([true, false, false]);
  });

  it('evaluates concept_match pairs accurately when all pairs or partial pairs match', () => {
    const pairs = [
      { left: 'Quote 1', right: 'Principle 1' },
      { left: 'Quote 2', right: 'Principle 2' },
      { left: 'Quote 3', right: 'Principle 3' },
    ];

    const perfect = evaluateConceptMatch({ 0: 0, 1: 1, 2: 2 }, pairs);
    expect(perfect.isCorrect).toBe(true);
    expect(perfect.matchedCount).toBe(3);

    const mismatched = evaluateConceptMatch({ 0: 0, 1: 2, 2: 1 }, pairs);
    expect(mismatched.isCorrect).toBe(false);
    expect(mismatched.matchedCount).toBe(1);
    expect(mismatched.pairResults).toEqual([true, false, false]);
  });

  it('formats human-readable cognitive level & question format labels', () => {
    expect(
      getQuestionFormatLabel({
        id: '1',
        type: 'scenario',
        cognitiveLevel: 'Application',
        prompt: 'p',
        options: ['a', 'b', 'c', 'd'],
        correctIndex: 0,
        explanation: 'e',
      })
    ).toBe('Application • Case Scenario');

    expect(
      getQuestionFormatLabel({
        id: '2',
        type: 'sequence_order',
        cognitiveLevel: 'Analysis',
        prompt: 'p',
        items: ['1', '2', '3'],
        explanation: 'e',
      })
    ).toBe('Analysis • Sequence Order');
  });

  it('auto-upgrades legacy custom books with fill-in-the-blank quizzes when loaded via bookStorage', async () => {
    resetMemoryBookStoreForTests();

    const chapterContent = `True composure begins inside the quiet mind because hurried reactions always cloud strategic sight. However, patient observation reveals hidden tactical patterns across every corner of the board. You must fortify your center before launching a flank assault so that your pieces remain harmonized. Therefore, disciplined preparation consistently defeats reckless improvisation.`;

    const legacyBook: Book = {
      id: 'legacy-custom-1',
      title: 'Legacy Custom Manuscript',
      author: 'Old Importer',
      coverAccentColor: '#7c2d12',
      genre: 'Imported Edition',
      description: 'Legacy custom book with cloze quiz',
      source: 'custom',
      ownerUserId: 'guest-legacy-user',
      importedAt: 1700000000000,
      chapters: [
        {
          id: 'legacy-ch-1',
          chapterNumber: 1,
          title: 'On Steady Attention',
          content: chapterContent,
          featuredQuoteIds: ['legacy-q-1'],
          wordCount: 55,
          quiz: [
            {
              id: 'legacy-cloze-1',
              prompt: 'Complete this passage: "True composure begins inside the _______ mind."',
              question: 'Complete this passage: "True composure begins inside the _______ mind."',
              options: ['quiet', 'noisy', 'broken', 'late'],
              correctIndex: 0,
              explanation: 'Old cloze trivia question',
            },
          ],
        },
      ],
    };

    expect(needsConceptualQuizUpgrade(legacyBook)).toBe(true);
    await saveCustomBookForUser(legacyBook, 'guest-legacy-user');

    // Loading via getCustomBooksForUser auto-upgrades & persists
    const loadedForUser = await getCustomBooksForUser('guest-legacy-user');
    expect(loadedForUser).toHaveLength(1);
    const upgraded = loadedForUser[0];

    expect(upgraded.id).toBe('legacy-custom-1');
    expect(upgraded.chapters[0].id).toBe('legacy-ch-1');
    expect(upgraded.chapters[0].content).toBe(chapterContent);
    expect(needsConceptualQuizUpgrade(upgraded)).toBe(false);
    expect(upgraded.chapters[0].quiz.length).toBeGreaterThanOrEqual(3);

    const formats = new Set(upgraded.chapters[0].quiz.map((q) => q.type ?? 'conceptual_mcq'));
    expect(
      formats.has('scenario') ||
        formats.has('conceptual_mcq') ||
        formats.has('sequence_order') ||
        formats.has('concept_match')
    ).toBe(true);

    for (const q of upgraded.chapters[0].quiz) {
      expect(q.cognitiveLevel).toBeDefined();
      expect(JSON.stringify(q)).not.toContain('_______');
    }

    // Subsequent load via getAllCustomBooks returns the already-upgraded book without needing migration
    const loadedAll = await getAllCustomBooks();
    expect(loadedAll).toHaveLength(1);
    expect(needsConceptualQuizUpgrade(loadedAll[0])).toBe(false);
  });
});

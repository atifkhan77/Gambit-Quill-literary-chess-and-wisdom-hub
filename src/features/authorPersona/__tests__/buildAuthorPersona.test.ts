import { describe, expect, it } from 'vitest';
import type { Book, PersonaDialogueTrigger } from '../../../types/game';
import { stripContentMarkers } from '../../../utils/contentMarkers';
import { buildInitialPlayerStateForUser, toPublicPlayerBadge } from '../../../utils/profileUtils';
import { buildAuthorPersona } from '../buildAuthorPersona';

const SAMPLE_PROSE_BOOK: Book = {
  id: 'custom-book-1',
  title: 'The Quiet Citadel',
  author: 'Elena Vance',
  coverAccentColor: 'from-amber-700 to-stone-900',
  genre: 'Imported Edition',
  description: 'A study of patience and decisive strikes.',
  source: 'custom',
  chapters: [
    {
      id: 'ch-1',
      chapterNumber: 1,
      title: 'Chapter 1: Stillness Before the Storm',
      featuredQuoteIds: [],
      quiz: [],
      content: [
        'Observe the board with calm patience before you commit a single pawn to battle.',
        'A careless haste invites an inevitable mistake when the enemy waits in silence.',
        'When the moment arrives, strike with sharp force and seize the central squares.',
        'Seek wisdom in quiet counsel rather than rushing toward an exposed trap.',
        'Victory belongs to the mind that balances steady order with bold initiative.',
      ].join(' '),
    },
  ],
};

describe('Phase 5: Play the Author', () => {
  it('generates the exact same persona deterministically for the same book and strength', () => {
    const p1 = buildAuthorPersona(SAMPLE_PROSE_BOOK, 'tactician');
    const p2 = buildAuthorPersona(SAMPLE_PROSE_BOOK, 'tactician');
    expect(p1).toEqual(p2);
    expect(p1.id).toBe('author:custom-book-1');
    expect(p1.name).toBe('Elena Vance');
    expect(p1.bookRef).toBe('The Quiet Citadel');
    expect(p1.elo).toBe(1350);
    expect(p1.depth).toBe(2);
    expect(p1.aggression).toBeGreaterThanOrEqual(0.7);
    expect(p1.aggression).toBeLessThanOrEqual(1.4);
  });

  it('uses only verbatim sentences from the book for every dialogue trigger', () => {
    const persona = buildAuthorPersona(SAMPLE_PROSE_BOOK, 'grandmaster');
    const fullBookText = SAMPLE_PROSE_BOOK.chapters
      .map((c) => stripContentMarkers(c.content))
      .join('\n\n');

    const triggers = Object.keys(persona.dialogue) as PersonaDialogueTrigger[];
    expect(triggers).toHaveLength(9);

    for (const trigger of triggers) {
      const lines = persona.dialogue[trigger];
      expect(lines.length).toBeGreaterThanOrEqual(1);
      for (const line of lines) {
        expect(line.length).toBeLessThanOrEqual(140);
        expect(fullBookText).toContain(line);
      }
    }
  });

  it('never leaks author personas into PublicPlayerBadge for multiplayer', () => {
    const player = buildInitialPlayerStateForUser({
      id: 'u-author-test',
      email: 'a@b.com',
      username: 'Atif',
      avatarId: 'quill',
    });
    const persona = buildAuthorPersona(SAMPLE_PROSE_BOOK, 'novice');
    player.customBooks = [{ ...SAMPLE_PROSE_BOOK, authorPersona: persona }];
    player.activePersonaId = persona.id;

    const badge = toPublicPlayerBadge(player);
    expect(JSON.stringify(badge)).not.toContain('Elena Vance');
    expect(JSON.stringify(badge)).not.toContain('author:custom-book-1');
  });
});

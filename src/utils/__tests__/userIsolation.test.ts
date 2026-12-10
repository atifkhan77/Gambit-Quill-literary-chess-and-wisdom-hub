// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildInitialPlayerStateForUser,
  getUserStorageKey,
  loadUserPlayerState,
} from '../profileUtils';
import { BOOKS } from '../../data/seedData';
import type { AuthUser, Book } from '../../types/game';
import {
  deleteCustomBookForUser,
  getCustomBooksForUser,
  resetMemoryBookStoreForTests,
  saveCustomBookForUser,
} from '../bookStorage';

const USER_A: AuthUser = {
  id: 'user-a-uuid',
  email: 'alice@example.com',
  username: 'Alice',
  avatarId: 'quill',
};

const USER_B: AuthUser = {
  id: 'user-b-uuid',
  email: 'bob@example.com',
  username: 'Bob',
  avatarId: 'knight',
};

describe('Per-User Private Library & Profile Isolation', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMemoryBookStoreForTests();
  });

  it('isolates customBooks and Ink across userA and userB on the same browser', async () => {
    // 1. User A signs in (default 50 Ink), uploads a private book, and earns +25 Ink -> 75
    const stateA = buildInitialPlayerStateForUser(USER_A);
    expect(stateA.ink).toBe(50);

    const secretBook: Book = {
      id: 'book-a-secret',
      title: 'User A Secret Notes',
      author: 'Alice',
      coverAccentColor: '#7c2d12',
      genre: 'Imported Edition',
      description: 'Private monograph',
      source: 'custom',
      importedAt: Date.now(),
      chapters: [
        {
          id: 'a-ch-1',
          chapterNumber: 1,
          title: 'Private Chapter',
          content: 'Confidential strategic reflections.',
          featuredQuoteIds: [],
          quiz: [],
          wordCount: 4,
        },
      ],
    };

    await saveCustomBookForUser(secretBook, USER_A.id);
    const updatedStateA = { ...stateA, ink: stateA.ink + 25 };
    localStorage.setItem(getUserStorageKey(USER_A.id), JSON.stringify(updatedStateA));

    // 2. Sign in as User B on the same browser: User B must NOT see User A's book or Ink
    const booksForB = await getCustomBooksForUser(USER_B.id);
    const stateB = loadUserPlayerState(USER_B);

    expect(booksForB).toEqual([]);
    expect([...BOOKS, ...booksForB]).toHaveLength(BOOKS.length); // Only the built-in books
    expect(stateB.ink).toBe(50); // Default registered user Ink

    // User B cannot delete User A's book either
    await expect(deleteCustomBookForUser(secretBook.id, USER_B.id)).rejects.toThrow(
      /Permission denied/i
    );

    // 3. Sign back in as User A: private book and 75 Ink are restored intact
    const booksForA = await getCustomBooksForUser(USER_A.id);
    const reloadedStateA = loadUserPlayerState(USER_A);

    expect(booksForA).toHaveLength(1);
    expect(booksForA[0].title).toBe('User A Secret Notes');
    expect(reloadedStateA.ink).toBe(75);
  });
});

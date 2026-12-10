import { supabase } from '../lib/supabaseClient';
import type { Book, Chapter, Quote } from '../types/game';
import {
  generateOfflineChapterAssets,
  splitSentences,
  stripInlineQuoteMarkers,
} from './contentGenerator';

const DB_NAME = 'gambit_and_quill_books_v1';
const DB_VERSION = 1;
const STORE_NAME = 'custom_books';

// In-memory fallback used only in non-browser/Vitest environments lacking IndexedDB
const memoryStore = new Map<string, Book>();

export function resetMemoryBookStoreForTests() {
  memoryStore.clear();
}

function openBooksDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open custom books IndexedDB.'));
  });
}

async function readAllRawFromIndexedDb(): Promise<Book[]> {
  if (typeof indexedDB === 'undefined') {
    return Array.from(memoryStore.values());
  }
  const db = await openBooksDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();

    req.onsuccess = () => {
      const books = Array.isArray(req.result) ? (req.result as Book[]) : [];
      resolve(books);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read custom books.'));
    tx.oncomplete = () => db.close();
  });
}

async function putBookToIndexedDb(book: Book): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    memoryStore.set(book.id, book);
    return;
  }
  const db = await openBooksDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put(book);

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save custom book to IndexedDB.'));
    };
  });
}

async function deleteBookFromIndexedDb(bookId: string): Promise<void> {
  if (typeof indexedDB === 'undefined') {
    memoryStore.delete(bookId);
    return;
  }
  const db = await openBooksDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(bookId);

    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to delete custom book from IndexedDB.'));
    };
  });
}

function chapterNeedsConceptualUpgrade(ch: Chapter): boolean {
  if (!Array.isArray(ch.quiz) || ch.quiz.length === 0) return true;
  return ch.quiz.some((q) => {
    const text = q.prompt || q.question || '';
    return !q.cognitiveLevel || text.includes('_______');
  });
}

export function needsConceptualQuizUpgrade(book: Book): boolean {
  if (book.kind === 'chess') return false;
  if (!Array.isArray(book.chapters) || book.chapters.length === 0) return false;
  return book.chapters.some(chapterNeedsConceptualUpgrade);
}

export function upgradeBookConceptualQuizzes(book: Book): Book {
  if (!needsConceptualQuizUpgrade(book)) return book;

  const allBookSentences = book.chapters.flatMap((ch) => splitSentences(ch.content));

  const upgradedChapters: Chapter[] = book.chapters.map((ch) => {
    if (!chapterNeedsConceptualUpgrade(ch)) return ch;

    const cleanContent = stripInlineQuoteMarkers(ch.content);
    const otherSentences = allBookSentences
      .filter((s) => !cleanContent.includes(s))
      .slice(0, 12);

    const assets = generateOfflineChapterAssets(
      {
        id: ch.id,
        chapterNumber: ch.chapterNumber,
        title: ch.title,
        content: cleanContent,
      },
      {
        bookId: book.id,
        bookTitle: book.title,
        author: book.author,
        otherChapterSentences: otherSentences,
      }
    );

    return {
      ...ch,
      quiz: assets.quiz,
    };
  });

  return {
    ...book,
    chapters: upgradedChapters,
  };
}

async function persistUpgradedBook(book: Book, userId?: string): Promise<void> {
  await putBookToIndexedDb(book);

  if (supabase && userId && !userId.startsWith('guest-')) {
    try {
      await supabase
        .from('user_books')
        .update({ chapters: book.chapters })
        .eq('id', book.id)
        .eq('user_id', userId);
    } catch {
      // Offline resilient: local IndexedDB copy is already upgraded
    }
  }
}

/**
 * Loads all stored custom books (auto-upgrading any legacy pre-Phase-8 quizzes once).
 */
export async function getAllCustomBooks(): Promise<Book[]> {
  const allLocal = await readAllRawFromIndexedDb();
  const upgradedList: Book[] = [];

  for (const book of allLocal) {
    if (needsConceptualQuizUpgrade(book)) {
      const upgraded = upgradeBookConceptualQuizzes(book);
      await persistUpgradedBook(upgraded, upgraded.ownerUserId);
      upgradedList.push(upgraded);
    } else {
      upgradedList.push(book);
    }
  }

  return upgradedList.sort((a, b) => (a.importedAt ?? 0) - (b.importedAt ?? 0));
}

/**
 * Strictly returns ONLY custom books owned by `userId`.
 */
export async function getCustomBooksForUser(userId: string): Promise<Book[]> {
  if (!userId) return [];
  const allLocal = await readAllRawFromIndexedDb();
  const userBooksMap = new Map<string, Book>();

  for (const b of allLocal) {
    if (b.ownerUserId === userId) {
      userBooksMap.set(b.id, b);
    }
  }

  // Merge cloud books when Supabase is configured and user is authenticated
  if (supabase && !userId.startsWith('guest-')) {
    try {
      const { data, error } = await supabase
        .from('user_books')
        .select('*')
        .eq('user_id', userId);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          const cloudBook: Book = {
            id: String(row.id),
            title: String(row.title),
            author: String(row.author),
            description: String(row.description ?? ''),
            coverAccentColor: String(row.cover_accent ?? '#7c2d12'),
            genre: 'Imported Edition',
            source: 'custom',
            ownerUserId: userId,
            importedAt: row.imported_at ? Date.parse(String(row.imported_at)) : Date.now(),
            chapters: Array.isArray(row.chapters) ? (row.chapters as Chapter[]) : [],
          };
          userBooksMap.set(cloudBook.id, cloudBook);
          await putBookToIndexedDb(cloudBook);
        }
      }
    } catch {
      // Offline fallback: return local IndexedDB books for this user
    }
  }

  const finalBooks: Book[] = [];
  for (const book of userBooksMap.values()) {
    if (needsConceptualQuizUpgrade(book)) {
      const upgraded = upgradeBookConceptualQuizzes(book);
      await persistUpgradedBook(upgraded, userId);
      finalBooks.push(upgraded);
    } else {
      finalBooks.push(book);
    }
  }

  return finalBooks.sort((a, b) => (a.importedAt ?? 0) - (b.importedAt ?? 0));
}

/**
 * Reads any legacy pre-Phase-7 untagged custom books for one-time migration.
 */
export async function getLegacyUntaggedBooks(): Promise<Book[]> {
  const allLocal = await readAllRawFromIndexedDb();
  return allLocal.filter((b) => !b.ownerUserId);
}

export async function saveCustomBookForUser(
  book: Book,
  userId: string,
  quotes: Quote[] = []
): Promise<void> {
  const scopedBook: Book = {
    ...book,
    source: 'custom',
    ownerUserId: userId,
  };
  await putBookToIndexedDb(scopedBook);

  if (supabase && !userId.startsWith('guest-')) {
    try {
      await supabase.from('user_books').upsert({
        id: scopedBook.id,
        user_id: userId,
        title: scopedBook.title,
        author: scopedBook.author,
        description: scopedBook.description,
        cover_accent: scopedBook.coverAccentColor,
        chapters: scopedBook.chapters,
        imported_at: new Date(scopedBook.importedAt ?? Date.now()).toISOString(),
      });

      if (quotes.length > 0) {
        await supabase.from('user_quotes').upsert(
          quotes.map((q) => ({
            id: q.id,
            user_id: userId,
            book_id: scopedBook.id,
            chapter_id: q.chapterId ?? '',
            text: q.text,
            author: q.author,
            book_title: q.bookTitle,
            category: q.tag || 'Custom',
          }))
        );
      }
    } catch {
      // Offline resilient: local IndexedDB save already succeeded
    }
  }
}

export async function deleteCustomBookForUser(bookId: string, userId: string): Promise<void> {
  const allLocal = await readAllRawFromIndexedDb();
  const target = allLocal.find((b) => b.id === bookId);
  if (target && target.ownerUserId && target.ownerUserId !== userId) {
    throw new Error('Permission denied: cannot delete another user’s book.');
  }
  await deleteBookFromIndexedDb(bookId);

  if (supabase && !userId.startsWith('guest-')) {
    try {
      await supabase
        .from('user_books')
        .delete()
        .eq('id', bookId)
        .eq('user_id', userId);
    } catch {
      // Ignore offline cloud delete failure
    }
  }
}

export async function clearCustomBooksForUser(userId: string): Promise<void> {
  const userBooks = await getCustomBooksForUser(userId);
  for (const b of userBooks) {
    await deleteBookFromIndexedDb(b.id);
  }
}

import type { ReviewItem } from './reviewScheduler';

const DB_NAME = 'gambit_and_quill_review_v1';
const DB_VERSION = 1;
const STORE_NAME = 'review_items';

interface StoredReviewRecord extends ReviewItem {
  storageKey: string;
}

const memoryFallback = new Map<string, StoredReviewRecord>();

function makeStorageKey(userId: string, id: string): string {
  return `${userId}::${id}`;
}

function openReviewDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'storageKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open review DB'));
  });
}

function stripStorageKey(rec: StoredReviewRecord): ReviewItem {
  const { storageKey: _ignored, ...rest } = rec;
  void _ignored;
  return rest;
}

export async function getReviewItemsForUser(userId: string): Promise<ReviewItem[]> {
  try {
    const db = await openReviewDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredReviewRecord[]) ?? [];
        resolve(rows.filter((r) => r.ownerUserId === userId).map(stripStorageKey));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return Array.from(memoryFallback.values())
      .filter((r) => r.ownerUserId === userId)
      .map(stripStorageKey);
  }
}

export async function upsertReviewItem(item: ReviewItem): Promise<void> {
  const rec: StoredReviewRecord = {
    ...item,
    storageKey: makeStorageKey(item.ownerUserId, item.id),
  };
  try {
    const db = await openReviewDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    memoryFallback.set(rec.storageKey, rec);
  }
}

export async function clearReviewItemsForUser(userId: string): Promise<void> {
  for (const [k, v] of memoryFallback.entries()) {
    if (v.ownerUserId === userId) memoryFallback.delete(k);
  }
  try {
    const db = await openReviewDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredReviewRecord[]) ?? [];
        for (const r of rows) {
          if (r.ownerUserId === userId) {
            store.delete(r.storageKey);
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Memory fallback already cleared
  }
}

export function resetMemoryReviewStoreForTests(): void {
  memoryFallback.clear();
}

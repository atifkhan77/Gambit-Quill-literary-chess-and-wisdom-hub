export interface DailyFolioRecord {
  key: string; // `${userId}:${dateISO}`
  userId: string;
  dateISO: string;
  passageDone: boolean;
  puzzleResult: 'solved' | 'failed' | null;
  questionResult: 'correct' | 'wrong' | null;
  claimed: boolean;
  updatedAt: number;
}

const FOLIO_DB_NAME = 'gambit_and_quill_folio_v1';
const FOLIO_STORE_NAME = 'folio_records';
const memoryFolioStore = new Map<string, DailyFolioRecord>();

export function buildEmptyFolioRecord(userId: string, dateISO: string): DailyFolioRecord {
  return {
    key: `${userId}:${dateISO}`,
    userId,
    dateISO,
    passageDone: false,
    puzzleResult: null,
    questionResult: null,
    claimed: false,
    updatedAt: Date.now(),
  };
}

export function isFolioAttempted(record: DailyFolioRecord): boolean {
  return (
    record.passageDone &&
    record.puzzleResult !== null &&
    record.questionResult !== null
  );
}

function shiftDateISO(dateISO: string, deltaDays: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function computeFolioStreaks(
  records: DailyFolioRecord[],
  todayISO: string
): { streak: number; bestStreak: number } {
  const completedDates = new Set(
    records.filter((r) => isFolioAttempted(r)).map((r) => r.dateISO)
  );
  if (completedDates.size === 0) {
    return { streak: 0, bestStreak: 0 };
  }

  const sorted = Array.from(completedDates).sort();
  let bestStreak = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const d of sorted) {
    if (prevDate && shiftDateISO(prevDate, 1) === d) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevDate = d;
  }

  let streak = 0;
  let cursor = completedDates.has(todayISO)
    ? todayISO
    : completedDates.has(shiftDateISO(todayISO, -1))
      ? shiftDateISO(todayISO, -1)
      : null;

  while (cursor && completedDates.has(cursor)) {
    streak++;
    cursor = shiftDateISO(cursor, -1);
  }

  return { streak, bestStreak };
}

function openFolioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(FOLIO_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(FOLIO_STORE_NAME)) {
        db.createObjectStore(FOLIO_STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open folio IndexedDB'));
  });
}

export async function getFolioRecordsForUser(userId: string): Promise<DailyFolioRecord[]> {
  if (typeof indexedDB === 'undefined') {
    return Array.from(memoryFolioStore.values()).filter((r) => r.userId === userId);
  }
  try {
    const db = await openFolioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(FOLIO_STORE_NAME, 'readonly');
      const req = tx.objectStore(FOLIO_STORE_NAME).getAll();
      req.onsuccess = () => {
        const all = Array.isArray(req.result) ? (req.result as DailyFolioRecord[]) : [];
        resolve(all.filter((r) => r.userId === userId));
      };
      req.onerror = () => reject(req.error ?? new Error('Folio read failed'));
      tx.oncomplete = () => db.close();
    });
  } catch {
    return Array.from(memoryFolioStore.values()).filter((r) => r.userId === userId);
  }
}

export async function saveFolioRecord(record: DailyFolioRecord): Promise<void> {
  const stamped: DailyFolioRecord = {
    ...record,
    key: `${record.userId}:${record.dateISO}`,
    updatedAt: Date.now(),
  };
  memoryFolioStore.set(stamped.key, stamped);

  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openFolioDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FOLIO_STORE_NAME, 'readwrite');
      tx.objectStore(FOLIO_STORE_NAME).put(stamped);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Folio write failed'));
      };
    });
  } catch {
    // Fallback already stored in memoryFolioStore
  }
}

export function resetMemoryFolioStoreForTests(): void {
  memoryFolioStore.clear();
}

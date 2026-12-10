import { TACTICS_PUZZLES } from '../../data/puzzlesData';
import type { TacticsPuzzle } from '../../types/game';

let cachedPack: TacticsPuzzle[] | null = null;
let inflightLoad: Promise<TacticsPuzzle[]> | null = null;

/**
 * Lazily fetches `public/puzzles/pack-v1.json` (runtime-cached by Workbox)
 * and falls back to the built-in `TACTICS_PUZZLES` when offline before first fetch.
 */
export async function loadPuzzlePack(): Promise<TacticsPuzzle[]> {
  if (cachedPack) return cachedPack;
  if (inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    try {
      const baseUrl = import.meta.env?.BASE_URL ?? '/';
      const url = `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}puzzles/pack-v1.json`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Puzzle pack HTTP ${res.status}`);
      const parsed = (await res.json()) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedPack = parsed as TacticsPuzzle[];
        return cachedPack;
      }
    } catch {
      // Fallback to starter seed puzzles
    }
    cachedPack = TACTICS_PUZZLES;
    return cachedPack;
  })();

  try {
    return await inflightLoad;
  } finally {
    inflightLoad = null;
  }
}

export function resetPuzzlePackCacheForTests(): void {
  cachedPack = null;
  inflightLoad = null;
}

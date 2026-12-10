import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Chess, type Square } from 'chess.js';
import type { TacticsPuzzle } from '../src/types/game';

export interface LichessPuzzleCsvRow {
  puzzleId: string;
  fen: string;
  moves: string[];
  rating: number;
  popularity: number;
  themes: string[];
}

/**
 * Parses a single Lichess puzzle CSV line (PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,...).
 */
export function parseLichessPuzzleCsvLine(line: string): LichessPuzzleCsvRow | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('PuzzleId,')) return null;
  const cols = trimmed.split(',');
  if (cols.length < 8) return null;

  const puzzleId = cols[0].trim();
  const fen = cols[1].trim();
  const moves = cols[2].trim().split(/\s+/).filter(Boolean);
  const rating = Number(cols[3]);
  const popularity = Number(cols[5]);
  const themes = cols[7].trim().split(/\s+/).filter(Boolean);

  if (!puzzleId || !fen || moves.length < 2 || !Number.isFinite(rating) || !Number.isFinite(popularity)) {
    return null;
  }
  return { puzzleId, fen, moves, rating, popularity, themes };
}

/**
 * Converts a Lichess CSV row into TacticsPuzzle by applying the opponent's opening move
 * (`moves[0]`) to the starting FEN and preserving `moves.slice(1)` as `solutionUci`.
 */
export function convertLichessRowToPuzzle(row: LichessPuzzleCsvRow): TacticsPuzzle | null {
  if (row.rating < 800 || row.rating > 2000 || row.popularity < 80) {
    return null;
  }

  try {
    const chess = new Chess(row.fen);
    const opp = row.moves[0];
    const oppMove = chess.move({
      from: opp.slice(0, 2) as Square,
      to: opp.slice(2, 4) as Square,
      promotion: opp.length > 4 ? opp[4] : undefined,
    });
    if (!oppMove) return null;

    const playerFen = chess.fen();
    const solutionUci = row.moves.slice(1);
    if (solutionUci.length === 0) return null;

    // Verify full solution sequence is legal
    for (const uci of solutionUci) {
      const m = chess.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      if (!m) return null;
    }

    const primaryTheme = row.themes[0] ?? 'Tactic';
    const label = primaryTheme
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/^./, (c) => c.toUpperCase());

    return {
      id: `lichess:${row.puzzleId}`,
      title: `${label} Challenge`,
      theme: label,
      themes: row.themes,
      fen: playerFen,
      solutionUci,
      rating: Math.round(row.rating),
      rewardInk: 5,
      explanation: `Find the strongest tactical sequence (${label}) rated ${Math.round(row.rating)}.`,
    };
  } catch {
    return null;
  }
}

export function buildBalancedPuzzlePack(csvText: string, targetCount = 730): TacticsPuzzle[] {
  const buckets = new Map<string, TacticsPuzzle[]>();
  const lines = csvText.split(/\r?\n/);

  for (const line of lines) {
    const row = parseLichessPuzzleCsvLine(line);
    if (!row) continue;
    const puzzle = convertLichessRowToPuzzle(row);
    if (!puzzle) continue;

    const key = puzzle.theme;
    const list = buckets.get(key) ?? [];
    if (list.length < Math.ceil(targetCount / 6)) {
      list.push(puzzle);
      buckets.set(key, list);
    }
    if (buckets.size >= 12) {
      const total = Array.from(buckets.values()).reduce((s, arr) => s + arr.length, 0);
      if (total >= targetCount * 1.5) break;
    }
  }

  const selected: TacticsPuzzle[] = [];
  const keys = Array.from(buckets.keys());
  let idx = 0;
  while (selected.length < targetCount && keys.length > 0) {
    let added = false;
    for (const k of keys) {
      const list = buckets.get(k);
      if (list && idx < list.length) {
        selected.push(list[idx]);
        added = true;
        if (selected.length >= targetCount) break;
      }
    }
    if (!added) break;
    idx++;
  }

  return selected;
}

const isCli =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, '/').endsWith('build-puzzle-pack.ts');

if (isCli) {
  const inputPath = resolve(process.cwd(), process.argv[2] ?? 'lichess_db_puzzle.csv');
  const outPath = resolve(process.cwd(), 'public/puzzles/pack-v1.json');
  const csv = readFileSync(inputPath, 'utf-8');
  const pack = buildBalancedPuzzlePack(csv, 730);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(pack, null, 2) + '\n', 'utf-8');
  console.log(`Wrote ${pack.length} puzzles to ${outPath}`);
}

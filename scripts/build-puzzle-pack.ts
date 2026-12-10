import { closeSync, createReadStream, mkdirSync, openSync, readSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import * as zlib from 'node:zlib';
import { Chess, type Square } from 'chess.js';
import type { TacticsPuzzle } from '../src/types/game';
import { TACTICS_PUZZLES } from '../src/data/puzzlesData';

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
/**
 * Lichess lists themes alphabetically, so themes[0] is usually a generic tag
 * ("advantage", "crushing", "endgame"). Pick the most descriptive tactical motif instead.
 */
const MOTIF_PRIORITY = [
  'smotheredMate', 'backRankMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'doubleBishopMate',
  'hookMate', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5',
  'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'xRayAttack',
  'deflection', 'attraction', 'interference', 'clearance', 'capturingDefender', 'intermezzo',
  'sacrifice', 'quietMove', 'zugzwang', 'trappedPiece', 'hangingPiece',
  'promotion', 'underPromotion', 'advancedPawn', 'enPassant', 'castling',
  'kingsideAttack', 'queensideAttack', 'exposedKing', 'defensiveMove',
  'rookEndgame', 'queenEndgame', 'bishopEndgame', 'knightEndgame', 'pawnEndgame', 'queenRookEndgame',
  'endgame', 'middlegame', 'opening',
];

export function pickPrimaryTheme(themes: string[]): string {
  for (const motif of MOTIF_PRIORITY) {
    if (themes.includes(motif)) return motif;
  }
  return themes[0] ?? 'tactic';
}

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

    const primaryTheme = pickPrimaryTheme(row.themes);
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

/**
 * Incremental, memory-bounded pack builder. Feed it CSV lines one at a time;
 * `add` returns true once enough puzzles are collected and reading can stop.
 */
export function createPuzzlePackBuilder(targetCount = 730) {
  const perThemeCap = Math.ceil(targetCount / 6);
  const buckets = new Map<string, TacticsPuzzle[]>();
  let total = 0;

  return {
    add(line: string): boolean {
      const row = parseLichessPuzzleCsvLine(line);
      if (!row) return false;
      const puzzle = convertLichessRowToPuzzle(row);
      if (!puzzle) return false;

      const list = buckets.get(puzzle.theme) ?? [];
      if (list.length < perThemeCap) {
        list.push(puzzle);
        buckets.set(puzzle.theme, list);
        total++;
      }
      return buckets.size >= 12 && total >= targetCount * 1.5;
    },

    /** Round-robin across themes so the pack stays balanced. */
    finish(): TacticsPuzzle[] {
      const selected: TacticsPuzzle[] = [];
      const lists = Array.from(buckets.values());
      for (let idx = 0; selected.length < targetCount; idx++) {
        let added = false;
        for (const list of lists) {
          if (idx < list.length) {
            selected.push(list[idx]);
            added = true;
            if (selected.length >= targetCount) break;
          }
        }
        if (!added) break;
      }
      return selected;
    },
  };
}

/** Synchronous helper kept for tests and small inputs. */
export function buildBalancedPuzzlePack(csvText: string, targetCount = 730): TacticsPuzzle[] {
  const builder = createPuzzlePackBuilder(targetCount);
  for (const line of csvText.split(/\r?\n/)) {
    if (builder.add(line)) break;
  }
  return builder.finish();
}

/**
 * Built-in puzzles always stay in the pack: chapter challenges, review items
 * and older saves reference their `pz-*` ids.
 */
export function withBuiltInPuzzles(pack: TacticsPuzzle[]): TacticsPuzzle[] {
  const ids = new Set(TACTICS_PUZZLES.map((p) => p.id));
  return [...TACTICS_PUZZLES, ...pack.filter((p) => !ids.has(p.id))];
}

function findZstdDataOffset(inputPath: string): number {
  const fd = openSync(inputPath, 'r');
  try {
    const hdr = Buffer.alloc(8);
    let offset = 0;
    while (readSync(fd, hdr, 0, 8, offset) === 8) {
      const magic = hdr.readUInt32LE(0);
      if (magic >= 0x184d2a50 && magic <= 0x184d2a5f) {
        offset += 8 + hdr.readUInt32LE(4);
      } else {
        break;
      }
    }
    return offset;
  } finally {
    closeSync(fd);
  }
}

/** Streams a .csv or .csv.zst file line by line without loading it into memory. */
export async function buildPuzzlePackFromFile(inputPath: string, targetCount = 730): Promise<TacticsPuzzle[]> {
  const start = inputPath.endsWith('.zst') ? findZstdDataOffset(inputPath) : 0;
  const fileStream = createReadStream(inputPath, { start });
  let source: NodeJS.ReadableStream = fileStream;

  if (inputPath.endsWith('.zst')) {
    const createZstd = (zlib as unknown as { createZstdDecompress?: () => NodeJS.ReadWriteStream })
      .createZstdDecompress;
    if (typeof createZstd !== 'function') {
      throw new Error(
        `This Node.js version (${process.version}) cannot read .zst files. ` +
          'Use Node 22.15+ / 23.8+, or decompress the file first and pass the .csv.'
      );
    }
    source = fileStream.pipe(createZstd());
  }

  const builder = createPuzzlePackBuilder(targetCount);
  const rl = createInterface({ input: source, crlfDelay: Infinity });
  let lines = 0;
  for await (const line of rl) {
    lines++;
    if (builder.add(line)) break;
  }
  rl.close();
  fileStream.destroy();
  console.log(`Scanned ${lines.toLocaleString()} CSV lines.`);
  return builder.finish();
}

const isCli =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, '/').endsWith('build-puzzle-pack.ts');

if (isCli) {
  const inputPath = resolve(process.cwd(), process.argv[2] ?? 'lichess_db_puzzle.csv.zst');
  const targetCount = Number(process.argv[3] ?? 730);
  const outPath = resolve(process.cwd(), 'public/puzzles/pack-v1.json');

  buildPuzzlePackFromFile(inputPath, targetCount)
    .then((lichessPuzzles) => {
      if (lichessPuzzles.length < 60) {
        throw new Error(`Only ${lichessPuzzles.length} usable puzzles found; expected at least 60.`);
      }
      const pack = withBuiltInPuzzles(lichessPuzzles);
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileSync(outPath, JSON.stringify(pack) + '\n', 'utf-8');
      const themes = new Set(lichessPuzzles.map((p) => p.theme));
      console.log(
        `Wrote ${pack.length} puzzles (${lichessPuzzles.length} Lichess + ${TACTICS_PUZZLES.length} built-in, ` +
          `${themes.size} themes) to ${outPath}`
      );
    })
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    });
}

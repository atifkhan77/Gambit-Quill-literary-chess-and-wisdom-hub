import { Chess } from 'chess.js';
import { LITERARY_PERSONAS } from '../data/personasData';
import type { ChapterGame } from '../types/game';
import {
  countWords,
  MAX_BOOK_FILE_BYTES,
  MAX_CHAPTERS_PER_BOOK,
  type ParsedRawBook,
  type ParsedRawChapter,
} from './bookParser';
import { detectActiveOpening } from './chessAI';

function splitMultiGamePgn(rawText: string): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) return [];

  const chunks = normalized.split(/(?=^\[Event\s+")/m).map((c) => c.trim()).filter(Boolean);
  return chunks.length > 0 ? chunks : [normalized];
}

function parsePgnHeaders(pgnChunk: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const re = /^\[([A-Za-z0-9_]+)\s+"([^"]*)"\]/gm;
  let match: RegExpExecArray | null;
  while ((match = re.exec(pgnChunk)) !== null) {
    headers[match[1]] = match[2].trim();
  }
  return headers;
}

function normalizeResultTag(raw: string | undefined): ChapterGame['result'] {
  if (raw === '1-0' || raw === '0-1' || raw === '1/2-1/2') return raw;
  return '*';
}

/**
 * Extracts `{...}` annotations paired with the ply number immediately preceding them.
 */
function extractInlinePlyComments(
  pgnChunk: string,
  totalPlies: number
): Array<{ ply: number; text: string }> {
  const body = pgnChunk.replace(/^\[[^\]]+\]\s*$/gm, '').trim();
  const entries: Array<{ ply: number; text: string }> = [];

  let currentPly = 0;
  let parenDepth = 0;
  let i = 0;

  while (i < body.length) {
    const ch = body[i];

    if (ch === '{') {
      const end = body.indexOf('}', i + 1);
      if (end === -1) break;
      if (parenDepth === 0) {
        const comment = body.slice(i + 1, end).replace(/\s+/g, ' ').trim();
        if (comment) {
          entries.push({ ply: Math.min(currentPly, totalPlies), text: comment });
        }
      }
      i = end + 1;
      continue;
    }

    if (ch === '(') {
      parenDepth++;
      i++;
      continue;
    }
    if (ch === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      i++;
      continue;
    }

    if (parenDepth === 0 && !/\s/.test(ch)) {
      let end = i;
      while (end < body.length && !/[\s{}()]/.test(body[end])) {
        end++;
      }
      const token = body.slice(i, end);
      i = end;

      // Ignore move numbers (1., 12...), NAGs ($1), and result tokens
      if (
        /^\d+\.+$/.test(token) ||
        /^\$\d+$/.test(token) ||
        token === '1-0' ||
        token === '0-1' ||
        token === '1/2-1/2' ||
        token === '*'
      ) {
        continue;
      }
      currentPly++;
      continue;
    }

    i++;
  }

  return entries;
}

function buildChessChapterContent(
  chess: Chess,
  game: ChapterGame,
  rawChunk: string
): string {
  const history = chess.history({ verbose: true });
  const totalPlies = history.length;
  const comments = extractInlinePlyComments(rawChunk, totalPlies);

  if (comments.length > 0) {
    const blocks: string[] = [];
    for (const c of comments) {
      blocks.push(c.text);
      blocks.push(`[[board:ply=${c.ply}]]`);
    }
    if (comments[comments.length - 1].ply < totalPlies) {
      blocks.push(`[[board:ply=${totalPlies}]]`);
    }
    return blocks.join('\n\n');
  }

  // Neutral deterministic summary when no PGN comments exist
  const uciHistory = history.map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
  let openingLabel = '';
  for (const persona of LITERARY_PERSONAS) {
    const matched = detectActiveOpening(uciHistory, persona);
    if (matched) {
      openingLabel = `${matched.name} (${matched.eco})`;
      break;
    }
  }

  const moveCount = Math.ceil(totalPlies / 2);
  const openingSentence = openingLabel
    ? `Opening lines follow ${openingLabel}.`
    : 'No named opening line matched the early sequence.';
  const resultDesc =
    game.result === '1-0'
      ? `${game.white} prevailed (1-0).`
      : game.result === '0-1'
        ? `${game.black} prevailed (0-1).`
        : game.result === '1/2-1/2'
          ? 'The contest concluded in a draw (1/2-1/2).'
          : 'The recorded score ends without a formal result.';

  const blocks: string[] = [
    `${game.white} faced ${game.black}${game.event ? ` at ${game.event}` : ''}${game.date ? ` (${game.date.slice(0, 4)})` : ''} across ${moveCount} moves (${totalPlies} plies). ${openingSentence} ${resultDesc}`,
  ];

  const boardPlies = new Set<number>();
  if (totalPlies >= 10) boardPlies.add(10);
  if (totalPlies >= 4) boardPlies.add(Math.floor(totalPlies / 2));
  if (totalPlies > 0) boardPlies.add(totalPlies);

  for (const ply of Array.from(boardPlies).sort((a, b) => a - b)) {
    blocks.push(`[[board:ply=${ply}]]`);
  }

  return blocks.join('\n\n');
}

export function parsePgnTextToBook(
  rawText: string,
  filename: string
): ParsedRawBook {
  const chunks = splitMultiGamePgn(rawText);
  if (chunks.length === 0) {
    throw new Error('Could not find any PGN game data in this file.');
  }

  const baseId = `custom-${Date.now()}`;
  const chapters: ParsedRawChapter[] = [];
  let skipped = 0;

  for (let i = 0; i < chunks.length && chapters.length < MAX_CHAPTERS_PER_BOOK; i++) {
    const chunk = chunks[i];
    const chess = new Chess();
    try {
      chess.loadPgn(chunk);
    } catch {
      skipped++;
      continue;
    }

    if (chess.history().length === 0) {
      skipped++;
      continue;
    }

    const headers = parsePgnHeaders(chunk);
    const white = headers.White && headers.White !== '?' ? headers.White : 'White';
    const black = headers.Black && headers.Black !== '?' ? headers.Black : 'Black';
    const event = headers.Event && headers.Event !== '?' ? headers.Event : undefined;
    const date = headers.Date && !headers.Date.startsWith('?') ? headers.Date : undefined;
    const result = normalizeResultTag(headers.Result);

    const year = date ? date.slice(0, 4) : '';
    const titleSuffix = [event, year].filter(Boolean).join(' ');
    const title = titleSuffix ? `${white} – ${black}, ${titleSuffix}` : `${white} – ${black}`;

    const game: ChapterGame = {
      pgn: chunk,
      white,
      black,
      event,
      date,
      result,
    };

    const content = buildChessChapterContent(chess, game, chunk);
    chapters.push({
      id: `${baseId}-pgn-${chapters.length + 1}`,
      title,
      content,
      wordCount: countWords(content),
      game,
    });
  }

  if (chapters.length === 0) {
    throw new Error('No valid chess games could be loaded from this PGN file.');
  }

  const totalWords = chapters.reduce((sum, ch) => sum + ch.wordCount, 0);
  const cleanTitle = filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Chess Collection';
  const totalCount = chunks.length;
  const importSummary =
    skipped > 0
      ? `Imported ${chapters.length} of ${totalCount} games (${skipped} invalid)`
      : `Imported ${chapters.length} ${chapters.length === 1 ? 'game' : 'games'}`;

  return {
    title: cleanTitle,
    author: chapters.length === 1 ? `${chapters[0].game?.white ?? 'Master'} vs. ${chapters[0].game?.black ?? 'Opponent'}` : 'PGN Collection',
    description: `${importSummary}.`,
    kind: 'chess',
    importSummary,
    chapters,
    totalWords,
  };
}

export async function parsePgnFile(
  file: File,
  onProgress?: (status: string) => void
): Promise<ParsedRawBook> {
  if (file.size > MAX_BOOK_FILE_BYTES) {
    throw new Error('File exceeds the 50 MB upload limit.');
  }
  onProgress?.('Parsing PGN games...');
  const rawText = await file.text();
  return parsePgnTextToBook(rawText, file.name);
}

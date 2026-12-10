import type { BoardTheme, Quote, ReaderPaperTheme } from '../../types/game';

export const QUOTE_CARD_WIDTH = 1080;
export const QUOTE_CARD_HEIGHT = 1350;

export interface QuoteCardLayout {
  fontSizePx: number;
  lineHeightPx: number;
  lines: string[];
  totalHeightPx: number;
}

const PAPER_PALETTE: Record<
  ReaderPaperTheme,
  { bg: string; text: string; muted: string; cardBorder: string }
> = {
  light: {
    bg: '#fffcf5',
    text: '#1c1917',
    muted: '#57534e',
    cardBorder: '#e7e5e4',
  },
  sepia: {
    bg: '#f8f0df',
    text: '#33271e',
    muted: '#74604d',
    cardBorder: '#dfd0b3',
  },
  dark: {
    bg: '#1c1917',
    text: '#f5f5f4',
    muted: '#a8a29e',
    cardBorder: '#44403c',
  },
};

function wrapWordsBalanced(
  text: string,
  maxCharsPerLine: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Pure layout solver for 1080x1350 quote cards:
 * auto-sizes font from 64px down to 28px so even long quotes fit without overflow.
 */
export function computeQuoteCardLayout(
  text: string,
  maxWidthPx = 840,
  maxHeightPx = 760
): QuoteCardLayout {
  const quoted = `“${text.trim()}”`;
  for (let fontSizePx = 64; fontSizePx >= 28; fontSizePx -= 4) {
    // Average serif char width ~0.52 * fontSize
    const approxCharsPerLine = Math.max(18, Math.floor(maxWidthPx / (fontSizePx * 0.52)));
    const lines = wrapWordsBalanced(quoted, approxCharsPerLine);
    const lineHeightPx = Math.round(fontSizePx * 1.38);
    const totalHeightPx = lines.length * lineHeightPx;
    if (totalHeightPx <= maxHeightPx) {
      return { fontSizePx, lineHeightPx, lines, totalHeightPx };
    }
  }

  const fontSizePx = 28;
  const approxCharsPerLine = Math.max(18, Math.floor(maxWidthPx / (fontSizePx * 0.52)));
  const lines = wrapWordsBalanced(quoted, approxCharsPerLine);
  const lineHeightPx = Math.round(fontSizePx * 1.38);
  return {
    fontSizePx,
    lineHeightPx,
    lines,
    totalHeightPx: lines.length * lineHeightPx,
  };
}

export async function renderQuoteCardPng(params: {
  quote: Pick<Quote, 'text' | 'author' | 'bookTitle' | 'tag'>;
  boardTheme: BoardTheme;
  paperTheme: ReaderPaperTheme;
}): Promise<Blob> {
  const { quote, boardTheme, paperTheme } = params;
  const palette = PAPER_PALETTE[paperTheme];

  const canvas = document.createElement('canvas');
  canvas.width = QUOTE_CARD_WIDTH;
  canvas.height = QUOTE_CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, QUOTE_CARD_WIDTH, QUOTE_CARD_HEIGHT);

  // Decorative top/bottom board-theme accent stripes
  ctx.fillStyle = boardTheme.darkSquare;
  ctx.fillRect(0, 0, QUOTE_CARD_WIDTH, 28);
  ctx.fillStyle = boardTheme.lightSquare;
  ctx.fillRect(0, QUOTE_CARD_HEIGHT - 28, QUOTE_CARD_WIDTH, 28);

  // Inner frame
  ctx.strokeStyle = boardTheme.borderColor;
  ctx.lineWidth = 4;
  ctx.strokeRect(56, 72, QUOTE_CARD_WIDTH - 112, QUOTE_CARD_HEIGHT - 144);

  // Category tag pill
  ctx.fillStyle = boardTheme.darkSquare;
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(quote.tag.toUpperCase(), QUOTE_CARD_WIDTH / 2, 168);

  // Quote body
  const layout = computeQuoteCardLayout(quote.text, 840, 740);
  ctx.fillStyle = palette.text;
  ctx.font = `italic ${layout.fontSizePx}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = 'center';

  const centerBlockTop =
    240 + Math.max(0, Math.round((740 - layout.totalHeightPx) / 2)) + layout.fontSizePx;
  layout.lines.forEach((line, idx) => {
    ctx.fillText(line, QUOTE_CARD_WIDTH / 2, centerBlockTop + idx * layout.lineHeightPx);
  });

  // Attribution
  ctx.fillStyle = palette.text;
  ctx.font = '700 34px Georgia, "Times New Roman", serif';
  ctx.fillText(`— ${quote.author}`, QUOTE_CARD_WIDTH / 2, 1085);

  ctx.fillStyle = palette.muted;
  ctx.font = 'italic 26px Georgia, "Times New Roman", serif';
  ctx.fillText(quote.bookTitle, QUOTE_CARD_WIDTH / 2, 1135);

  // Wordmark
  ctx.fillStyle = palette.muted;
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('GAMBIT & QUILL', QUOTE_CARD_WIDTH / 2, 1230);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode quote card PNG'));
    }, 'image/png');
  });
}

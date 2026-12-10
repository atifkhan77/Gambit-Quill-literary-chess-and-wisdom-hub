import type { Chapter, ChapterGame } from '../types/game';
import { stripContentMarkers } from './contentMarkers';
import { countPliesInPgn } from './profileUtils';

export const MAX_BOOK_FILE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_CHAPTERS_PER_BOOK = 80;
export const MIN_INK_WORD_COUNT = 150;
export const MIN_CHESS_CHAPTER_PLIES = 20;

export function isChapterEligibleForInk(
  chapter?: Pick<Chapter, 'content' | 'wordCount' | 'game' | 'quiz'>
): boolean {
  if (!chapter) return true;
  if (chapter.game) {
    const plies = countPliesInPgn(chapter.game.pgn);
    const hasFindMove = Boolean(chapter.quiz?.some((q) => q.type === 'find_move'));
    return plies >= MIN_CHESS_CHAPTER_PLIES && hasFindMove;
  }
  const wc = chapter.wordCount ?? countWords(chapter.content);
  return wc >= MIN_INK_WORD_COUNT;
}

export interface ParsedRawChapter {
  id: string;
  title: string;
  content: string;
  wordCount: number;
  game?: ChapterGame;
}

export interface ParsedRawBook {
  title: string;
  author: string;
  description: string;
  kind?: 'prose' | 'chess';
  importSummary?: string;
  chapters: ParsedRawChapter[];
  totalWords: number;
}

export type SupportedBookFormat = 'txt' | 'epub' | 'pdf' | 'docx' | 'pgn';

export function countWords(text: string): number {
  const cleaned = stripContentMarkers(text);
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function stripFileExtension(filename: string): string {
  return filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Untitled Book';
}

function normalizeParagraphs(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t]*\n[ \t]*/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

function enforceChapterCap(chapters: ParsedRawChapter[]): ParsedRawChapter[] {
  if (chapters.length <= MAX_CHAPTERS_PER_BOOK) return chapters;
  const kept = chapters.slice(0, MAX_CHAPTERS_PER_BOOK - 1);
  const overflow = chapters.slice(MAX_CHAPTERS_PER_BOOK - 1);
  const mergedContent = overflow.map((c) => `${c.title}\n\n${c.content}`).join('\n\n');
  const lastFirst = overflow[0];
  kept.push({
    id: lastFirst.id,
    title: `${lastFirst.title} (Combined Remainder)`,
    content: mergedContent,
    wordCount: countWords(mergedContent),
  });
  return kept;
}

function chunkByParagraphs(rawText: string, baseId: string): ParsedRawChapter[] {
  const normalized = normalizeParagraphs(rawText);
  if (!normalized) return [];

  const paragraphs = normalized.split('\n\n');
  const chapters: ParsedRawChapter[] = [];
  let buffer: string[] = [];
  let currentWords = 0;

  for (const para of paragraphs) {
    const pw = countWords(para);
    buffer.push(para);
    currentWords += pw;

    // Target chunks of ~1,500 words cleanly on paragraph boundaries
    if (currentWords >= 1500) {
      const content = buffer.join('\n\n');
      const idx = chapters.length + 1;
      chapters.push({
        id: `${baseId}-sec-${idx}`,
        title: `Section ${idx}`,
        content,
        wordCount: countWords(content),
      });
      buffer = [];
      currentWords = 0;
    }
  }

  if (buffer.length > 0) {
    const content = buffer.join('\n\n');
    const idx = chapters.length + 1;
    chapters.push({
      id: `${baseId}-sec-${idx}`,
      title: `Section ${idx}`,
      content,
      wordCount: countWords(content),
    });
  }

  return enforceChapterCap(chapters);
}

function cleanHeadingTitle(headingLine: string): string {
  return headingLine.replace(/^#{1,6}\s+/, '').trim();
}

function splitRawTextIntoBook(
  rawInput: string,
  fileName: string,
  sourceLabel: string,
  metadataOverrides?: { title?: string; author?: string }
): ParsedRawBook {
  const rawText = rawInput.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = rawText.split('\n');
  const baseId = `custom-${Date.now()}`;

  // Infer title from metadata, first non-chapter H1 heading, or filename
  let inferredTitle = metadataOverrides?.title?.trim() || stripFileExtension(fileName);
  if (!metadataOverrides?.title?.trim()) {
    const firstHeadingLine = lines.slice(0, 15).find((l) => /^#\s+.+/.test(l.trim()));
    if (firstHeadingLine) {
      const candidateTitle = cleanHeadingTitle(firstHeadingLine);
      if (!/^(?:chapter|part)\s+[0-9ivxlcdm]+/i.test(candidateTitle)) {
        inferredTitle = candidateTitle;
      }
    }
  }

  // Infer author from metadata or "By <Author>" within first 15 lines
  let inferredAuthor = metadataOverrides?.author?.trim() || 'Unknown Author';
  if (!metadataOverrides?.author?.trim()) {
    for (const line of lines.slice(0, 15)) {
      const trimmed = line.trim().replace(/^[*_#>\s]+|[*_\s]+$/g, '');
      const byMatch = trimmed.match(/^(?:by|author:)\s+(.{2,60})$/i);
      if (byMatch) {
        inferredAuthor = byMatch[1].trim();
        break;
      }
    }
  }

  const headingRegexGlobal =
    /^(?:#{1,2}\s+|CHAPTER\s+[0-9IVXLCDM]+|Chapter\s+[0-9IVXLCDM]+|PART\s+[0-9IVXLCDM]+).*$/gim;
  const matches = Array.from(rawText.matchAll(headingRegexGlobal));

  let chapters: ParsedRawChapter[] = [];

  if (matches.length >= 2) {
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const start = (m.index ?? 0) + m[0].length;
      const end =
        i + 1 < matches.length ? (matches[i + 1].index ?? rawText.length) : rawText.length;
      const bodyRaw = rawText.slice(start, end);
      const bodyClean = normalizeParagraphs(bodyRaw);
      const wc = countWords(bodyClean);
      const titleClean = cleanHeadingTitle(m[0]);

      if (
        i === 0 &&
        wc < 10 &&
        titleClean.toLowerCase() === inferredTitle.toLowerCase() &&
        !/^(?:chapter|part)\s+[0-9ivxlcdm]+/i.test(titleClean)
      ) {
        continue;
      }

      if (wc > 0) {
        chapters.push({
          id: `${baseId}-ch-${chapters.length + 1}`,
          title: titleClean || `Chapter ${chapters.length + 1}`,
          content: bodyClean,
          wordCount: wc,
        });
      }
    }
  }

  if (chapters.length < 2) {
    chapters = chunkByParagraphs(rawText, baseId);
  }

  if (chapters.length === 0) {
    throw new Error('Could not extract readable text from this file.');
  }

  chapters = enforceChapterCap(chapters);
  const totalWords = chapters.reduce((sum, ch) => sum + ch.wordCount, 0);

  return {
    title: inferredTitle,
    author: inferredAuthor,
    description: `Imported ${sourceLabel} (${chapters.length} ${
      chapters.length === 1 ? 'chapter' : 'chapters'
    }, ${totalWords.toLocaleString()} words).`,
    chapters,
    totalWords,
  };
}

export function detectBookFormat(file: Pick<File, 'name' | 'type'>): SupportedBookFormat | null {
  const lower = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();

  if (lower.endsWith('.pgn') || mime === 'application/x-chess-pgn') return 'pgn';
  if (lower.endsWith('.epub') || mime === 'application/epub+zip') return 'epub';
  if (lower.endsWith('.pdf') || mime === 'application/pdf') return 'pdf';
  if (
    lower.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    return 'docx';
  }
  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.markdown') ||
    mime === 'text/plain' ||
    mime === 'text/markdown' ||
    mime === 'text/x-markdown'
  ) {
    return 'txt';
  }
  return null;
}

export async function parseTxtOrMarkdown(file: File): Promise<ParsedRawBook> {
  if (file.size > MAX_BOOK_FILE_BYTES) {
    throw new Error('File exceeds the 50 MB upload limit.');
  }
  const rawText = await file.text();
  return splitRawTextIntoBook(rawText, file.name, file.name);
}

interface PdfTextItemLike {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
}

export async function parsePdf(
  file: File,
  onProgress?: (status: string) => void
): Promise<ParsedRawBook> {
  if (file.size > MAX_BOOK_FILE_BYTES) {
    throw new Error('File exceeds the 50 MB upload limit.');
  }

  onProgress?.('Loading PDF parser...');
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  onProgress?.('Loading PDF document...');
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  let pdfTitle: string | undefined;
  let pdfAuthor: string | undefined;
  try {
    const meta = await pdf.getMetadata();
    const info = meta?.info as Record<string, unknown> | undefined;
    if (typeof info?.Title === 'string' && info.Title.trim()) {
      pdfTitle = info.Title.trim();
    }
    if (typeof info?.Author === 'string' && info.Author.trim()) {
      pdfAuthor = info.Author.trim();
    }
  } catch {
    // Ignore missing PDF metadata
  }

  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    onProgress?.(`Extracting page ${pageNum} of ${pdf.numPages}...`);
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    let pageLines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const rawItem of textContent.items) {
      const item = rawItem as PdfTextItemLike;
      if (typeof item.str !== 'string') continue;

      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
        if (currentLine.trim()) {
          pageLines.push(currentLine.trim());
        }
        // Large vertical gap signals a paragraph break
        if (Math.abs(y - lastY) > 18) {
          pageLines.push('');
        }
        currentLine = item.str;
      } else {
        const needsSpace =
          currentLine.length > 0 &&
          !currentLine.endsWith(' ') &&
          !item.str.startsWith(' ') &&
          item.str.length > 0;
        currentLine += (needsSpace ? ' ' : '') + item.str;
      }

      if (item.hasEOL) {
        if (currentLine.trim()) {
          pageLines.push(currentLine.trim());
        }
        currentLine = '';
        lastY = null;
      } else {
        lastY = y;
      }
    }

    if (currentLine.trim()) {
      pageLines.push(currentLine.trim());
    }

    const joinedPage = pageLines.join('\n').trim();
    if (joinedPage) {
      pageTexts.push(joinedPage);
    }

    // Yield periodically on huge PDFs so UI progress updates remain responsive
    if (pageNum % 20 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  const combinedText = pageTexts.join('\n\n');
  if (!combinedText.trim()) {
    throw new Error('No extractable text found in this PDF (it may be a scanned image PDF).');
  }

  return splitRawTextIntoBook(combinedText, file.name, 'PDF', {
    title: pdfTitle,
    author: pdfAuthor,
  });
}

function htmlToStructuredText(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const blocks = Array.from(
    doc.body?.querySelectorAll('h1, h2, h3, h4, p, li, blockquote') ?? []
  );

  if (blocks.length === 0) {
    return doc.body?.textContent ?? '';
  }

  const lines: string[] = [];
  for (const el of blocks) {
    const text = el.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    if (!text) continue;
    const tag = el.tagName.toLowerCase();
    if (tag === 'h1') {
      lines.push(`# ${text}`);
    } else if (tag === 'h2') {
      lines.push(`## ${text}`);
    } else {
      lines.push(text);
    }
  }
  return lines.join('\n\n');
}

export async function parseDocx(
  file: File,
  onProgress?: (status: string) => void
): Promise<ParsedRawBook> {
  if (file.size > MAX_BOOK_FILE_BYTES) {
    throw new Error('File exceeds the 50 MB upload limit.');
  }

  onProgress?.('Extracting DOCX document...');
  const mammothMod = await import('mammoth');
  const mammoth = mammothMod.default ?? mammothMod;
  const arrayBuffer = await file.arrayBuffer();
  const mammothInput =
    typeof Buffer !== 'undefined'
      ? ({ arrayBuffer, buffer: Buffer.from(arrayBuffer) } as { arrayBuffer: ArrayBuffer })
      : { arrayBuffer };

  let structuredText = '';
  try {
    const htmlRes = await mammoth.convertToHtml(mammothInput);
    structuredText = htmlToStructuredText(htmlRes.value);
  } catch {
    // Fallback to plain text extraction below
  }

  if (!structuredText.trim()) {
    const rawRes = await mammoth.extractRawText(mammothInput);
    structuredText = rawRes.value;
  }

  if (!structuredText.trim()) {
    throw new Error('Could not extract readable text from this DOCX file.');
  }

  return splitRawTextIntoBook(structuredText, file.name, 'DOCX');
}

function resolveZipPath(baseFilePath: string, relativeHref: string): string {
  const cleanHref = decodeURIComponent(relativeHref.split('#')[0].split('?')[0]);
  const baseParts = baseFilePath.split('/').slice(0, -1);
  const relParts = cleanHref.split('/');
  const combined = [...baseParts];

  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      combined.pop();
    } else {
      combined.push(part);
    }
  }
  return combined.join('/');
}

function getXmlElementText(doc: Document, localName: string): string {
  const nsNodes = doc.getElementsByTagNameNS('*', localName);
  if (nsNodes.length > 0 && nsNodes[0].textContent?.trim()) {
    return nsNodes[0].textContent.trim();
  }
  const tagNodes = doc.getElementsByTagName(localName);
  if (tagNodes.length > 0 && tagNodes[0].textContent?.trim()) {
    return tagNodes[0].textContent.trim();
  }
  const dcNodes = doc.getElementsByTagName(`dc:${localName}`);
  if (dcNodes.length > 0 && dcNodes[0].textContent?.trim()) {
    return dcNodes[0].textContent.trim();
  }
  return '';
}

function extractHtmlChapterText(
  htmlString: string,
  fallbackTitle: string
): { title: string; content: string } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlString, 'text/html');

  doc.querySelectorAll('script, style, noscript, svg').forEach((el) => el.remove());

  const h1 = doc.querySelector('h1')?.textContent?.trim();
  const h2 = doc.querySelector('h2')?.textContent?.trim();
  const docTitle = doc.querySelector('title')?.textContent?.trim();
  const title = h1 || h2 || docTitle || fallbackTitle;

  const blockEls = Array.from(
    doc.body?.querySelectorAll('p, h1, h2, h3, h4, li, blockquote') ?? []
  );

  let paragraphs: string[] = [];
  if (blockEls.length > 0) {
    paragraphs = blockEls
      .map((el) => el.textContent?.replace(/\s+/g, ' ').trim() ?? '')
      .filter(Boolean);
    if (paragraphs.length > 1 && paragraphs[0] === title) {
      paragraphs = paragraphs.slice(1);
    }
  } else if (doc.body?.textContent) {
    paragraphs = doc.body.textContent
      .split(/\n{2,}/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  return {
    title,
    content: paragraphs.join('\n\n'),
  };
}

export async function parseEpub(
  file: File,
  onProgress?: (status: string) => void
): Promise<ParsedRawBook> {
  if (file.size > MAX_BOOK_FILE_BYTES) {
    throw new Error('File exceeds the 50 MB upload limit.');
  }

  onProgress?.('Extracting EPUB archive...');
  const JSZipMod = await import('jszip');
  const JSZip = JSZipMod.default ?? JSZipMod;
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  if (zip.file('META-INF/encryption.xml') || zip.file('META-INF/rights.xml')) {
    throw new Error('This EPUB appears to be DRM-protected or encrypted and cannot be read.');
  }

  const parser = new DOMParser();

  const containerFile = zip.file('META-INF/container.xml');
  if (!containerFile) {
    throw new Error('Invalid EPUB: missing META-INF/container.xml.');
  }
  const containerXml = await containerFile.async('string');
  const containerDoc = parser.parseFromString(containerXml, 'application/xml');
  const rootfileEl =
    containerDoc.querySelector('rootfile') ??
    containerDoc.getElementsByTagName('rootfile')[0];
  const opfPath = rootfileEl?.getAttribute('full-path');
  if (!opfPath) {
    throw new Error('Invalid EPUB: could not locate OPF package path.');
  }

  const opfFile = zip.file(opfPath);
  if (!opfFile) {
    throw new Error(`Invalid EPUB: OPF file "${opfPath}" not found in archive.`);
  }
  const opfXml = await opfFile.async('string');
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');

  const inferredTitle =
    getXmlElementText(opfDoc, 'title') || stripFileExtension(file.name);
  const inferredAuthor = getXmlElementText(opfDoc, 'creator') || 'Unknown Author';

  const manifestMap = new Map<string, string>();
  const itemEls = Array.from(opfDoc.getElementsByTagName('item'));
  for (const item of itemEls) {
    const id = item.getAttribute('id');
    const href = item.getAttribute('href');
    if (id && href) {
      manifestMap.set(id, href);
    }
  }

  const spineRefs = Array.from(opfDoc.getElementsByTagName('itemref'))
    .map((ref) => ref.getAttribute('idref'))
    .filter((id): id is string => Boolean(id));

  const baseId = `custom-${Date.now()}`;
  const allCandidates: ParsedRawChapter[] = [];

  for (let i = 0; i < spineRefs.length; i++) {
    onProgress?.(`Extracting pages (${i + 1}/${spineRefs.length})...`);
    const href = manifestMap.get(spineRefs[i]);
    if (!href) continue;

    const fullPath = resolveZipPath(opfPath, href);
    const entry = zip.file(fullPath) ?? zip.file(decodeURIComponent(fullPath));
    if (!entry) continue;

    const html = await entry.async('string');
    const extracted = extractHtmlChapterText(html, `Chapter ${allCandidates.length + 1}`);
    const wc = countWords(extracted.content);

    if (wc > 0) {
      allCandidates.push({
        id: `${baseId}-epub-${i + 1}`,
        title: extracted.title,
        content: extracted.content,
        wordCount: wc,
      });
    }
  }

  let chapters = allCandidates.filter((ch) => ch.wordCount >= 80);
  if (chapters.length === 0) {
    chapters = allCandidates.filter((ch) => ch.wordCount >= 10);
  }
  if (chapters.length === 0) {
    throw new Error('No readable chapters were found inside this EPUB.');
  }

  chapters = enforceChapterCap(
    chapters.map((ch, idx) => ({
      ...ch,
      id: `${baseId}-ch-${idx + 1}`,
    }))
  );

  const totalWords = chapters.reduce((sum, ch) => sum + ch.wordCount, 0);

  return {
    title: inferredTitle,
    author: inferredAuthor,
    description: `Imported EPUB (${chapters.length} ${
      chapters.length === 1 ? 'chapter' : 'chapters'
    }, ${totalWords.toLocaleString()} words).`,
    chapters,
    totalWords,
  };
}

export async function parseBookFile(
  file: File,
  onProgress?: (status: string) => void
): Promise<ParsedRawBook> {
  if (file.size > MAX_BOOK_FILE_BYTES) {
    throw new Error('File exceeds the 50 MB upload limit.');
  }

  const format = detectBookFormat(file);
  switch (format) {
    case 'pgn': {
      const { parsePgnFile } = await import('./pgnParser');
      return parsePgnFile(file, onProgress);
    }
    case 'epub':
      return parseEpub(file, onProgress);
    case 'pdf':
      return parsePdf(file, onProgress);
    case 'docx':
      return parseDocx(file, onProgress);
    case 'txt':
      onProgress?.('Extracting text...');
      return parseTxtOrMarkdown(file);
    default:
      throw new Error(
        'Unsupported file format. Supports .pdf, .epub, .docx, .pgn, .txt, and .md files up to 50 MB.'
      );
  }
}

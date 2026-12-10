import { Chess } from 'chess.js';
import {
  generateTemplateChronicle,
  type ChronicleDraft,
  type ChronicleInput,
} from './chronicleTemplate';

function stripMoveAnnotations(san: string): string {
  return san.replace(/[!?]+$/g, '').trim();
}

/**
 * Strictly validates an LLM-generated chronicle draft against the actual PGN move list.
 * Any invented SAN move or wrong move number causes validation to return null.
 */
export function validateChronicleDraft(raw: unknown, pgn: string): ChronicleDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.title !== 'string' || !obj.title.trim() || obj.title.trim().length > 120) {
    return null;
  }
  if (!Array.isArray(obj.paragraphs) || obj.paragraphs.length < 3 || obj.paragraphs.length > 8) {
    return null;
  }
  const paragraphs: string[] = [];
  for (const p of obj.paragraphs) {
    if (typeof p !== 'string') return null;
    const trimmed = p.trim();
    if (!trimmed || trimmed.length > 600) return null;
    paragraphs.push(trimmed);
  }

  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch {
    return null;
  }
  const history = chess.history({ verbose: true });
  if (typeof obj.keyPly !== 'number' || !Number.isInteger(obj.keyPly) || obj.keyPly < 0 || obj.keyPly > history.length) {
    return null;
  }

  const playedSans = new Set(history.map((m) => stripMoveAnnotations(m.san)));
  const byMoveNumber = new Map<number, { w?: string; b?: string }>();
  history.forEach((m, idx) => {
    const moveNumber = Math.floor(idx / 2) + 1;
    const entry = byMoveNumber.get(moveNumber) ?? {};
    if (m.color === 'w') entry.w = stripMoveAnnotations(m.san);
    else entry.b = stripMoveAnnotations(m.san);
    byMoveNumber.set(moveNumber, entry);
  });

  const fullText = paragraphs.join('\n');

  // 1. Validate move-numbered SAN tokens (e.g. "12. Qxf7+" or "12... Nxd7")
  const numberedSanRegex =
    /\b(\d+)(\.{1,3})\s*(O-O-O|O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)/g;
  let match: RegExpExecArray | null;
  while ((match = numberedSanRegex.exec(fullText)) !== null) {
    const moveNum = Number(match[1]);
    const dots = match[2];
    const san = stripMoveAnnotations(match[3]);
    const entry = byMoveNumber.get(moveNum);
    if (!entry) return null;
    if (dots.length >= 3) {
      if (entry.b !== san) return null;
    } else {
      if (entry.w !== san && entry.b !== san) return null;
    }
  }

  // 2. Validate standalone piece/castling SAN tokens (e.g. "Qxf7+", "Nf3", "O-O")
  const standaloneSanRegex =
    /\b(O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)\b/g;
  while ((match = standaloneSanRegex.exec(fullText)) !== null) {
    const san = stripMoveAnnotations(match[1]);
    if (!playedSans.has(san)) return null;
  }

  return {
    title: obj.title.trim(),
    paragraphs,
    keyPly: obj.keyPly,
  };
}

export async function generateChronicle(
  input: ChronicleInput,
  options?: { geminiApiKey?: string }
): Promise<{ draft: ChronicleDraft; usedLlm: boolean }> {
  const fallback = generateTemplateChronicle(input);
  const apiKey = options?.geminiApiKey?.trim();
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;

  if (!apiKey || !online) {
    return { draft: fallback, usedLlm: false };
  }

  try {
    const prompt = [
      `Write a concise 4-5 paragraph chess game chronicle in JSON: {"title": string, "paragraphs": string[], "keyPly": number}.`,
      `Rules: 3-8 paragraphs, each <= 600 chars. Every move/SAN cited MUST come verbatim from the PGN below with its exact move number.`,
      `Players: ${input.whiteName} (White) vs ${input.blackName} (Black), Result: ${input.result}.`,
      `PGN: ${input.pgn}`,
    ].join('\n');

    const res = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.4,
          },
        }),
      }
    );
    if (!res.ok) return { draft: fallback, usedLlm: false };
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return { draft: fallback, usedLlm: false };
    const parsed = JSON.parse(rawText) as unknown;
    const validated = validateChronicleDraft(parsed, input.pgn);
    if (!validated) return { draft: fallback, usedLlm: false };
    return { draft: validated, usedLlm: true };
  } catch {
    return { draft: fallback, usedLlm: false };
  }
}

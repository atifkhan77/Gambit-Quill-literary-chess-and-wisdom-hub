import { LITERARY_PERSONAS } from '../../data/personasData';
import type {
  AIDifficulty,
  Book,
  LiteraryPersona,
  OpeningLine,
  PersonaDialogueTrigger,
} from '../../types/game';
import { splitSentences } from '../../utils/contentGenerator';
import { stripContentMarkers } from '../../utils/contentMarkers';

const CONFLICT_LEXICON = new Set([
  'attack',
  'battle',
  'blade',
  'bold',
  'clash',
  'conquer',
  'danger',
  'defeat',
  'destroy',
  'enemy',
  'fire',
  'force',
  'fury',
  'risk',
  'seize',
  'sharp',
  'storm',
  'strike',
  'trap',
  'victory',
  'war',
]);

const CALM_LEXICON = new Set([
  'balance',
  'calm',
  'gentle',
  'harmony',
  'listen',
  'mind',
  'observe',
  'order',
  'patient',
  'peace',
  'quiet',
  'reason',
  'steady',
  'still',
  'stoic',
  'wait',
  'wisdom',
]);

const TRIGGER_LEXICONS: Record<PersonaDialogueTrigger, string[]> = {
  gameStart: ['begin', 'start', 'first', 'journey', 'open', 'world', 'mind', 'observe'],
  playerCapture: ['loss', 'lost', 'take', 'taken', 'fall', 'cost', 'piece', 'sacrifice'],
  aiCapture: ['seize', 'claim', 'strike', 'win', 'capture', 'gain', 'advantage', 'power'],
  playerCheck: ['danger', 'threat', 'caution', 'careful', 'watch', 'guard', 'alert'],
  aiCheck: ['corner', 'trap', 'press', 'force', 'check', 'inevitable', 'escape'],
  playerBlunder: ['mistake', 'error', 'blind', 'haste', 'careless', 'folly', 'overlook'],
  hintUsed: ['counsel', 'seek', 'wisdom', 'ask', 'guide', 'learn', 'question'],
  aiWin: ['victory', 'triumph', 'end', 'conquer', 'prevail', 'master', 'complete'],
  playerWin: ['defeat', 'yield', 'honor', 'lesson', 'well', 'respect', 'worthy'],
};

const STRENGTH_PRESETS: Record<AIDifficulty, { elo: number; depth: number; label: string }> = {
  novice: { elo: 950, depth: 1, label: 'Novice' },
  tactician: { elo: 1350, depth: 2, label: 'Tactician' },
  grandmaster: { elo: 1750, depth: 3, label: 'Grandmaster' },
};

function tokenizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export function computeBookAggression(rawText: string): number {
  const words = tokenizeWords(rawText);
  let conflict = 0;
  let calm = 0;
  for (const w of words) {
    if (CONFLICT_LEXICON.has(w)) conflict++;
    if (CALM_LEXICON.has(w)) calm++;
  }
  if (conflict === 0 && calm === 0) return 1.0;
  const ratio = (conflict + 1) / (calm + 1);
  const raw = 0.7 + (Math.min(2.5, ratio) / 2.5) * 0.7;
  return Number(Math.max(0.7, Math.min(1.4, raw)).toFixed(2));
}

function selectOpeningsForAggression(aggression: number): OpeningLine[] {
  if (aggression >= 1.1) {
    // Sharp lines (Greene / Moriarty)
    return [
      ...LITERARY_PERSONAS[2].openings.slice(0, 2),
      ...LITERARY_PERSONAS[3].openings.slice(0, 1),
    ];
  }
  // Solid / classical lines (Aurelius / Holmes)
  return [
    ...LITERARY_PERSONAS[0].openings.slice(0, 2),
    ...LITERARY_PERSONAS[1].openings.slice(0, 1),
  ];
}

export function buildAuthorPersona(
  book: Book,
  strength: AIDifficulty = 'tactician'
): LiteraryPersona {
  const fullText = book.chapters.map((c) => stripContentMarkers(c.content)).join('\n\n');
  const aggression = computeBookAggression(fullText);
  const preset = STRENGTH_PRESETS[strength];

  const allSentences = splitSentences(fullText).map((s) => s.trim()).filter(Boolean);
  const quotable = allSentences.filter((s) => s.length >= 20 && s.length <= 140);
  const pool =
    quotable.length > 0
      ? quotable
      : allSentences.filter((s) => s.length <= 140).length > 0
        ? allSentences.filter((s) => s.length <= 140)
        : allSentences.map((s) => (s.length <= 140 ? s : `${s.slice(0, 137)}...`));

  const safePool = pool.length > 0 ? pool : [book.title];

  // Build deterministic IDF weights over sentences
  const df = new Map<string, number>();
  const sentenceTokens = safePool.map((s) => {
    const words = Array.from(new Set(tokenizeWords(s)));
    for (const w of words) df.set(w, (df.get(w) ?? 0) + 1);
    return new Set(words);
  });

  const triggers: PersonaDialogueTrigger[] = [
    'gameStart',
    'playerCapture',
    'aiCapture',
    'playerCheck',
    'aiCheck',
    'playerBlunder',
    'hintUsed',
    'aiWin',
    'playerWin',
  ];

  const usedIndices = new Set<number>();
  const dialogue = {} as Record<PersonaDialogueTrigger, string[]>;

  triggers.forEach((trigger, tIdx) => {
    const lex = TRIGGER_LEXICONS[trigger];
    const scored = safePool
      .map((sentence, idx) => {
        const tokens = sentenceTokens[idx];
        let lexHits = 0;
        for (const kw of lex) {
          if (tokens.has(kw)) lexHits += 3;
        }
        let tfidf = 0;
        for (const w of tokens) {
          if (w.length >= 4) {
            tfidf += Math.log((safePool.length + 1) / ((df.get(w) ?? 0) + 1));
          }
        }
        const reusePenalty = usedIndices.has(idx) ? -2 : 0;
        const score = lexHits + tfidf * 0.15 + reusePenalty;
        return { sentence, idx, score };
      })
      .sort((a, b) => b.score - a.score || a.idx - b.idx);

    const picked: string[] = [];
    for (const candidate of scored) {
      if (picked.length >= 2) break;
      if (!picked.includes(candidate.sentence)) {
        picked.push(candidate.sentence);
        usedIndices.add(candidate.idx);
      }
    }
    if (picked.length === 0) {
      picked.push(safePool[tIdx % safePool.length]);
    }
    dialogue[trigger] = picked;
  });

  return {
    id: `author:${book.id}`,
    name: book.author?.trim() || 'The Author',
    title: `Author (${preset.label})`,
    bookRef: book.title,
    elo: preset.elo,
    depth: preset.depth,
    aggression,
    unlockCost: 0,
    rewardInk: 15,
    avatarAccent: '#7c2d12',
    bio: `Plays with the voice and temperament of "${book.title}".`,
    openings: selectOpeningsForAggression(aggression),
    dialogue,
  };
}

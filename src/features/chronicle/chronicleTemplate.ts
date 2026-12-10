import type { GameReviewSummary, ReviewedPly } from '../../utils/chessAI';

export interface ChronicleInput {
  pgn: string;
  whiteName: string;
  blackName: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  openingName?: string;
  review: GameReviewSummary;
}

export interface ChronicleDraft {
  title: string;
  paragraphs: string[];
  keyPly: number;
}

function formatMoveToken(ply: ReviewedPly): string {
  return `${ply.moveNumber}${ply.color === 'w' ? '. ' : '... '}${ply.san}`;
}

export function generateTemplateChronicle(input: ChronicleInput): ChronicleDraft {
  const { whiteName, blackName, result, openingName, review } = input;
  const plies = review.plies;
  const totalPlies = plies.length;

  const firstMove = plies[0] ? formatMoveToken(plies[0]) : '1. e4';
  const openingPhrase = openingName
    ? `along the lines of the ${openingName}`
    : `opening with ${firstMove}`;

  // Turning point: largest eval swing between consecutive plies
  let turningPly: ReviewedPly | undefined = plies[0];
  let maxSwing = -1;
  for (let i = 0; i < plies.length; i++) {
    const prevEval = i === 0 ? 15 : plies[i - 1].evalCp;
    const swing = Math.abs(plies[i].evalCp - prevEval);
    if (swing > maxSwing) {
      maxSwing = swing;
      turningPly = plies[i];
    }
  }

  // Highlighted Best move (prefer later than ply 4)
  const bestMovePly =
    plies.find((p, idx) => idx >= 4 && p.classification === 'Best') ??
    plies.find((p) => p.classification === 'Best');

  // Decisive mistake or blunder
  const errorPly =
    plies.find((p) => p.classification === 'Blunder') ??
    plies.find((p) => p.classification === 'Mistake');

  const keyPly = turningPly ? turningPly.plyIndex + 1 : Math.max(1, Math.floor(totalPlies / 2));

  const paragraphs: string[] = [];

  paragraphs.push(
    `${whiteName} (White) met ${blackName} (Black) in a ${Math.ceil(totalPlies / 2)}-move contest ${openingPhrase}. Across the board, White recorded ${review.whiteAccuracy}% accuracy while Black posted ${review.blackAccuracy}%.`
  );

  if (turningPly) {
    const side = turningPly.color === 'w' ? whiteName : blackName;
    paragraphs.push(
      `The sharpest shift in momentum arrived at ${formatMoveToken(turningPly)}, where ${side} altered the evaluation landscape and set the tone for the middlegame.`
    );
  }

  if (bestMovePly && bestMovePly.plyIndex !== turningPly?.plyIndex) {
    const side = bestMovePly.color === 'w' ? whiteName : blackName;
    paragraphs.push(
      `Precision shone through when ${side} found ${formatMoveToken(bestMovePly)}, keeping pieces coordinated and pressure focused on the critical squares.`
    );
  }

  if (errorPly) {
    const side = errorPly.color === 'w' ? whiteName : blackName;
    paragraphs.push(
      `A pivotal ${errorPly.classification.toLowerCase()} by ${side} occurred on ${formatMoveToken(errorPly)}, giving the opponent room to seize the initiative.`
    );
  }

  const outcomeLine =
    result === '1-0'
      ? `${whiteName} converted the advantage to claim victory (1-0).`
      : result === '0-1'
        ? `${blackName} steered the endgame to a decisive win (0-1).`
        : result === '1/2-1/2'
          ? `Neither side yielded, concluding in a hard-fought draw (1/2-1/2).`
          : `The chronicle concludes after ${totalPlies} plies of play.`;
  paragraphs.push(outcomeLine);

  const title = openingName
    ? `${whiteName} vs. ${blackName}: ${openingName}`
    : `${whiteName} vs. ${blackName} (${result})`;

  return {
    title: title.slice(0, 120),
    paragraphs: paragraphs.map((p) => p.slice(0, 600)),
    keyPly,
  };
}

export function formatChronicleContent(draft: ChronicleDraft, totalPlies: number): string {
  const clampedKey = Math.max(0, Math.min(totalPlies, draft.keyPly));
  const blocks: string[] = [];

  draft.paragraphs.forEach((para, idx) => {
    blocks.push(para);
    if (idx === 1 && totalPlies > 0) {
      blocks.push(`[[board:ply=${clampedKey}]]`);
    }
  });

  if (totalPlies > 0 && clampedKey !== totalPlies) {
    blocks.push(`[[board:ply=${totalPlies}]]`);
  } else if (totalPlies > 0 && draft.paragraphs.length < 2) {
    blocks.push(`[[board:ply=${totalPlies}]]`);
  }

  return blocks.join('\n\n');
}

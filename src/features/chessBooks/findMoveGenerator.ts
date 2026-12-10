import { Chess, type Move } from 'chess.js';
import type { ChapterGame, FindMoveQuestion } from '../../types/game';
import { evaluateBoard, getBestMove } from '../../utils/chessAI';

interface CandidateMoment {
  ply: number;
  fen: string;
  moveNumber: number;
  color: 'w' | 'b';
  playedUci: string;
  playedSan: string;
  acceptedUci: string[];
  gapCp: number;
  isTactical: boolean;
}

function scorePositionForMover(chess: Chess, moverColor: 'w' | 'b'): number {
  const whitePerspective = evaluateBoard(chess, 1.0);
  return moverColor === 'w' ? whitePerspective : -whitePerspective;
}

function evaluateMoveWithShallowReply(chess: Chess, move: Move, moverColor: 'w' | 'b'): number {
  const sim = new Chess(chess.fen());
  sim.move(move);
  if (sim.isCheckmate()) return 90_000;
  if (sim.isDraw()) return 0;

  const oppReply = getBestMove(sim.fen(), 1, false);
  if (oppReply) {
    sim.move({ from: oppReply.from, to: oppReply.to, promotion: oppReply.promotion });
  }
  if (sim.isCheckmate()) return -90_000;
  return scorePositionForMover(sim, moverColor);
}

/**
 * Replays a game from `game.pgn` and extracts up to 4 "only-move" tactical moments
 * where the played move matches the engine's best move and alternatives lose >= 150 cp
 * (relaxing to >= 80 cp if fewer than 2 strong moments are found).
 */
export async function generateFindMoveQuestions(
  game: ChapterGame,
  chapterId: string,
  options?: { timeBudgetMs?: number }
): Promise<FindMoveQuestion[]> {
  const timeBudgetMs = options?.timeBudgetMs ?? 2500;
  const startedAt = Date.now();

  const fullGame = new Chess();
  try {
    fullGame.loadPgn(game.pgn);
  } catch {
    return [];
  }

  const history = fullGame.history({ verbose: true });
  if (history.length < 10) return [];

  const targetSide: 'w' | 'b' | 'both' =
    game.result === '1-0' ? 'w' : game.result === '0-1' ? 'b' : 'both';

  const replay = new Chess();
  const candidates: CandidateMoment[] = [];
  const stride = history.length > 50 ? 2 : 1;

  for (let ply = 0; ply < history.length; ply++) {
    const played = history[ply];
    const fenBefore = replay.fen();
    const moverColor = replay.turn();

    const eligibleTurn = targetSide === 'both' || moverColor === targetSide;
    if (ply >= 8 && eligibleTurn && ply % stride === 0 && Date.now() - startedAt < timeBudgetMs) {
      const legalMoves = replay.moves({ verbose: true });
      if (legalMoves.length >= 2 && legalMoves.length <= 42) {
        const playedUci = `${played.from}${played.to}${played.promotion ?? ''}`;
        const tacticalOrPlayed = legalMoves.filter((m) => {
          const uci = `${m.from}${m.to}${m.promotion ?? ''}`;
          return uci === playedUci || Boolean(m.captured || m.san.includes('+') || m.san.includes('#'));
        });
        const quietSample = legalMoves
          .filter((m) => !tacticalOrPlayed.includes(m))
          .slice(0, 6);
        const shortlist = [...tacticalOrPlayed, ...quietSample].slice(0, 12);
        const scored = shortlist
          .map((m) => ({
            uci: `${m.from}${m.to}${m.promotion ?? ''}`,
            san: m.san,
            isTactical: Boolean(m.captured || m.san.includes('+') || m.san.includes('#')),
            score: evaluateMoveWithShallowReply(replay, m, moverColor),
          }))
          .sort((a, b) => b.score - a.score);

        const best = scored[0];
        const second = scored[1];
        if (best && second && best.uci === playedUci) {
          const gapCp = best.score - second.score;
          if (gapCp >= 80) {
            const acceptedUci = scored
              .filter((s) => best.score - s.score <= 30)
              .slice(0, 3)
              .map((s) => s.uci);

            candidates.push({
              ply,
              fen: fenBefore,
              moveNumber: Math.floor(ply / 2) + 1,
              color: moverColor,
              playedUci,
              playedSan: played.san,
              acceptedUci,
              gapCp,
              isTactical: best.isTactical,
            });
          }
        }
      }
    }

    replay.move(played);

    if (ply > 0 && ply % 10 === 0) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  let chosen = candidates.filter((c) => c.gapCp >= 150);
  if (chosen.length < 2) {
    chosen = candidates;
  }

  // Prefer checks/captures and larger swings, then sort chronologically (spread up to 4)
  chosen.sort((a, b) => {
    const tacDiff = Number(b.isTactical) - Number(a.isTactical);
    if (tacDiff !== 0) return tacDiff;
    return b.gapCp - a.gapCp;
  });

  const picked = chosen.slice(0, 4).sort((a, b) => a.ply - b.ply);

  return picked.map((item, idx) => {
    const pawns = Math.min(9.9, Math.max(0.8, item.gapCp / 100)).toFixed(1);
    const sideLabel = item.color === 'w' ? 'White' : 'Black';
    return {
      id: `${chapterId}-fm-${idx + 1}`,
      type: 'find_move',
      cognitiveLevel: 'Application',
      prompt: `Move ${item.moveNumber} (${sideLabel} to play): Find the decisive continuation played in the game.`,
      fen: item.fen,
      acceptedUci: item.acceptedUci,
      explanation: `Only ${item.playedSan} keeps the advantage; the alternatives lose about ${pawns} pawns.`,
      sourceExcerpt: `${item.moveNumber}${item.color === 'w' ? '. ' : '... '}${item.playedSan}`,
    };
  });
}

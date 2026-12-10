import { CheckCircle2, Lock, Sparkles, Swords } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useGame } from '../../context/useGame';
import { pickChallengePuzzle, type ChapterChallengeSpec } from '../../data/chapterChallenges';
import { TACTICS_PUZZLES } from '../../data/puzzlesData';
import type { TacticsPuzzle } from '../../types/game';
import { loadPuzzlePack } from '../folio/puzzlePack';

const PuzzleBoard = lazy(() =>
  import('../../components/PuzzleBoard').then((m) => ({ default: m.PuzzleBoard }))
);

interface ChapterChallengeCardProps {
  challenge: ChapterChallengeSpec;
  unlocked: boolean;
}

export function ChapterChallengeCard({ challenge, unlocked }: ChapterChallengeCardProps) {
  const { player, activeTheme, claimChapterChallengeReward } = useGame();
  const [puzzles, setPuzzles] = useState<TacticsPuzzle[]>(TACTICS_PUZZLES);
  const [solvedNow, setSolvedNow] = useState(false);

  useEffect(() => {
    let active = true;
    void loadPuzzlePack().then((loaded) => {
      if (active) setPuzzles(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const puzzle = useMemo(
    () => pickChallengePuzzle(challenge, puzzles) ?? puzzles[0],
    [challenge, puzzles]
  );

  const alreadyClaimed = useMemo(() => {
    const reason = `Chapter Challenge (${challenge.bookId}:${challenge.chapterId})`;
    return player.profile.inkLedger.some((tx) => tx.reason === reason);
  }, [challenge.bookId, challenge.chapterId, player.profile.inkLedger]);

  return (
    <section
      data-testid="chapter-challenge-card"
      className="mt-8 rounded-2xl border border-amber-900/20 bg-amber-50/60 p-5 text-stone-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Swords className="h-4 w-4 text-amber-800" />
          <h3 className="font-display text-base font-bold">Chapter Challenge</h3>
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
            +10 Ink
          </span>
        </div>
        {(alreadyClaimed || solvedNow) && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Completed
          </span>
        )}
      </div>

      <p className="mt-2 font-serif text-sm italic text-stone-700">{challenge.linkSentence}</p>

      {!unlocked ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-dashed border-amber-300 bg-white/70 px-4 py-3 text-xs text-stone-600">
          <Lock className="h-4 w-4 text-amber-700" />
          <span>Mark this chapter as Read to unlock its themed chess challenge.</span>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-stone-600">
            <span className="font-semibold">{puzzle.title}</span>
            <span className="inline-flex items-center gap-1 text-amber-800">
              <Sparkles className="h-3.5 w-3.5" />
              {challenge.themeTags.join(' • ')}
            </span>
          </div>
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center rounded-2xl border border-stone-200 bg-white text-xs text-stone-500">
                Loading challenge board...
              </div>
            }
          >
            <PuzzleBoard
              key={`${challenge.chapterId}-${challenge.puzzleId}`}
              puzzle={puzzle}
              activeTheme={activeTheme}
              singleAttempt={false}
              onAttemptComplete={(solved) => {
                if (solved) {
                  setSolvedNow(true);
                  claimChapterChallengeReward(challenge.bookId, challenge.chapterId);
                }
              }}
            />
          </Suspense>
        </div>
      )}
    </section>
  );
}

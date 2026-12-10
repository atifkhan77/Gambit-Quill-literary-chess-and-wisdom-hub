import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { useId, useState } from 'react';
import { parseMoveFromText } from '../utils/chessA11y';

interface SanMoveInputProps {
  fen: string;
  disabled?: boolean;
  onSubmitMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
}

export function SanMoveInput({ fen, disabled = false, onSubmitMove }: SanMoveInputProps) {
  const inputId = useId();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    const trimmed = value.trim();
    if (!trimmed) return;

    // Validate against position before dispatching
    let parsed = parseMoveFromText(fen, trimmed);
    if (!parsed) {
      try {
        const probe = new Chess(fen);
        const legalList = probe.moves().slice(0, 4).join(', ');
        setError(`Illegal move "${trimmed}". Examples: ${legalList || 'none'}`);
      } catch {
        setError(`Invalid move "${trimmed}".`);
      }
      return;
    }

    const ok = onSubmitMove(parsed.from, parsed.to, parsed.promotion);
    if (!ok) {
      setError(`Could not play "${trimmed}" right now.`);
      return;
    }

    parsed = null;
    setValue('');
    setError(null);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-2.5 flex w-full max-w-[580px] flex-col gap-1"
      aria-label="Keyboard algebraic move entry"
    >
      <div className="flex items-center gap-2">
        <label htmlFor={inputId} className="sr-only">
          Enter chess move in algebraic notation (for example e4 or Nf3)
        </label>
        <input
          id={inputId}
          type="text"
          data-testid="san-move-input"
          disabled={disabled}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Type move (e.g. e4, Nf3, O-O) or use Arrow keys + Enter..."
          className="flex-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          data-testid="san-move-submit"
          disabled={disabled || !value.trim()}
          className="rounded-xl bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-amber-50 hover:bg-stone-800 disabled:opacity-45 cursor-pointer"
        >
          Play Move
        </button>
      </div>
      {error && (
        <p role="alert" className="text-[11px] font-medium text-rose-700">
          {error}
        </p>
      )}
    </form>
  );
}

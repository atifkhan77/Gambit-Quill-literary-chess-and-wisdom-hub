import { Brain, Cpu, Sparkles, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import { detectAiCapabilities, type AiCapabilityStatus } from '../ai/aiEngine';
import { useGame } from '../context/useGame';
import { AiModelManagerModal } from './AiModelManagerModal';

interface AiBrainStatusPillProps {
  compact?: boolean;
}

export function AiBrainStatusPill({ compact = false }: AiBrainStatusPillProps) {
  const { player } = useGame();
  const [open, setOpen] = useState(false);
  const [caps, setCaps] = useState<AiCapabilityStatus | null>(null);

  useEffect(() => {
    let active = true;
    void detectAiCapabilities(player.generatorConfig).then((res) => {
      if (active) setCaps(res);
    });
    return () => {
      active = false;
    };
  }, [player.generatorConfig, open]);

  const tier = caps?.activeTier ?? 'semantic';
  const label = caps?.badgeLabel ?? 'Standard Engine';

  const Icon =
    tier === 'gemini_api'
      ? Sparkles
      : tier === 'webllm'
        ? Brain
        : tier === 'chrome_ai'
          ? Zap
          : Cpu;

  const badgeStyle =
    tier === 'gemini_api'
      ? 'border-amber-500/40 bg-amber-100 text-amber-950'
      : tier === 'webllm'
        ? 'border-emerald-600/40 bg-emerald-100 text-emerald-950'
        : tier === 'chrome_ai'
          ? 'border-sky-600/40 bg-sky-100 text-sky-950'
          : 'border-stone-300 bg-stone-100 text-stone-800';

  return (
    <>
      <button
        type="button"
        data-testid={compact ? 'navbar-ai-pill' : 'reader-ai-pill'}
        onClick={() => setOpen(true)}
        title="Configure AI Quiz & Tutor Engine (WebGPU / Chrome AI / Gemini / Standard)"
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition hover:brightness-95 cursor-pointer ${badgeStyle}`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className={compact ? 'hidden lg:inline' : ''}>{label}</span>
      </button>

      {open && <AiModelManagerModal onClose={() => setOpen(false)} />}
    </>
  );
}

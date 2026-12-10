import {
  Brain,
  CheckCircle2,
  Cpu,
  Download,
  KeyRound,
  Loader2,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  clearWebLlmModelCache,
  detectAiCapabilities,
  preloadWebLlmModel,
  WEBLLM_MODELS,
  type AiCapabilityStatus,
} from '../ai/aiEngine';
import { GEMINI_MODEL, readGeminiKey, writeGeminiKey } from '../ai/geminiKeyStore';
import { useAuth } from '../context/useAuth';
import { useGame } from '../context/useGame';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import type { AiEngineMode, WebLlmModelId } from '../types/game';

interface AiModelManagerModalProps {
  onClose: () => void;
}

export function AiModelManagerModal({ onClose }: AiModelManagerModalProps) {
  const dialogRef = useAccessibleModal({ onClose });
  const { user } = useAuth();
  const keyUserId = user?.id ?? 'default';
  const { player, updateGeneratorConfig, pushToast } = useGame();
  const config = player.generatorConfig;

  const initialKeyState = readGeminiKey(keyUserId);
  const [capabilities, setCapabilities] = useState<AiCapabilityStatus | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    progress: number;
    text: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [geminiDraft, setGeminiDraft] = useState(initialKeyState.apiKey);
  const [rememberKey, setRememberKey] = useState(initialKeyState.rememberOnDevice);
  const [storageInfo, setStorageInfo] = useState<{
    usageMb: number;
    quotaMb: number;
    persisted: boolean;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void detectAiCapabilities(config, keyUserId).then((caps) => {
      if (active) setCapabilities(caps);
    });
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      void Promise.all([
        navigator.storage.estimate(),
        navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(false),
      ])
        .then(([estimate, persisted]) => {
          if (!active) return;
          const usageMb = Math.round(((estimate.usage ?? 0) / (1024 * 1024)) * 10) / 10;
          const quotaMb = Math.round(((estimate.quota ?? 0) / (1024 * 1024)) * 10) / 10;
          setStorageInfo({ usageMb, quotaMb, persisted });
        })
        .catch(() => {
          // Ignore estimate errors in restricted contexts
        });
    }
    return () => {
      active = false;
    };
  }, [config, keyUserId]);

  const refreshCapabilities = async () => {
    const caps = await detectAiCapabilities(config, keyUserId);
    setCapabilities(caps);
  };

  const handleModeChange = (mode: AiEngineMode) => {
    setErrorMsg(null);
    updateGeneratorConfig({ ...config, mode });
  };

  const handleModelSelect = (webLlmModel: WebLlmModelId) => {
    setErrorMsg(null);
    updateGeneratorConfig({ ...config, webLlmModel });
  };

  const handleSaveGeminiKey = () => {
    const cleaned = geminiDraft.trim();
    writeGeminiKey(keyUserId, cleaned, rememberKey);
    if (cleaned && config.mode === 'semantic') {
      updateGeneratorConfig({ ...config, mode: 'auto' });
    }
    void refreshCapabilities();
    pushToast(
      cleaned
        ? rememberKey
          ? 'Gemini API key saved on this device.'
          : 'Gemini API key saved for this browser session.'
        : 'Gemini API key cleared.',
      'info'
    );
  };

  const handleDownloadModel = async () => {
    setErrorMsg(null);
    setDownloading(true);
    setDownloadProgress({ progress: 0.02, text: 'Checking WebGPU hardware adapter...' });

    try {
      await preloadWebLlmModel(config.webLlmModel, (evt) => {
        setDownloadProgress({
          progress: evt.progress,
          text: evt.text,
        });
      });
      await refreshCapabilities();
      pushToast('Local Neural AI model cached for offline use!', 'unlock');
    } catch (err) {
      const detail =
        err instanceof Error
          ? err.message
          : err && typeof err === 'object' && 'message' in err
            ? String((err as { message: unknown }).message)
            : String(err);
      setDownloadProgress(null);
      setErrorMsg(detail);
    } finally {
      setDownloading(false);
    }
  };

  const handleClearCache = async () => {
    await clearWebLlmModelCache(config.webLlmModel);
    setDownloadProgress(null);
    await refreshCapabilities();
    pushToast('Cleared local AI model cache from browser storage.', 'info');
  };

  const modalContent = (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/75 backdrop-blur-sm p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="AI Engine & Offline Model Manager"
      data-testid="ai-model-manager-modal"
    >
      <div className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#fbf8f1] text-stone-900 shadow-2xl border border-stone-300 overflow-hidden">
        {/* Sticky Header */}
        <div className="shrink-0 border-b border-stone-200 px-6 py-4 flex items-start justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-800">
              Phase 9 Hybrid Intelligence
            </span>
            <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-stone-900">
              AI Quiz &amp; Literary Tutor Engine
            </h2>
            <p className="mt-0.5 text-xs sm:text-sm text-stone-600">
              Choose cloud Gemini structured outputs, Chrome Built-in AI, zero-cost WebGPU local
              neural models, or our instant TF-IDF semantic analyzer.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Engine Manager"
            className="shrink-0 rounded-full p-2 text-stone-400 transition hover:bg-stone-200/70 hover:text-stone-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Independently Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {/* Active Capability Banner */}
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-2xl border border-stone-200 bg-white p-3">
              <span className="text-[11px] font-semibold uppercase text-stone-500">WebGPU</span>
              <p
                data-testid="webgpu-status-text"
                className="mt-0.5 text-xs font-bold text-stone-900"
              >
                {capabilities?.hasWebGpu ? 'Hardware GPU Ready' : 'Not Available on Browser'}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3">
              <span className="text-[11px] font-semibold uppercase text-stone-500">Chrome AI</span>
              <p className="mt-0.5 text-xs font-bold text-stone-900">
                {capabilities?.hasChromeAi ? 'Gemini Nano Active' : 'Not Detected'}
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3">
              <span className="text-[11px] font-semibold uppercase text-stone-500">
                Active Tier
              </span>
              <p
                data-testid="active-ai-tier-label"
                className="mt-0.5 text-xs font-bold text-amber-800"
              >
                {capabilities?.badgeLabel ?? 'Detecting...'}
              </p>
            </div>
          </div>

          {/* Mode Selector */}
          <div>
            <span className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
              Engine Routing Mode
            </span>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  {
                    id: 'auto',
                    title: 'Auto Capability Ladder',
                    desc: 'Gemini API -> Chrome AI -> Cached WebLLM -> Semantic TF-IDF',
                    icon: Sparkles,
                  },
                  {
                    id: 'webllm',
                    title: 'Local Neural AI (WebGPU)',
                    desc: '100% offline GPU model inside Web Worker',
                    icon: Brain,
                  },
                  {
                    id: 'gemini_api',
                    title: 'Gemini Cloud Structured API',
                    desc: `Instant (<2s) schema-enforced ${GEMINI_MODEL}`,
                    icon: Zap,
                  },
                  {
                    id: 'semantic',
                    title: 'Standard TF-IDF Engine',
                    desc: 'Zero download instant CPU conceptual extraction',
                    icon: Cpu,
                  },
                ] as const
              ).map(({ id, title, desc, icon: Icon }) => {
                const selected = config.mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`ai-mode-${id}`}
                    onClick={() => handleModeChange(id)}
                    className={`flex items-start gap-2.5 rounded-2xl border p-3 text-left transition cursor-pointer ${
                      selected
                        ? 'border-stone-900 bg-stone-900 text-amber-50 shadow-sm'
                        : 'border-stone-200 bg-white text-stone-900 hover:border-amber-600'
                    }`}
                  >
                    <Icon
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        selected ? 'text-amber-300' : 'text-amber-700'
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold">{title}</p>
                      <p
                        className={`mt-0.5 text-[11px] ${
                          selected ? 'text-amber-100/80' : 'text-stone-600'
                        }`}
                      >
                        {desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Option A: Local Neural AI (WebGPU) */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-stone-900">
                  Option A — One-Click Local Neural AI (WebGPU)
                </h3>
                <p className="text-xs text-stone-600">
                  Downloads once (~1.1 GB) to browser cache. Works 100% offline forever with zero
                  API fees.
                </p>
              </div>
              {capabilities?.webLlmCached && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Cached Offline Ready
                </span>
              )}
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {WEBLLM_MODELS.map((m) => {
                const active = config.webLlmModel === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={downloading}
                    onClick={() => handleModelSelect(m.id)}
                    className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                      active
                        ? 'border-amber-700 bg-amber-50/70'
                        : 'border-stone-200 bg-stone-50 hover:bg-stone-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-stone-900">{m.label}</span>
                      <span className="text-[11px] font-semibold text-amber-800">
                        {m.sizeLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-stone-600">{m.description}</p>
                  </button>
                );
              })}
            </div>

            {downloadProgress && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-amber-950">
                  <span>Downloading Local AI Brain</span>
                  <span>{Math.round(downloadProgress.progress * 100)}%</span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-amber-200">
                  <div
                    className="h-full rounded-full bg-amber-700 transition-all"
                    style={{ width: `${Math.round(downloadProgress.progress * 100)}%` }}
                  />
                </div>
                <p className="mt-1 truncate text-[11px] text-amber-800">{downloadProgress.text}</p>
              </div>
            )}

            {errorMsg && (
              <p
                data-testid="webllm-error-banner"
                className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 break-words"
              >
                {errorMsg}
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="download-webllm-btn"
                disabled={downloading}
                onClick={() => void handleDownloadModel()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-800 px-4 py-2 text-xs font-bold text-white hover:bg-amber-900 disabled:opacity-45 cursor-pointer"
              >
                {downloading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {downloading
                  ? 'Downloading...'
                  : capabilities?.webLlmCached
                    ? 'Warm Up Cached Model'
                    : 'Download & Cache Local AI'}
              </button>

              <button
                type="button"
                data-testid="clear-webllm-btn"
                disabled={downloading}
                onClick={() => void handleClearCache()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear Cached Model
              </button>
            </div>

            {storageInfo && (
              <p
                data-testid="storage-quota-readout"
                className="mt-2.5 text-[11px] text-stone-500"
              >
                Browser Storage: {storageInfo.usageMb} MB used
                {storageInfo.quotaMb > 0 ? ` of ${(storageInfo.quotaMb / 1024).toFixed(1)} GB quota` : ''}
                {storageInfo.persisted ? ' · Persistent storage granted' : ''}
              </p>
            )}
          </div>

          {/* Option B: Free Google AI Studio Key */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-amber-700" />
              <h3 className="text-sm font-bold text-stone-900">
                Option B — Connect Free Google AI Studio Key
              </h3>
            </div>
            <p className="mt-1 text-xs text-stone-600">
              Stored only in this browser ({rememberKey ? 'localStorage' : 'sessionStorage'}). Create
              a key restricted to the Generative Language API in Google AI Studio.
            </p>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="password"
                data-testid="gemini-api-key-input"
                value={geminiDraft}
                onChange={(e) => setGeminiDraft(e.target.value)}
                placeholder="Paste Google AI Studio Gemini API key..."
                className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400"
              />
              <button
                type="button"
                data-testid="save-gemini-key-btn"
                onClick={handleSaveGeminiKey}
                className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-bold text-amber-50 hover:bg-stone-800 cursor-pointer"
              >
                Save Key
              </button>
            </div>
            <label className="mt-2.5 flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={rememberKey}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setRememberKey(checked);
                  writeGeminiKey(keyUserId, geminiDraft, checked);
                }}
                className="rounded border-stone-300 text-amber-700"
              />
              <span>Remember on this device (off = session only)</span>
            </label>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="shrink-0 border-t border-stone-200 px-6 py-3 flex justify-end bg-[#f5f0e6]">
          <button
            type="button"
            data-testid="ai-manager-done-btn"
            onClick={onClose}
            className="rounded-xl bg-stone-900 px-5 py-2 text-sm font-semibold text-amber-50 hover:bg-stone-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
}

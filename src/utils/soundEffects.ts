// Synthesized tactile board sounds via Web Audio API (100% offline, zero external files)

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => undefined);
  }
  return sharedAudioCtx;
}

function playTone(freq: number, durationMs: number, type: OscillatorType, gainVal = 0.08) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function playMoveSound() {
  playTone(220, 55, 'triangle', 0.08);
}

export function playCaptureSound() {
  playTone(155, 85, 'sawtooth', 0.07);
}

export function playCheckSound() {
  playTone(540, 110, 'sine', 0.09);
}

export function playGameOverSound() {
  playTone(330, 140, 'triangle', 0.08);
  window.setTimeout(() => playTone(440, 220, 'triangle', 0.08), 110);
}

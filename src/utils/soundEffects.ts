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

let ambientSource: AudioBufferSourceNode | null = null;
let ambientGain: GainNode | null = null;
let ambientThemeRunning: 'light' | 'sepia' | 'dark' | null = null;

export function stopAmbientSound(): void {
  if (ambientSource) {
    try {
      ambientSource.stop();
      ambientSource.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
    ambientSource = null;
  }
  if (ambientGain) {
    try {
      ambientGain.disconnect();
    } catch {
      // Ignore
    }
    ambientGain = null;
  }
  ambientThemeRunning = null;
}

export function setAmbientVolume(volume: number): void {
  if (!ambientGain || !sharedAudioCtx) return;
  const clamped = Math.max(0, Math.min(1, volume));
  try {
    ambientGain.gain.setTargetAtTime(clamped * 0.12, sharedAudioCtx.currentTime, 0.05);
  } catch {
    // Ignore
  }
}

export function startAmbientSound(theme: 'light' | 'sepia' | 'dark', volume = 0.5): boolean {
  if (theme === 'light') {
    stopAmbientSound();
    return false;
  }
  const ctx = getAudioContext();
  if (!ctx) return false;

  if (ambientThemeRunning === theme && ambientSource) {
    setAmbientVolume(volume);
    return true;
  }

  stopAmbientSound();

  try {
    const sampleRate = ctx.sampleRate || 44100;
    const length = sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (theme === 'sepia') {
      // Soft pink-ish noise for rain
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.12;
      }
    } else {
      // Fireplace crackle impulses + warm low rumble
      let rumble = 0;
      for (let i = 0; i < length; i++) {
        rumble = rumble * 0.985 + (Math.random() * 2 - 1) * 0.04;
        const crackle = Math.random() < 0.0025 ? (Math.random() * 2 - 1) * 0.9 : 0;
        data[i] = rumble + crackle;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = theme === 'sepia' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(theme === 'sepia' ? 950 : 1200, ctx.currentTime);

    const gain = ctx.createGain();
    const clamped = Math.max(0, Math.min(1, volume));
    gain.gain.setValueAtTime(clamped * 0.12, ctx.currentTime);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    ambientSource = src;
    ambientGain = gain;
    ambientThemeRunning = theme;
    return true;
  } catch {
    stopAmbientSound();
    return false;
  }
}

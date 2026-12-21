export type FocusSoundId = 'rain' | 'brown' | 'drone' | 'waves';

export interface FocusSoundOption {
  id: FocusSoundId;
  label: string;
  description: string;
}

export const FOCUS_SOUND_OPTIONS: FocusSoundOption[] = [
  { id: 'rain', label: 'Soft Rain', description: 'Gentle filtered rain wash' },
  { id: 'brown', label: 'Brown Noise', description: 'Deep calm study rumble' },
  { id: 'drone', label: 'Warm Pad', description: 'Slow harmonic library hum' },
  { id: 'waves', label: 'Slow Waves', description: 'Rhythmic 11-second swell' },
];

const PREFS_KEY = 'testforge_focus_sound_v1';

export interface FocusSoundPrefs {
  soundId: FocusSoundId;
  volume: number; // 0 to 1
}

export function loadFocusSoundPrefs(): FocusSoundPrefs {
  if (typeof window === 'undefined') return { soundId: 'rain', volume: 0.35 };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FocusSoundPrefs>;
      const soundId: FocusSoundId =
        parsed.soundId === 'rain' ||
        parsed.soundId === 'brown' ||
        parsed.soundId === 'drone' ||
        parsed.soundId === 'waves'
          ? parsed.soundId
          : 'rain';
      const volume =
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.35;
      return { soundId, volume };
    }
  } catch {
    // ignore
  }
  return { soundId: 'rain', volume: 0.35 };
}

export function saveFocusSoundPrefs(prefs: FocusSoundPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

function createNoiseBuffer(
  ctx: AudioContext,
  type: 'pink' | 'brown',
  seconds = 4
): AudioBuffer {
  const length = ctx.sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (type === 'brown') {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 3.2;
    }
  } else {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
      b6 = white * 0.115926;
    }
  }

  return buffer;
}

class FocusAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private currentSound: FocusSoundId | null = null;
  private currentVolume = 0.35;
  private isPlaying = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  private clearActiveNodes() {
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
      } catch {
        // already stopped
      }
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    }
    this.activeNodes = [];
  }

  private buildGraph(ctx: AudioContext, dest: GainNode, soundId: FocusSoundId) {
    if (soundId === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'pink', 5);
      src.loop = true;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 220;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1150;

      const gain = ctx.createGain();
      gain.gain.value = 0.65;

      // Ultra-slow subtle breeze modulation
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 220;
      lfo.connect(lfoGain);
      lfoGain.connect(lowpass.frequency);

      src.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(dest);

      src.start();
      lfo.start();
      this.activeNodes.push(src, highpass, lowpass, gain, lfo, lfoGain);
    } else if (soundId === 'brown') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'brown', 5);
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 420;

      const gain = ctx.createGain();
      gain.gain.value = 0.8;

      src.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(dest);

      src.start();
      this.activeNodes.push(src, lowpass, gain);
    } else if (soundId === 'waves') {
      const src = ctx.createBufferSource();
      src.buffer = createNoiseBuffer(ctx, 'brown', 6);
      src.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 520;

      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.42;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.09; // ~11s calm breathing wave cycle
      const lfoAmp = ctx.createGain();
      lfoAmp.gain.value = 0.34;
      const lfoFilter = ctx.createGain();
      lfoFilter.gain.value = 360;

      lfo.connect(lfoAmp);
      lfoAmp.connect(waveGain.gain);
      lfo.connect(lfoFilter);
      lfoFilter.connect(lowpass.frequency);

      src.connect(lowpass);
      lowpass.connect(waveGain);
      waveGain.connect(dest);

      src.start();
      lfo.start();
      this.activeNodes.push(src, lowpass, waveGain, lfo, lfoAmp, lfoFilter);
    } else {
      // Warm harmonic library drone (C2, G2, D3 very soft low-passed sine pad)
      const freqs = [130.81, 196.0, 293.66];
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 460;

      const padGain = ctx.createGain();
      padGain.gain.value = 0.28;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.06;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.07;
      lfo.connect(lfoGain);
      lfoGain.connect(padGain.gain);

      padFilter.connect(padGain);
      padGain.connect(dest);
      lfo.start();
      this.activeNodes.push(padFilter, padGain, lfo, lfoGain);

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f + (idx === 1 ? 0.35 : idx === 2 ? -0.25 : 0);
        const oscGain = ctx.createGain();
        oscGain.gain.value = idx === 0 ? 0.55 : idx === 1 ? 0.35 : 0.2;
        osc.connect(oscGain);
        oscGain.connect(padFilter);
        osc.start();
        this.activeNodes.push(osc, oscGain);
      });
    }
  }

  async start(soundId: FocusSoundId, volume: number): Promise<void> {
    this.currentVolume = Math.max(0, Math.min(1, volume));
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (!this.masterGain) return;

    if (this.currentSound !== soundId || !this.isPlaying) {
      this.clearActiveNodes();
      this.currentSound = soundId;
      this.buildGraph(ctx, this.masterGain, soundId);
    }

    this.isPlaying = true;
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.currentVolume * 0.45, now, 0.35);
  }

  stop(): void {
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;
    this.isPlaying = false;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0, now, 0.22);

    const nodesSnapshot = [...this.activeNodes];
    this.activeNodes = [];
    window.setTimeout(() => {
      if (!this.isPlaying) {
        for (const node of nodesSnapshot) {
          try {
            if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
              (node as OscillatorNode).stop();
            }
          } catch {
            // ignore
          }
          try {
            node.disconnect();
          } catch {
            // ignore
          }
        }
      }
    }, 850);
  }

  setVolume(volume: number): void {
    this.currentVolume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain && this.isPlaying) {
      this.masterGain.gain.setTargetAtTime(this.currentVolume * 0.45, this.ctx.currentTime, 0.08);
    }
  }
}

export const focusAudio = new FocusAudioEngine();

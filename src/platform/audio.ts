export type SfxKind =
  | 'attack'
  | 'hit'
  | 'dash'
  | 'technique'
  | 'artifact'
  | 'damage'
  | 'boon'
  | 'breakthrough';

export interface AudioParamLike {
  setValueAtTime(value: number, startTime: number): void;
  exponentialRampToValueAtTime(value: number, endTime: number): void;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): void;
}

export interface OscillatorLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface GainLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface BufferSourceLike extends AudioNodeLike {
  buffer: unknown;
  start(when?: number): void;
}

export interface AudioContextLike {
  state: AudioContextState | string;
  currentTime: number;
  destination: AudioNodeLike;
  resume(): Promise<void> | void;
  close(): Promise<void> | void;
  createOscillator(): OscillatorLike;
  createGain(): GainLike;
  createBuffer(numOfChannels: number, length: number, sampleRate: number): unknown;
  createBufferSource(): BufferSourceLike;
}

export type AudioContextLikeCtor = new () => AudioContextLike;

export interface AudioController {
  unlock(): boolean;
  play(kind: SfxKind): void;
  isUnlocked(): boolean;
  isMuted(): boolean;
  setMuted(muted: boolean): void;
  toggleMute(): boolean;
  dispose(): void;
}

export interface AudioControllerOptions {
  AudioContextCtor?: AudioContextLikeCtor;
  target?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

interface ToneStep {
  type: OscillatorType;
  fromHz: number;
  toHz: number;
  delay: number;
  duration: number;
  gain: number;
}

const SFX_SPEC: Record<SfxKind, readonly ToneStep[]> = {
  attack: [{ type: 'triangle', fromHz: 360, toHz: 150, delay: 0, duration: 0.07, gain: 0.08 }],
  hit: [{ type: 'triangle', fromHz: 170, toHz: 65, delay: 0, duration: 0.065, gain: 0.1 }],
  dash: [{ type: 'sine', fromHz: 480, toHz: 860, delay: 0, duration: 0.085, gain: 0.07 }],
  technique: [{ type: 'triangle', fromHz: 440, toHz: 660, delay: 0, duration: 0.15, gain: 0.1 }],
  artifact: [{ type: 'sine', fromHz: 290, toHz: 435, delay: 0, duration: 0.19, gain: 0.1 }],
  damage: [{ type: 'sawtooth', fromHz: 150, toHz: 55, delay: 0, duration: 0.11, gain: 0.09 }],
  boon: [
    { type: 'sine', fromHz: 523.25, toHz: 523.25, delay: 0, duration: 0.08, gain: 0.09 },
    { type: 'sine', fromHz: 659.25, toHz: 659.25, delay: 0.07, duration: 0.11, gain: 0.09 },
  ],
  breakthrough: [
    { type: 'sine', fromHz: 392, toHz: 392, delay: 0, duration: 0.1, gain: 0.1 },
    { type: 'sine', fromHz: 523.25, toHz: 523.25, delay: 0.09, duration: 0.1, gain: 0.1 },
    { type: 'sine', fromHz: 783.99, toHz: 783.99, delay: 0.18, duration: 0.16, gain: 0.11 },
  ],
};

function resolveAudioContextCtor(override?: AudioContextLikeCtor): AudioContextLikeCtor | undefined {
  if (override) return override;
  if (typeof window === 'undefined') return undefined;
  const win = window as unknown as {
    AudioContext?: AudioContextLikeCtor;
    webkitAudioContext?: AudioContextLikeCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext;
}

/** Creates a Web Audio SFX controller that unlocks cleanly on the first user gesture. */
export function createAudioController(options: AudioControllerOptions = {}): AudioController {
  const ctor = resolveAudioContextCtor(options.AudioContextCtor);
  const target =
    options.target ??
    (typeof window !== 'undefined' ? window : undefined);

  let ctx: AudioContextLike | null = null;
  let unlocked = false;
  let muted = false;
  let disposed = false;

  function unlock(): boolean {
    if (disposed || !ctor) return false;
    try {
      if (!ctx) {
        ctx = new ctor();
        // Play a 1-sample silent buffer so iOS Safari unlocks Web Audio reliably on first tap.
        const buffer = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
      }
      if (ctx.state === 'suspended') {
        void Promise.resolve(ctx.resume()).catch(() => {});
      }
      unlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  function handleGesture(): void {
    if (!unlocked || ctx?.state === 'suspended') {
      unlock();
    }
  }

  if (target) {
    target.addEventListener('pointerdown', handleGesture, { capture: true, passive: true });
    target.addEventListener('touchstart', handleGesture, { capture: true, passive: true });
    target.addEventListener('keydown', handleGesture, { capture: true, passive: true });
  }

  function play(kind: SfxKind): void {
    if (disposed || muted || !unlocked || !ctx || ctx.state === 'suspended') {
      return;
    }
    try {
      const now = ctx.currentTime;
      for (const step of SFX_SPEC[kind]) {
        const start = now + step.delay;
        const end = start + step.duration;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = step.type;
        osc.frequency.setValueAtTime(step.fromHz, start);
        if (step.toHz !== step.fromHz) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, step.toHz), end);
        }
        gain.gain.setValueAtTime(step.gain, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, end);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(end);
      }
    } catch {
      // Ignore transient Web Audio scheduling failures in headless/restricted environments.
    }
  }

  function setMuted(next: boolean): void {
    muted = next;
  }

  function toggleMute(): boolean {
    muted = !muted;
    return muted;
  }

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    if (target) {
      target.removeEventListener('pointerdown', handleGesture, { capture: true });
      target.removeEventListener('touchstart', handleGesture, { capture: true });
      target.removeEventListener('keydown', handleGesture, { capture: true });
    }
    if (ctx) {
      try {
        void Promise.resolve(ctx.close()).catch(() => {});
      } catch {
        // Ignore close errors.
      }
      ctx = null;
    }
    unlocked = false;
  }

  return {
    unlock,
    play,
    isUnlocked: () => unlocked,
    isMuted: () => muted,
    setMuted,
    toggleMute,
    dispose,
  };
}

import { describe, expect, it } from 'vitest';
import {
  createAudioController,
  type AudioContextLike,
  type AudioContextLikeCtor,
} from '../../src/platform/audio';

function createFakeAudioEnv() {
  const createdContexts: Array<{
    state: string;
    oscillators: number;
    resumeCalls: number;
    closeCalls: number;
    silentStarts: number;
  }> = [];

  class FakeAudioContext implements AudioContextLike {
    state = 'suspended';
    currentTime = 1.0;
    destination = { connect() {} };
    private readonly record = {
      state: 'suspended',
      oscillators: 0,
      resumeCalls: 0,
      closeCalls: 0,
      silentStarts: 0,
    };

    constructor() {
      createdContexts.push(this.record);
    }

    resume(): Promise<void> {
      this.record.resumeCalls += 1;
      this.state = 'running';
      this.record.state = 'running';
      return Promise.resolve();
    }

    close(): Promise<void> {
      this.record.closeCalls += 1;
      this.state = 'closed';
      this.record.state = 'closed';
      return Promise.resolve();
    }

    createOscillator() {
      this.record.oscillators += 1;
      return {
        type: 'sine' as OscillatorType,
        frequency: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
        start() {},
        stop() {},
      };
    }

    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
      };
    }

    createBuffer() {
      return {};
    }

    createBufferSource() {
      const record = this.record;
      return {
        buffer: null as unknown,
        connect() {},
        start() {
          record.silentStarts += 1;
        },
      };
    }
  }

  return {
    FakeAudioContext: FakeAudioContext as unknown as AudioContextLikeCtor,
    createdContexts,
  };
}

describe('Web Audio unlock and SFX controller', () => {
  it('stays locked until unlock(), resumes context once, and synthesizes SFX', () => {
    const env = createFakeAudioEnv();
    const audio = createAudioController({ AudioContextCtor: env.FakeAudioContext });

    expect(audio.isUnlocked()).toBe(false);
    audio.play('attack');
    expect(env.createdContexts.length).toBe(0);

    expect(audio.unlock()).toBe(true);
    expect(audio.isUnlocked()).toBe(true);
    expect(env.createdContexts.length).toBe(1);
    expect(env.createdContexts[0]!.silentStarts).toBe(1);
    expect(env.createdContexts[0]!.resumeCalls).toBe(1);

    audio.play('attack');
    audio.play('dash');
    audio.play('breakthrough');
    // attack (1) + dash (1) + breakthrough (3 chord tones) = 5 oscillators
    expect(env.createdContexts[0]!.oscillators).toBe(5);

    expect(audio.toggleMute()).toBe(true);
    expect(audio.isMuted()).toBe(true);
    audio.play('boon');
    expect(env.createdContexts[0]!.oscillators).toBe(5);

    audio.setMuted(false);
    audio.play('boon');
    expect(env.createdContexts[0]!.oscillators).toBe(7);

    audio.dispose();
    expect(env.createdContexts[0]!.closeCalls).toBe(1);
  });

  it('degrades gracefully when AudioContext is unavailable', () => {
    const audio = createAudioController({});
    expect(audio.unlock()).toBe(false);
    expect(audio.isUnlocked()).toBe(false);
    expect(() => audio.play('attack')).not.toThrow();
    expect(() => audio.dispose()).not.toThrow();
  });
});

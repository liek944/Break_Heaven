import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_DELTA_MS,
  DEFAULT_MAX_STEPS,
  FIXED_DT,
  FIXED_DT_MS,
  FIXED_HZ,
  createFixedTimestepLoop,
} from '../../src/sim/loop';
import { createSeededRng } from '../../src/sim/rng';

describe('createSeededRng', () => {
  it('replays identical sequences for the same seed and diverges for different seeds', () => {
    const a = createSeededRng(1337);
    const b = createSeededRng(1337);
    const c = createSeededRng(7331);

    const seqA = Array.from({ length: 12 }, () => a.next());
    const seqB = Array.from({ length: 12 }, () => b.next());
    const seqC = Array.from({ length: 12 }, () => c.next());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    expect(a.getState()).toBe(b.getState());
  });

  it('produces bounded [0, 1) floats, inclusive int bounds, float ranges, and deterministic picks', () => {
    const rngA = createSeededRng(42);
    const rngB = createSeededRng(42);
    const items = ['sword', 'spear', 'palm', 'talisman'] as const;

    for (let i = 0; i < 200; i += 1) {
      const n = rngA.next();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);

      const roll = rngA.int(-3, 5);
      expect(Number.isInteger(roll)).toBe(true);
      expect(roll).toBeGreaterThanOrEqual(-3);
      expect(roll).toBeLessThanOrEqual(5);

      const flt = rngA.range(2.5, 7.5);
      expect(flt).toBeGreaterThanOrEqual(2.5);
      expect(flt).toBeLessThan(7.5);

      const chosenA = rngA.pick(items);
      rngB.next();
      rngB.int(-3, 5);
      rngB.range(2.5, 7.5);
      const chosenB = rngB.pick(items);
      expect(chosenA).toBe(chosenB);
      expect(items).toContain(chosenA);
    }

    expect(createSeededRng(99).int(7, 7)).toBe(7);
  });

  it('throws RangeError on invalid bounds or empty pick array', () => {
    const rng = createSeededRng(1);
    expect(() => rng.int(5, 2)).toThrow(RangeError);
    expect(() => rng.int(1.2, 5)).toThrow(RangeError);
    expect(() => rng.range(10, 2)).toThrow(RangeError);
    expect(() => rng.range(Number.NaN, 1)).toThrow(RangeError);
    expect(() => rng.pick([])).toThrow(RangeError);
  });
});

describe('createFixedTimestepLoop', () => {
  it('runs exact 60 Hz steps without float-drift missed ticks', () => {
    expect(FIXED_HZ).toBe(60);
    expect(FIXED_DT).toBeCloseTo(1 / 60, 12);
    expect(DEFAULT_MAX_DELTA_MS).toBe(250);
    expect(DEFAULT_MAX_STEPS).toBe(5);

    const loop = createFixedTimestepLoop();
    const ticks: number[] = [];

    // 3 * (1000 / 60) = 50ms: must execute 3 steps cleanly
    const res = loop.advance(50, (info) => {
      ticks.push(info.tick);
      expect(info.dt).toBe(FIXED_DT);
      expect(info.dtMs).toBe(FIXED_DT_MS);
    });

    expect(res.steps).toBe(3);
    expect(res.tick).toBe(3);
    expect(res.alpha).toBe(0);
    expect(res.droppedMs).toBe(0);
    expect(ticks).toEqual([1, 2, 3]);

    for (let i = 0; i < 57; i += 1) {
      loop.advance(FIXED_DT_MS, () => {});
    }
    expect(loop.tick).toBe(60);
    expect(loop.simTimeMs).toBeCloseTo(1000, 9);
  });

  it('accumulates sub-step deltas and exposes interpolation alpha', () => {
    const loop = createFixedTimestepLoop({ stepMs: 10 });
    const first = loop.advance(4, () => {});
    expect(first.steps).toBe(0);
    expect(first.alpha).toBeCloseTo(0.4, 6);

    const second = loop.advance(8, () => {});
    expect(second.steps).toBe(1);
    expect(second.tick).toBe(1);
    expect(second.alpha).toBeCloseTo(0.2, 6);
  });

  it('replays deterministically across different frame chunkings when total time and RNG seed match', () => {
    function runSim(frameDeltas: number[], seed: number) {
      const loop = createFixedTimestepLoop({ stepMs: 16 });
      const rng = createSeededRng(seed);
      let pos = 0;
      let vel = 0;

      for (const delta of frameDeltas) {
        loop.advance(delta, (info) => {
          vel += (rng.next() - 0.5) * 10 * info.dt;
          pos += vel * info.dt;
        });
      }

      return { tick: loop.tick, simTimeMs: loop.simTimeMs, pos, vel, rngState: rng.getState() };
    }

    const steady = runSim(Array.from({ length: 20 }, () => 16), 9001); // 320ms
    const jittery = runSim([8, 24, 12, 20, 32, 16, 48, 4, 28, 32, 32, 32, 32], 9001); // 320ms

    expect(jittery).toEqual(steady);
  });

  it('ignores non-positive or non-finite deltas and clamps hitches via maxDeltaMs and maxSteps', () => {
    const loop = createFixedTimestepLoop({ stepMs: 10, maxDeltaMs: 45, maxSteps: 3 });

    expect(loop.advance(0, () => {}).steps).toBe(0);
    expect(loop.advance(-15, () => {}).steps).toBe(0);
    expect(loop.advance(Number.NaN, () => {}).steps).toBe(0);
    expect(loop.advance(Number.POSITIVE_INFINITY, () => {}).steps).toBe(0);

    // 100ms clamped to 45ms -> 55ms dropped immediately, 3 steps run (30ms), remaining 15ms dropped on cap
    const hitch = loop.advance(100, () => {});
    expect(hitch.steps).toBe(3);
    expect(hitch.tick).toBe(3);
    expect(hitch.alpha).toBe(0);
    expect(hitch.droppedMs).toBeCloseTo(70, 9);
    expect(loop.accumulatorMs).toBe(0);

    loop.reset();
    expect(loop.tick).toBe(0);
    expect(loop.accumulatorMs).toBe(0);
    expect(loop.simTimeMs).toBe(0);
  });

  it('validates loop configuration options', () => {
    expect(() => createFixedTimestepLoop({ stepMs: 0 })).toThrow(RangeError);
    expect(() => createFixedTimestepLoop({ stepMs: -1 })).toThrow(RangeError);
    expect(() => createFixedTimestepLoop({ maxDeltaMs: -5 })).toThrow(RangeError);
    expect(() => createFixedTimestepLoop({ maxSteps: 0 })).toThrow(RangeError);
    expect(() => createFixedTimestepLoop({ maxSteps: 1.5 })).toThrow(RangeError);
  });
});

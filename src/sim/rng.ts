/** Deterministic pseudo-random number generator interface for headless simulation. */
export interface Rng {
  /** Returns a float in [0, 1). */
  next(): number;
  /** Returns an integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** Returns a float in [min, max). */
  range(min: number, max: number): number;
  /** Returns a deterministic element from a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Returns the current unsigned 32-bit internal state. */
  getState(): number;
}

/**
 * Creates a deterministic 32-bit seeded PRNG (Mulberry32).
 * Inject into simulation systems instead of Math.random() for replayability.
 */
export function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(min: number, max: number): number {
    if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
      throw new RangeError(`Invalid integer range [${min}, ${max}].`);
    }
    return min + Math.floor(next() * (max - min + 1));
  }

  function range(min: number, max: number): number {
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
      throw new RangeError(`Invalid float range [${min}, ${max}].`);
    }
    return min + next() * (max - min);
  }

  function pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RangeError('Cannot pick from an empty array.');
    }
    return items[Math.floor(next() * items.length)]!;
  }

  function getState(): number {
    return state;
  }

  return { next, int, range, pick, getState };
}

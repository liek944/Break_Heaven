export const FIXED_HZ = 60;
export const FIXED_DT = 1 / FIXED_HZ;
export const FIXED_DT_MS = 1000 / FIXED_HZ;
export const DEFAULT_MAX_DELTA_MS = 250;
export const DEFAULT_MAX_STEPS = 5;

const STEP_EPSILON_MS = 1e-9;

export interface LoopOptions {
  /** Fixed simulation step duration in milliseconds. Defaults to 1000/60. */
  stepMs?: number;
  /** Maximum frame delta accepted before clamping hitches. Defaults to 250ms. */
  maxDeltaMs?: number;
  /** Maximum fixed steps executed per advance call before dropping excess backlog. Defaults to 5. */
  maxSteps?: number;
}

export interface StepInfo {
  tick: number;
  dt: number;
  dtMs: number;
  simTimeMs: number;
}

export interface AdvanceResult {
  steps: number;
  tick: number;
  alpha: number;
  simTimeMs: number;
  droppedMs: number;
}

export interface FixedTimestepLoop {
  advance(deltaMs: number, onStep: (info: StepInfo) => void): AdvanceResult;
  reset(): void;
  readonly tick: number;
  readonly accumulatorMs: number;
  readonly simTimeMs: number;
  readonly stepMs: number;
}

/**
 * Creates a deterministic fixed-timestep accumulator loop (default 60 Hz)
 * with hitch clamping and spiral-of-death protection.
 */
export function createFixedTimestepLoop(options: LoopOptions = {}): FixedTimestepLoop {
  const stepMs = options.stepMs ?? FIXED_DT_MS;
  const maxDeltaMs = options.maxDeltaMs ?? DEFAULT_MAX_DELTA_MS;
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;

  if (!Number.isFinite(stepMs) || stepMs <= 0) {
    throw new RangeError(`Invalid stepMs (${stepMs}); must be finite and > 0.`);
  }
  if (!Number.isFinite(maxDeltaMs) || maxDeltaMs < 0) {
    throw new RangeError(`Invalid maxDeltaMs (${maxDeltaMs}); must be finite and >= 0.`);
  }
  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new RangeError(`Invalid maxSteps (${maxSteps}); must be an integer >= 1.`);
  }

  let tick = 0;
  let accumulatorMs = 0;
  let simTimeMs = 0;

  function advance(deltaMs: number, onStep: (info: StepInfo) => void): AdvanceResult {
    if (!Number.isFinite(deltaMs) || deltaMs <= 0) {
      return {
        steps: 0,
        tick,
        alpha: Math.min(1, Math.max(0, accumulatorMs / stepMs)),
        simTimeMs,
        droppedMs: 0,
      };
    }

    let droppedMs = 0;
    let clampedDeltaMs = deltaMs;
    if (clampedDeltaMs > maxDeltaMs) {
      droppedMs += clampedDeltaMs - maxDeltaMs;
      clampedDeltaMs = maxDeltaMs;
    }

    accumulatorMs += clampedDeltaMs;
    let steps = 0;
    const dt = stepMs / 1000;

    while (accumulatorMs + STEP_EPSILON_MS >= stepMs && steps < maxSteps) {
      accumulatorMs -= stepMs;
      if (accumulatorMs < 0) {
        accumulatorMs = 0;
      }
      tick += 1;
      steps += 1;
      simTimeMs = tick * stepMs;
      onStep({ tick, dt, dtMs: stepMs, simTimeMs });
    }

    if (steps === maxSteps && accumulatorMs + STEP_EPSILON_MS >= stepMs) {
      droppedMs += accumulatorMs;
      accumulatorMs = 0;
    }

    return {
      steps,
      tick,
      alpha: Math.min(1, Math.max(0, accumulatorMs / stepMs)),
      simTimeMs,
      droppedMs,
    };
  }

  function reset(): void {
    tick = 0;
    accumulatorMs = 0;
    simTimeMs = 0;
  }

  return {
    advance,
    reset,
    get tick() {
      return tick;
    },
    get accumulatorMs() {
      return accumulatorMs;
    },
    get simTimeMs() {
      return simTimeMs;
    },
    get stepMs() {
      return stepMs;
    },
  };
}

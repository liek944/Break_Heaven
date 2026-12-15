import { describe, expect, it } from 'vitest';
import { createCombatSim, type CombatInput } from '../../src/sim/combat';
import {
  DEFAULT_CHAMBER_BOUNDS,
  clampToChamber,
  isoDepth,
  isoToWorld,
  screenDirToWorld,
  worldToIso,
} from '../../src/sim/iso';
import { FIXED_DT } from '../../src/sim/loop';

const IDLE_INPUT: CombatInput = {
  moveX: 0,
  moveY: 0,
  attack: false,
  dash: false,
  technique: false,
  artifact: false,
};

function makeInput(overrides: Partial<CombatInput> = {}): CombatInput {
  return { ...IDLE_INPUT, ...overrides };
}

describe('isometric projection and chamber bounds', () => {
  it('round-trips worldToIso and isoToWorld accurately and orders isoDepth with screen Y', () => {
    const samples = [
      { x: 0, y: 0 },
      { x: 3.5, y: -2.25 },
      { x: -4.1, y: 5.75 },
      { x: 6, y: 6 },
    ];

    for (const pt of samples) {
      const iso = worldToIso(pt.x, pt.y);
      const back = isoToWorld(iso.x, iso.y);
      expect(back.x).toBeCloseTo(pt.x, 10);
      expect(back.y).toBeCloseTo(pt.y, 10);
    }

    const front = worldToIso(2, 3);
    const back = worldToIso(1, 1);
    expect(front.y).toBeGreaterThan(back.y);
    expect(isoDepth(2, 3)).toBeGreaterThan(isoDepth(1, 1));
  });

  it('maps screen directions to aligned world vectors and clamps magnitude to 1', () => {
    expect(screenDirToWorld(0, 0)).toEqual({ x: 0, y: 0 });

    const rightWorld = screenDirToWorld(1, 0);
    const rightIso = worldToIso(rightWorld.x, rightWorld.y);
    expect(rightIso.x).toBeGreaterThan(0);
    expect(rightIso.y).toBeCloseTo(0, 10);
    expect(Math.hypot(rightWorld.x, rightWorld.y)).toBeCloseTo(1, 10);

    const downWorld = screenDirToWorld(0, 1);
    const downIso = worldToIso(downWorld.x, downWorld.y);
    expect(downIso.x).toBeCloseTo(0, 10);
    expect(downIso.y).toBeGreaterThan(0);

    const over = screenDirToWorld(3, 4);
    expect(Math.hypot(over.x, over.y)).toBeCloseTo(1, 10);
  });

  it('clamps circular actors inside all four chamber walls', () => {
    const r = 0.4;
    const left = clampToChamber(-10, 0, r, DEFAULT_CHAMBER_BOUNDS);
    expect(left).toEqual({ x: -5.6, y: 0, collided: true });

    const right = clampToChamber(10, 0, r, DEFAULT_CHAMBER_BOUNDS);
    expect(right).toEqual({ x: 5.6, y: 0, collided: true });

    const top = clampToChamber(0, -10, r, DEFAULT_CHAMBER_BOUNDS);
    expect(top).toEqual({ x: 0, y: -5.6, collided: true });

    const bottom = clampToChamber(0, 10, r, DEFAULT_CHAMBER_BOUNDS);
    expect(bottom).toEqual({ x: 0, y: 5.6, collided: true });

    const inside = clampToChamber(1, -2, r, DEFAULT_CHAMBER_BOUNDS);
    expect(inside).toEqual({ x: 1, y: -2, collided: false });
  });
});

describe('createCombatSim', () => {
  it('replays deterministically for identical seed and input sequence', () => {
    const script: CombatInput[] = Array.from({ length: 45 }, (_, idx) =>
      makeInput({
        moveX: idx < 20 ? 1 : -0.4,
        moveY: idx % 5 === 0 ? 0.5 : 0,
        attack: idx === 5 || idx === 22,
        dash: idx === 12,
        technique: idx === 30,
      }),
    );

    function runOnce(seed: number) {
      const sim = createCombatSim({ seed });
      for (const inp of script) {
        sim.step(inp, FIXED_DT);
      }
      return sim.getSnapshot();
    }

    expect(runOnce(777)).toEqual(runOnce(777));
    expect(runOnce(777)).not.toEqual(runOnce(888));
  });

  it('moves the player and clamps position at chamber boundaries', () => {
    const sim = createCombatSim({ spawnInitialWave: false });
    for (let i = 0; i < 180; i += 1) {
      sim.step(makeInput({ moveX: 0, moveY: 1 }), FIXED_DT);
    }
    const snap = sim.getSnapshot();
    expect(snap.player.x).toBeCloseTo(snap.bounds.maxX - snap.player.radius, 5);
    expect(snap.player.y).toBeCloseTo(snap.bounds.maxY - snap.player.radius, 5);
  });

  it('advances 3-hit melee combo, resets after combo window expires, and applies hit-flash & knockback', () => {
    const sim = createCombatSim({ spawnInitialWave: false });
    sim.spawnEnemy('brute', 1.2, 0);

    sim.step(makeInput({ attack: true, aimX: 1, aimY: 0 }), FIXED_DT);
    let snap = sim.getSnapshot();
    expect(snap.player.comboStep).toBe(1);
    expect(snap.enemies[0]!.hp).toBe(110 - 18);
    expect(snap.enemies[0]!.hitFlashTimer).toBeGreaterThan(0);
    expect(snap.enemies[0]!.x).toBeGreaterThan(1.2);

    // Wait out combo1 cooldown (0.22s = 14 ticks) while staying inside combo window (0.55s).
    for (let i = 0; i < 15; i += 1) {
      sim.step(IDLE_INPUT, FIXED_DT);
    }
    sim.step(makeInput({ attack: true, aimX: 1, aimY: 0 }), FIXED_DT);
    snap = sim.getSnapshot();
    expect(snap.player.comboStep).toBe(2);
    expect(snap.enemies[0]!.hp).toBe(110 - 18 - 22);

    for (let i = 0; i < 15; i += 1) {
      sim.step(IDLE_INPUT, FIXED_DT);
    }
    sim.step(makeInput({ attack: true, aimX: 1, aimY: 0 }), FIXED_DT);
    snap = sim.getSnapshot();
    expect(snap.player.comboStep).toBe(3);
    expect(snap.enemies[0]!.hp).toBe(110 - 18 - 22 - 34);

    // Wait out cooldown + window -> next strike restarts at step 1.
    for (let i = 0; i < 40; i += 1) {
      sim.step(IDLE_INPUT, FIXED_DT);
    }
    sim.step(makeInput({ attack: true, aimX: 1, aimY: 0 }), FIXED_DT);
    expect(sim.getSnapshot().player.comboStep).toBe(1);
  });

  it('grants dash distance burst and i-frames that negate overlapping enemy damage', () => {
    function runEnemyHitCase(useDash: boolean): number {
      const sim = createCombatSim({ spawnInitialWave: false });
      sim.spawnEnemy('disciple', 1.1, 0);

      // Advance until enemy enters attack state.
      let dashed = false;
      for (let i = 0; i < 90; i += 1) {
        const before = sim.getSnapshot();
        const enemy = before.enemies[0]!;
        const shouldDash = useDash && !dashed && enemy.state === 'telegraph' && enemy.telegraphProgress > 0.7;
        if (shouldDash) {
          dashed = true;
        }
        sim.step(makeInput({ dash: shouldDash, moveX: shouldDash ? 0 : 0 }), FIXED_DT);
        if (enemy.state === 'attack') {
          break;
        }
      }
      return sim.getSnapshot().player.hp;
    }

    const hpWithoutDash = runEnemyHitCase(false);
    const hpWithDash = runEnemyHitCase(true);

    expect(hpWithoutDash).toBe(88);
    expect(hpWithDash).toBe(100);

    // Verify dash burst distance & cooldown
    const moveSim = createCombatSim({ spawnInitialWave: false });
    moveSim.step(makeInput({ dash: true, moveX: 1, moveY: 0 }), FIXED_DT);
    const afterDash = moveSim.getSnapshot();
    expect(afterDash.player.invulnTimer).toBeGreaterThan(0);
    expect(afterDash.player.dashCooldown).toBeGreaterThan(0);
    expect(Math.hypot(afterDash.player.x, afterDash.player.y)).toBeGreaterThan(0.15);
  });

  it('executes special technique and artifact AoE with cooldown enforcement', () => {
    const sim = createCombatSim({ spawnInitialWave: false });
    sim.spawnEnemy('brute', 1.5, 0);
    sim.spawnEnemy('brute', -1.8, 0);

    sim.step(makeInput({ technique: true }), FIXED_DT);
    let snap = sim.getSnapshot();
    expect(snap.enemies[0]!.hp).toBe(110 - 38);
    expect(snap.enemies[1]!.hp).toBe(110 - 38);
    expect(snap.player.techniqueCooldown).toBeGreaterThan(2.5);

    // Technique on cooldown must not fire again immediately.
    sim.step(makeInput({ technique: true }), FIXED_DT);
    expect(sim.getSnapshot().enemies[0]!.hp).toBe(110 - 38);

    // Artifact damages both and grants guard i-frames.
    sim.step(makeInput({ artifact: true }), FIXED_DT);
    snap = sim.getSnapshot();
    expect(snap.enemies[0]!.hp).toBe(110 - 38 - 24);
    expect(snap.player.invulnTimer).toBeGreaterThan(0.15);
    expect(snap.player.artifactCooldown).toBeGreaterThan(5.5);

    sim.step(makeInput({ artifact: true }), FIXED_DT);
    expect(sim.getSnapshot().enemies[0]!.hp).toBe(110 - 38 - 24);
  });

  it('runs enemy chase -> telegraph -> attack -> recover lifecycle and advances waves on clear', () => {
    const sim = createCombatSim({ spawnInitialWave: false });
    sim.spawnEnemy('disciple', 3.0, 0);
    const seenStates = new Set<string>();

    for (let i = 0; i < 160; i += 1) {
      sim.step(IDLE_INPUT, FIXED_DT);
      const enemy = sim.getSnapshot().enemies[0];
      if (enemy) {
        seenStates.add(enemy.state);
      }
    }

    expect(seenStates.has('chase')).toBe(true);
    expect(seenStates.has('telegraph')).toBe(true);
    expect(seenStates.has('attack')).toBe(true);
    expect(seenStates.has('recover')).toBe(true);

    // Verify wave clear and wave 2 spawn.
    const waveSim = createCombatSim({ seed: 42, spawnInitialWave: true });
    expect(waveSim.getSnapshot().wave).toBe(1);
    expect(waveSim.getSnapshot().enemies.length).toBe(3);

    // Move near enemies or pull them in and defeat wave 1.
    for (let t = 0; t < 360; t += 1) {
      const snap = waveSim.getSnapshot();
      const target = snap.enemies[0];
      let moveX = 0;
      let moveY = 0;
      let aimX = 1;
      let aimY = 0;
      if (target) {
        const isoTarget = worldToIso(target.x - snap.player.x, target.y - snap.player.y);
        moveX = isoTarget.x;
        moveY = isoTarget.y;
        aimX = target.x - snap.player.x;
        aimY = target.y - snap.player.y;
      }
      waveSim.step(
        makeInput({
          moveX,
          moveY,
          aimX,
          aimY,
          attack: t % 2 === 0,
          technique: t % 10 === 0,
        }),
        FIXED_DT,
      );
      if (waveSim.getSnapshot().wave >= 2) {
        break;
      }
    }

    const postWave = waveSim.getSnapshot();
    expect(postWave.kills).toBeGreaterThanOrEqual(3);
    expect(postWave.wave).toBeGreaterThanOrEqual(2);
    expect(postWave.enemies.length).toBeGreaterThan(0);
  });

  it('buffers attack and dash inputs across cooldowns and expires stale buffers', () => {
    const sim = createCombatSim({ spawnInitialWave: false });
    sim.spawnEnemy('brute', 1.2, 0);

    // Trigger combo1 (0.22s cooldown), wait 10 ticks (~0.167s), then buffer combo2.
    sim.step(makeInput({ attack: true, aimX: 1, aimY: 0 }), FIXED_DT);
    expect(sim.getSnapshot().player.comboStep).toBe(1);
    for (let i = 0; i < 10; i += 1) {
      sim.step(IDLE_INPUT, FIXED_DT);
    }
    sim.step(makeInput({ attack: true, aimX: 1, aimY: 0 }), FIXED_DT);
    expect(sim.getSnapshot().player.comboStep).toBe(1);

    for (let i = 0; i < 6; i += 1) {
      sim.step(IDLE_INPUT, FIXED_DT);
    }
    expect(sim.getSnapshot().player.comboStep).toBe(2);

    // Stale attack buffer pressed too early (>0.14s before ready) must expire without firing.
    const staleSim = createCombatSim({ spawnInitialWave: false });
    staleSim.step(makeInput({ dash: true, moveX: 1, moveY: 0 }), FIXED_DT);
    // Attack buffered on tick 2 while dash duration (0.16s) is still active -> should expire before dash finishes.
    staleSim.step(makeInput({ attack: true }), FIXED_DT);
    for (let i = 0; i < 12; i += 1) {
      staleSim.step(IDLE_INPUT, FIXED_DT);
    }
    expect(staleSim.getSnapshot().player.comboStep).toBe(0);

    // Dash input buffered near end of dash cooldown fires automatically when cooldown expires.
    const dashSim = createCombatSim({ spawnInitialWave: false });
    dashSim.step(makeInput({ dash: true, moveX: 1, moveY: 0 }), FIXED_DT);
    for (let i = 0; i < 23; i += 1) {
      dashSim.step(IDLE_INPUT, FIXED_DT);
    }
    dashSim.step(makeInput({ dash: true, moveX: 0, moveY: 1 }), FIXED_DT);
    expect(dashSim.getSnapshot().player.dashTimer).toBe(0);
    for (let i = 0; i < 6; i += 1) {
      dashSim.step(IDLE_INPUT, FIXED_DT);
    }
    expect(dashSim.getSnapshot().player.dashTimer).toBeGreaterThan(0);
  });

  it('auto-aims toward nearest in-range enemy when no explicit pointer aim is given', () => {
    const sim = createCombatSim({ spawnInitialWave: false });
    // Player starts facing +X (1, 0); enemy stands behind/to the side (-1.1, 0.9).
    sim.spawnEnemy('brute', -1.1, 0.9);
    sim.step(makeInput({ attack: true }), FIXED_DT);
    const snap = sim.getSnapshot();
    expect(snap.enemies[0]!.hp).toBe(110 - 18);
    expect(snap.player.facingX).toBeLessThan(0);

    // Moving away (+X world via screenDirToWorld(1, 0.5)) must NOT snap backward toward (-1.4, 0).
    const retreatSim = createCombatSim({ spawnInitialWave: false });
    retreatSim.spawnEnemy('brute', -1.4, 0);
    retreatSim.step(makeInput({ attack: true, moveX: 1, moveY: 0.5 }), FIXED_DT);
    expect(retreatSim.getSnapshot().enemies[0]!.hp).toBe(110);
    expect(retreatSim.getSnapshot().player.facingX).toBeGreaterThan(0);

    // Out-of-range enemy does not trigger auto-aim snap.
    const farSim = createCombatSim({ spawnInitialWave: false });
    farSim.spawnEnemy('brute', -5.0, 0);
    farSim.step(makeInput({ attack: true }), FIXED_DT);
    expect(farSim.getSnapshot().player.facingX).toBeGreaterThan(0);

    // Explicit aimX/aimY always overrides auto-aim.
    const manualSim = createCombatSim({ spawnInitialWave: false });
    manualSim.spawnEnemy('brute', -1.1, 0);
    manualSim.step(makeInput({ attack: true, aimX: 1, aimY: 0 }), FIXED_DT);
    expect(manualSim.getSnapshot().enemies[0]!.hp).toBe(110);
    expect(manualSim.getSnapshot().player.facingX).toBeCloseTo(1, 5);
  });
});

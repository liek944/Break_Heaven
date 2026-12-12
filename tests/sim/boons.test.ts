import { describe, expect, it } from 'vitest';
import { MORTAL_REALM_BOONS, MORTAL_REALM_SYNERGIES } from '../../src/data/worlds/mortal-realm/boons';
import { createBoonEngine } from '../../src/sim/boons/engine';
import type { BoonDefinition, BoonHookName, SynergyDefinition } from '../../src/sim/boons/types';
import { createCombatSim, type CombatInput } from '../../src/sim/combat';
import { FIXED_DT } from '../../src/sim/loop';
import { createSeededRng } from '../../src/sim/rng';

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

function getBoon(id: string): BoonDefinition {
  const found = MORTAL_REALM_BOONS.find((b) => b.id === id);
  if (!found) throw new Error(`Missing boon: ${id}`);
  return found;
}

describe('BoonEngine hook ordering, stacking, and synergies', () => {
  it('invokes hooks deterministically by priority, synergy tier, and equip order across all 6 lifecycle hooks', () => {
    const rng = createSeededRng(101);
    const syn: SynergyDefinition = {
      id: 'syn-test',
      name: 'Test Synergy',
      requiredTags: ['thunder', 'sword'],
      rarity: 'immortal',
      description: 'Runs after normal boons.',
      hooks: {
        onAttack: (ev) => {
          ev.damage += 1;
        },
        onDash: (ev) => {
          ev.invulnDuration += 0.05;
        },
        onHit: (ev) => {
          ev.damage += 1;
        },
        onKill: (_ev, ctx) => {
          ctx.emit({ kind: 'heal', amount: 1, sourceId: 'syn-test' });
        },
        onCast: (ev) => {
          ev.damage += 1;
        },
        onTakeDamage: (ev) => {
          ev.damage -= 1;
        },
      },
    };

    const boonLate: BoonDefinition = {
      id: 'boon-late',
      name: 'Late Priority',
      archetype: 'senior',
      source: 'Elder',
      rarity: 'common',
      tags: ['thunder'],
      description: 'Priority 200.',
      priority: 200,
      hooks: {
        onAttack: (ev) => {
          ev.damage *= 2;
        },
        onDash: () => {},
        onHit: () => {},
        onKill: () => {},
        onCast: () => {},
        onTakeDamage: () => {},
      },
    };

    const boonEarly: BoonDefinition = {
      id: 'boon-early',
      name: 'Early Priority',
      archetype: 'artifact',
      source: 'Relic',
      rarity: 'rare',
      tags: ['sword'],
      description: 'Priority 50.',
      priority: 50,
      hooks: {
        onAttack: (ev) => {
          ev.damage += 10;
        },
        onDash: () => {},
        onHit: () => {},
        onKill: () => {},
        onCast: () => {},
        onTakeDamage: () => {},
      },
    };

    const boonMid: BoonDefinition = {
      id: 'boon-mid',
      name: 'Default Priority',
      archetype: 'forbidden',
      source: 'Scroll',
      rarity: 'epic',
      tags: ['blood'],
      description: 'Default priority 100.',
      hooks: {
        onAttack: () => {},
        onDash: () => {},
        onHit: () => {},
        onKill: () => {},
        onCast: () => {},
        onTakeDamage: () => {},
      },
    };

    const engine = createBoonEngine([syn]);
    engine.equip(boonLate);
    engine.equip(boonEarly);
    engine.equip(boonMid);

    const expectedOrder = ['boon-early', 'boon-mid', 'syn-test', 'boon-late'];
    const hooks: BoonHookName[] = ['onAttack', 'onDash', 'onHit', 'onKill', 'onCast', 'onTakeDamage'];

    for (const hook of hooks) {
      if (hook === 'onAttack') {
        const res = engine.emit('onAttack', { comboStep: 1, baseDamage: 10, damage: 10, range: 2 }, rng);
        expect(res.invokedIds).toEqual(expectedOrder);
        // (10 + 10 from early + 1 from syn-test) * 2 from late = 42
        expect(res.event.damage).toBe(42);
      } else if (hook === 'onDash') {
        const res = engine.emit('onDash', { x: 0, y: 0, dirX: 1, dirY: 0, invulnDuration: 0.2 }, rng);
        expect(res.invokedIds).toEqual(expectedOrder);
        expect(res.event.invulnDuration).toBeCloseTo(0.25, 6);
      } else if (hook === 'onHit') {
        const res = engine.emit('onHit', { enemyId: 1, source: 'attack', damage: 10, x: 0, y: 0 }, rng);
        expect(res.invokedIds).toEqual(expectedOrder);
        expect(res.event.damage).toBe(11);
      } else if (hook === 'onKill') {
        const res = engine.emit('onKill', { enemyId: 1, x: 0, y: 0, totalKills: 1 }, rng);
        expect(res.invokedIds).toEqual(expectedOrder);
        expect(res.effects).toEqual([{ kind: 'heal', amount: 1, sourceId: 'syn-test' }]);
      } else if (hook === 'onCast') {
        const res = engine.emit('onCast', { castKind: 'technique', baseDamage: 20, damage: 20, radius: 2 }, rng);
        expect(res.invokedIds).toEqual(expectedOrder);
        expect(res.event.damage).toBe(21);
      } else {
        const res = engine.emit('onTakeDamage', { rawDamage: 12, damage: 12, attackerId: 1 }, rng);
        expect(res.invokedIds).toEqual(expectedOrder);
        expect(res.event.damage).toBe(11);
      }
    }
  });

  it('stacks stats on repeated boon equips and unlocks dual-synergies only when both tags exist', () => {
    const engine = createBoonEngine(MORTAL_REALM_SYNERGIES);

    const first = engine.equip(getBoon('senior-jade-lotus'));
    expect(first.newlyUnlockedSynergies).toEqual([]);
    expect(engine.getStats().maxHpFlat).toBe(25);
    expect(engine.getStats().damageTakenPct).toBeCloseTo(-0.1, 6);

    const second = engine.equip(getBoon('senior-jade-lotus'));
    expect(second.newlyUnlockedSynergies).toEqual([]);
    expect(engine.getStats().maxHpFlat).toBe(50);
    expect(engine.getStats().damageTakenPct).toBeCloseTo(-0.2, 6);

    const third = engine.equip(getBoon('forbidden-soul-step'));
    expect(third.newlyUnlockedSynergies.map((s) => s.id)).toEqual(['synergy-shadow-jade']);
    expect(engine.getStats().damageTakenPct).toBeCloseTo(-0.3, 6);
    expect(engine.getStats().moveSpeedPct).toBeCloseTo(0.22, 6);
  });

  it('unlocks all three Mortal Realm dual-synergies with matching tag pairs', () => {
    const engine = createBoonEngine(MORTAL_REALM_SYNERGIES);

    expect(engine.equip(getBoon('senior-thunder-step')).newlyUnlockedSynergies).toHaveLength(0);
    expect(engine.equip(getBoon('senior-azure-sword')).newlyUnlockedSynergies.map((s) => s.id)).toEqual([
      'synergy-thunder-sword',
    ]);

    expect(engine.equip(getBoon('forbidden-blood-sutra')).newlyUnlockedSynergies).toHaveLength(0);
    expect(engine.equip(getBoon('artifact-vermilion-cauldron')).newlyUnlockedSynergies.map((s) => s.id)).toEqual([
      'synergy-blood-flame',
    ]);

    expect(engine.equip(getBoon('artifact-void-bell')).newlyUnlockedSynergies).toHaveLength(0);
    expect(engine.equip(getBoon('senior-jade-lotus')).newlyUnlockedSynergies.map((s) => s.id)).toEqual([
      'synergy-shadow-jade',
    ]);
  });

  it('rolls deterministic reward choices showcasing all three archetypes when available', () => {
    const engineA = createBoonEngine(MORTAL_REALM_SYNERGIES);
    const engineB = createBoonEngine(MORTAL_REALM_SYNERGIES);

    const choicesA = engineA.rollRewardChoices(MORTAL_REALM_BOONS, createSeededRng(42), 3);
    const choicesB = engineB.rollRewardChoices(MORTAL_REALM_BOONS, createSeededRng(42), 3);

    expect(choicesA).toEqual(choicesB);
    expect(choicesA).toHaveLength(3);
    expect(new Set(choicesA.map((c) => c.archetype))).toEqual(
      new Set(['senior', 'artifact', 'forbidden']),
    );
  });
});

describe('CombatSim boon integration, forbidden drawbacks, and chamber rewards', () => {
  it('triggers Forbidden Blood Sutra non-lethal drain and Qi Deviation on attack and heals on kill', () => {
    const sim = createCombatSim({
      seed: 11,
      spawnInitialWave: false,
      boonPool: MORTAL_REALM_BOONS,
      synergyPool: MORTAL_REALM_SYNERGIES,
    });
    sim.equipBoon(getBoon('forbidden-blood-sutra'));
    sim.spawnEnemy('disciple', 1.2, 0);

    sim.step(makeInput({ attack: true, aimX: 1, aimY: 0 }), FIXED_DT);
    let snap = sim.getSnapshot();
    expect(snap.player.hp).toBe(97);
    expect(snap.boons.qiDeviation).toBe(4);
    expect(snap.boons.lastBacklash?.label).toBe('Blood Tribute');
    // 18 * 1.45 = 26.1 -> 55 - 26.1 = 28.9
    expect(snap.enemies[0]!.hp).toBeCloseTo(28.9, 5);

    // Wait out attack cooldown and deliver killing blow; heal (+8) must restore Vital Qi.
    for (let i = 0; i < 16; i += 1) {
      sim.step(IDLE_INPUT, FIXED_DT);
    }
    sim.step(makeInput({ attack: true, aimX: 1, aimY: 0 }), FIXED_DT);
    snap = sim.getSnapshot();
    expect(snap.kills).toBe(1);
    expect(snap.player.hp).toBe(100);
    expect(snap.boons.qiDeviation).toBe(8);
  });

  it('enforces non-lethal Blood Tribute floor at 1 HP and lethal Qi Deviation on Crimson Furnace', () => {
    const sim = createCombatSim({ spawnInitialWave: false });
    sim.equipBoon(getBoon('forbidden-blood-sutra'));
    sim.equipBoon(getBoon('forbidden-crimson-furnace'));

    // Drain HP down to 1 via repeated non-lethal Blood Tribute strikes.
    for (let i = 0; i < 45; i += 1) {
      for (let t = 0; t < 15; t += 1) {
        sim.step(IDLE_INPUT, FIXED_DT);
      }
      sim.step(makeInput({ attack: true }), FIXED_DT);
    }
    let snap = sim.getSnapshot();
    expect(snap.player.hp).toBe(1);
    expect(snap.player.alive).toBe(true);

    // Casting Qi Art with Crimson Furnace triggers lethal Qi Deviation backlash.
    sim.step(makeInput({ technique: true }), FIXED_DT);
    snap = sim.getSnapshot();
    expect(snap.player.hp).toBe(0);
    expect(snap.player.alive).toBe(false);
    expect(snap.boons.lastBacklash?.label).toBe('Qi Deviation');
  });

  it('triggers Thunder Step onDash AoE, Void Bell onTakeDamage reduction, and Inferno Blood synergy onKill', () => {
    const sim = createCombatSim({
      seed: 9,
      spawnInitialWave: false,
      synergyPool: MORTAL_REALM_SYNERGIES,
    });
    sim.equipBoon(getBoon('senior-thunder-step'));
    sim.equipBoon(getBoon('artifact-void-bell'));
    sim.spawnEnemy('brute', 1.4, 0);

    // Dash triggers Thunder Step AoE burst (16 dmg) on nearby brute.
    sim.step(makeInput({ dash: true, moveX: -1, moveY: 0 }), FIXED_DT);
    let snap = sim.getSnapshot();
    expect(snap.enemies[0]!.hp).toBe(110 - 16);

    // Reset enemy and test Void Bell onTakeDamage (25% reduction + counter-wave + i-frames).
    const bellSim = createCombatSim({ seed: 9, spawnInitialWave: false });
    bellSim.equipBoon(getBoon('artifact-void-bell'));
    bellSim.spawnEnemy('disciple', 1.1, 0);
    for (let i = 0; i < 70; i += 1) {
      bellSim.step(IDLE_INPUT, FIXED_DT);
      if (bellSim.getSnapshot().player.hp < 100) break;
    }
    snap = bellSim.getSnapshot();
    // Disciple deals 12 * 0.75 = 9 damage -> HP = 91, counter-wave deals 18 damage -> enemy HP = 37
    expect(snap.player.hp).toBeCloseTo(91, 5);
    expect(snap.enemies[0]!.hp).toBeCloseTo(37, 5);

    // Synergy Blood + Flame triggers crimson AoE burst & technique cooldown refund on kill.
    const synSim = createCombatSim({
      seed: 9,
      spawnInitialWave: false,
      synergyPool: MORTAL_REALM_SYNERGIES,
    });
    synSim.equipBoon(getBoon('forbidden-blood-sutra'));
    synSim.equipBoon(getBoon('artifact-vermilion-cauldron'));
    expect(synSim.getSnapshot().boons.activeSynergies.map((s) => s.id)).toEqual(['synergy-blood-flame']);

    synSim.spawnEnemy('disciple', 1.2, 0);
    synSim.spawnEnemy('brute', 1.8, 0);
    synSim.step(makeInput({ technique: true }), FIXED_DT);
    snap = synSim.getSnapshot();
    // Technique (38 * 1.57 = 59.66) kills disciple, triggering Infernal Blood AoE (24) on brute + 0.6s refund.
    expect(snap.kills).toBe(1);
    expect(snap.enemies[0]!.hp).toBeLessThan(110 - 59);
    expect(snap.player.techniqueCooldown).toBeLessThan(2.5);
  });

  it('offers chamber-clear boon selection, pauses combat while pending, and advances wave upon chooseBoon', () => {
    const sim = createCombatSim({
      seed: 42,
      spawnInitialWave: true,
      boonPool: MORTAL_REALM_BOONS,
      synergyPool: MORTAL_REALM_SYNERGIES,
    });

    // Clear wave 1 by steering toward enemies and striking/casting.
    for (let t = 0; t < 420; t += 1) {
      const snap = sim.getSnapshot();
      if (snap.pendingReward) break;
      const target = snap.enemies[0];
      sim.step(
        makeInput({
          aimX: target ? target.x - snap.player.x : 1,
          aimY: target ? target.y - snap.player.y : 0,
          moveX: target ? target.x - snap.player.x : 0,
          moveY: target ? target.y - snap.player.y : 0,
          attack: t % 2 === 0,
          technique: t % 12 === 0,
        }),
        FIXED_DT,
      );
    }

    const offerSnap = sim.getSnapshot();
    expect(offerSnap.pendingReward).not.toBeNull();
    expect(offerSnap.pendingReward!.waveCleared).toBe(1);
    expect(offerSnap.pendingReward!.choices).toHaveLength(3);

    const tickBeforePause = offerSnap.tick;
    sim.step(makeInput({ moveX: 1, attack: true }), FIXED_DT);
    expect(sim.getSnapshot().tick).toBe(tickBeforePause);

    // Invalid boon ID returns false and leaves reward open.
    expect(sim.chooseBoon('non-existent-boon')).toBe(false);
    expect(sim.getSnapshot().pendingReward).not.toBeNull();

    const chosenId = offerSnap.pendingReward!.choices[0]!.id;
    expect(sim.chooseBoon(chosenId)).toBe(true);

    const afterChoice = sim.getSnapshot();
    expect(afterChoice.pendingReward).toBeNull();
    expect(afterChoice.wave).toBe(2);
    expect(afterChoice.enemies.length).toBeGreaterThan(0);
    expect(afterChoice.boons.equipped.map((b) => b.id)).toContain(chosenId);
  });
});

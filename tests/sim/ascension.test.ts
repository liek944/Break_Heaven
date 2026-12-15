import { describe, expect, it } from 'vitest';
import { WORLD_PACKS } from '../../src/data/worlds';
import { AZURE_SPIRIT_REALM_PACK } from '../../src/data/worlds/azure-spirit-realm';
import { MORTAL_REALM_PACK } from '../../src/data/worlds/mortal-realm';
import { createSaveStorage, SAVE_STORAGE_KEY, type StorageLike } from '../../src/platform/storage';
import type { CombatInput } from '../../src/sim/combat';
import { worldToIso } from '../../src/sim/iso';
import { FIXED_DT } from '../../src/sim/loop';
import { SAVE_SCHEMA_VERSION, type PersistedSaveData, type WorldPack } from '../../src/sim/state/types';
import { createWorldRun, type WorldRun } from '../../src/sim/world/run';

const IDLE_INPUT: CombatInput = {
  moveX: 0,
  moveY: 0,
  attack: false,
  dash: false,
  technique: false,
  artifact: false,
};

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key) {
      return store.get(key) ?? null;
    },
    setItem(key, value) {
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };
}

function stepToClearChamber(run: WorldRun, maxTicks = 1800): void {
  const startChamber = run.getSnapshot().world.chamberIndex;
  for (let t = 0; t < maxTicks; t += 1) {
    const snap = run.getSnapshot();
    if (snap.run.status !== 'playing' || snap.world.chamberIndex !== startChamber) {
      return;
    }
    const target = snap.combat.enemies[0];
    let moveX = 0;
    let moveY = 0;
    let aimX = 1;
    let aimY = 0;
    if (target) {
      const dx = target.x - snap.combat.player.x;
      const dy = target.y - snap.combat.player.y;
      const iso = worldToIso(dx, dy);
      moveX = iso.x;
      moveY = iso.y;
      aimX = dx;
      aimY = dy;
    }
    run.step(
      {
        moveX,
        moveY,
        aimX,
        aimY,
        attack: target !== undefined && t % 2 === 0,
        dash: false,
        technique: target !== undefined && t % 12 === 0,
        artifact: target !== undefined && t % 20 === 0,
      },
      FIXED_DT,
    );
  }
}

describe('BH-04 storage persistence and 3-layer save validation', () => {
  it('round-trips versioned save data and rejects malformed payloads', () => {
    const backend = createMemoryStorage();
    const storage = createSaveStorage(backend);

    const payload: PersistedSaveData = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt: 1700000000000,
      daoMeta: {
        currentWorldId: 'mortal-realm',
        ascensionCount: 1,
        totalRuns: 4,
        totalDeaths: 2,
        totalKills: 19,
        daoInsight: 88,
        unlockedWorldIds: ['mortal-realm', 'azure-spirit-realm'],
        clearedWorldIds: ['mortal-realm'],
        lastKiller: 'Stone Gate Sovereign',
      },
      worlds: {
        'mortal-realm': {
          worldId: 'mortal-realm',
          attempts: 3,
          bossAttempts: 2,
          bossDefeated: true,
          highestChamber: 3,
          flags: { entered: true, bossEncountered: true, bossDefeated: true },
        },
      },
      run: {
        runId: 4,
        worldId: 'mortal-realm',
        chamberIndex: 1,
        hp: 74,
        maxHp: 125,
        kills: 3,
        equippedBoonIds: ['senior-jade-lotus'],
        qiDeviation: 0,
        status: 'playing',
      },
    };

    expect(storage.save(payload)).toBe(true);
    expect(storage.load()).toEqual(payload);

    backend.setItem(SAVE_STORAGE_KEY, '{bad-json');
    expect(storage.load()).toBeNull();

    backend.setItem(SAVE_STORAGE_KEY, JSON.stringify({ ...payload, schemaVersion: 99 }));
    expect(storage.load()).toBeNull();

    backend.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        ...payload,
        worlds: {
          'wrong-key': payload.worlds['mortal-realm'],
        },
      }),
    );
    expect(storage.load()).toBeNull();

    backend.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        ...payload,
        run: { ...payload.run!, status: 'unknown' },
      }),
    );
    expect(storage.load()).toBeNull();

    backend.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        ...payload,
        daoMeta: { ...payload.daoMeta, daoInsight: null },
      }),
    );
    expect(storage.load()).toBeNull();

    storage.clear();
    expect(storage.load()).toBeNull();
  });

  it('resumes an active saved run without duplicating run/attempt counters', () => {
    const backend = createMemoryStorage();
    const storage = createSaveStorage(backend);
    const saved: PersistedSaveData = {
      schemaVersion: SAVE_SCHEMA_VERSION,
      savedAt: 1700000001000,
      daoMeta: {
        currentWorldId: 'mortal-realm',
        ascensionCount: 0,
        totalRuns: 2,
        totalDeaths: 1,
        totalKills: 7,
        daoInsight: 14,
        unlockedWorldIds: ['mortal-realm'],
        clearedWorldIds: [],
        lastKiller: 'disciple',
      },
      worlds: {
        'mortal-realm': {
          worldId: 'mortal-realm',
          attempts: 2,
          bossAttempts: 0,
          bossDefeated: false,
          highestChamber: 2,
          flags: { entered: true },
        },
      },
      run: {
        runId: 2,
        worldId: 'mortal-realm',
        chamberIndex: 1,
        hp: 82,
        maxHp: 125,
        kills: 3,
        equippedBoonIds: ['senior-jade-lotus'],
        qiDeviation: 0,
        status: 'playing',
      },
    };
    storage.save(saved);

    const resumed = createWorldRun({
      worlds: WORLD_PACKS,
      initialSave: storage.load(),
      seed: 10801,
    });
    const snap = resumed.getSnapshot();
    expect(snap.daoMeta.totalRuns).toBe(2);
    expect(snap.worldState.attempts).toBe(2);
    expect(snap.world.chamberIndex).toBe(1);
    expect(snap.run.hp).toBe(82);
    expect(snap.run.maxHp).toBe(125);
    expect(snap.run.equippedBoonIds).toEqual(['senior-jade-lotus']);
    expect(snap.combat.enemies.length).toBeGreaterThan(0);
  });
});

describe('BH-04 chamber progression, World-Limit Boss, death reset, and ascension', () => {
  it('progresses through chambers, triggers Stone Gate Sovereign phase 2 + summons, and unlocks breakthrough', () => {
    const backend = createMemoryStorage();
    const storage = createSaveStorage(backend);
    const run = createWorldRun({
      worlds: WORLD_PACKS,
      seed: 10801,
      onPersist: (save) => storage.save(save),
    });

    expect(run.getSnapshot().world.id).toBe('mortal-realm');
    expect(run.getSnapshot().world.chamberIndex).toBe(0);

    // Clear Chamber 1 -> reward modal -> choose boon -> Chamber 2
    stepToClearChamber(run);
    let snap = run.getSnapshot();
    expect(snap.run.status).toBe('reward');
    const boon1 = snap.combat.pendingReward!.choices[0]!.id;
    expect(run.chooseBoon(boon1)).toBe(true);

    snap = run.getSnapshot();
    expect(snap.run.status).toBe('playing');
    expect(snap.world.chamberIndex).toBe(1);

    // Clear Chamber 2 -> reward modal -> choose boon -> Chamber 3 (Boss)
    stepToClearChamber(run);
    snap = run.getSnapshot();
    expect(snap.run.status).toBe('reward');
    const boon2 = snap.combat.pendingReward!.choices[0]!.id;
    expect(run.chooseBoon(boon2)).toBe(true);

    snap = run.getSnapshot();
    expect(snap.world.chamberIndex).toBe(2);
    expect(snap.world.isBossChamber).toBe(true);
    expect(snap.worldState.bossAttempts).toBe(1);
    expect(snap.worldState.flags.bossEncountered).toBe(true);
    const boss = snap.combat.enemies.find((e) => e.kind === 'boss');
    expect(boss?.bossName).toBe('Stone Gate Sovereign');
    expect(boss?.bossPhase).toBe(1);

    // Fight boss until Phase 2 triggers (<= 50% HP) and verify minion summon.
    let sawPhase2 = false;
    let sawSummon = false;
    for (let t = 0; t < 2400; t += 1) {
      const cur = run.getSnapshot();
      if (cur.run.status !== 'playing') break;
      const curBoss = cur.combat.enemies.find((e) => e.kind === 'boss');
      if (curBoss?.bossPhase === 2) {
        sawPhase2 = true;
        expect(curBoss.bossPhaseName).toBe('Heaven-Shattering Wrath');
        if (cur.combat.enemies.some((e) => e.kind === 'disciple')) {
          sawSummon = true;
        }
      }
      const target = curBoss ?? cur.combat.enemies[0];
      const dx = target ? target.x - cur.combat.player.x : 1;
      const dy = target ? target.y - cur.combat.player.y : 0;
      const iso = worldToIso(dx, dy);
      run.step(
        {
          moveX: iso.x,
          moveY: iso.y,
          aimX: dx,
          aimY: dy,
          attack: target !== undefined && t % 2 === 0,
          dash: false,
          technique: target !== undefined && t % 12 === 0,
          artifact: target !== undefined && t % 20 === 0,
        },
        FIXED_DT,
      );
    }

    expect(sawPhase2).toBe(true);
    expect(sawSummon).toBe(true);

    snap = run.getSnapshot();
    expect(snap.run.status).toBe('breakthrough');
    expect(snap.worldState.bossDefeated).toBe(true);
    expect(snap.worldState.flags.bossDefeated).toBe(true);
    expect(snap.daoMeta.clearedWorldIds).toContain('mortal-realm');
    expect(snap.daoMeta.unlockedWorldIds).toContain('azure-spirit-realm');
    expect(snap.daoMeta.daoInsight).toBeGreaterThanOrEqual(25);
    expect(storage.load()?.run?.status).toBe('breakthrough');
  });

  it('wipes RunState on death reset while preserving DaoMetaState and WorldState across restarts and reloads', () => {
    const backend = createMemoryStorage();
    const storage = createSaveStorage(backend);
    const run = createWorldRun({
      worlds: WORLD_PACKS,
      seed: 2040,
      onPersist: (save) => storage.save(save),
    });

    // Clear Chamber 1 and equip a non-retaliatory boon so RunState has kills, chamber progress, and boons.
    stepToClearChamber(run);
    const choices = run.getSnapshot().combat.pendingReward!.choices;
    const rewardId = (choices.find((c) => c.id !== 'artifact-void-bell') ?? choices[0]!).id;
    expect(run.chooseBoon(rewardId)).toBe(true);

    const beforeDeath = run.getSnapshot();
    expect(beforeDeath.world.chamberIndex).toBe(1);
    expect(beforeDeath.run.kills).toBeGreaterThan(0);
    expect(beforeDeath.run.equippedBoonIds).toHaveLength(1);

    // Stand idle in Chamber 2 until enemies kill the player.
    for (let t = 0; t < 1800; t += 1) {
      if (run.getSnapshot().run.status === 'dead') break;
      run.step(IDLE_INPUT, FIXED_DT);
    }

    const deadSnap = run.getSnapshot();
    expect(deadSnap.run.status).toBe('dead');
    expect(deadSnap.daoMeta.totalDeaths).toBe(1);
    expect(deadSnap.daoMeta.lastKiller).not.toBeNull();
    const savedDead = storage.load();
    expect(savedDead?.run?.status).toBe('dead');

    // Restart after death wipes RunState and preserves DaoMetaState + WorldState.
    run.restartAfterDeath();
    const restarted = run.getSnapshot();
    expect(restarted.run.status).toBe('playing');
    expect(restarted.run.runId).toBe(deadSnap.run.runId + 1);
    expect(restarted.run.chamberIndex).toBe(0);
    expect(restarted.run.hp).toBe(100);
    expect(restarted.run.maxHp).toBe(100);
    expect(restarted.run.kills).toBe(0);
    expect(restarted.run.equippedBoonIds).toEqual([]);
    expect(restarted.run.qiDeviation).toBe(0);
    expect(restarted.daoMeta.totalDeaths).toBe(1);
    expect(restarted.daoMeta.totalKills).toBe(deadSnap.daoMeta.totalKills);
    expect(restarted.daoMeta.daoInsight).toBe(deadSnap.daoMeta.daoInsight);
    expect(restarted.daoMeta.lastKiller).toBe(deadSnap.daoMeta.lastKiller);
    expect(restarted.worldState.attempts).toBe(2);
    expect(restarted.worldState.highestChamber).toBe(2);

    // Reloading from a saved dead run starts a fresh playing run with preserved meta/world.
    const reloaded = createWorldRun({
      worlds: WORLD_PACKS,
      initialSave: savedDead,
      seed: 2040,
    });
    const reloadedSnap = reloaded.getSnapshot();
    expect(reloadedSnap.run.status).toBe('playing');
    expect(reloadedSnap.run.chamberIndex).toBe(0);
    expect(reloadedSnap.daoMeta.totalDeaths).toBe(1);
    expect(reloadedSnap.worldState.highestChamber).toBe(2);
  });

  it('ascends from Mortal Realm to Azure Spirit Realm, runs 3-phase Azure boss, and supports pluggable WorldPacks', () => {
    const run = createWorldRun({
      worlds: WORLD_PACKS,
      seed: 909,
    });

    // Clear Mortal Realm chambers 1 -> 2 -> boss.
    stepToClearChamber(run);
    run.chooseBoon(run.getSnapshot().combat.pendingReward!.choices[0]!.id);
    stepToClearChamber(run);
    run.chooseBoon(run.getSnapshot().combat.pendingReward!.choices[0]!.id);
    stepToClearChamber(run);

    expect(run.getSnapshot().run.status).toBe('breakthrough');
    expect(run.ascendToNextWorld()).toBe(true);

    const azureSnap = run.getSnapshot();
    expect(azureSnap.world.id).toBe('azure-spirit-realm');
    expect(azureSnap.world.realmTier).toBe(2);
    expect(azureSnap.daoMeta.ascensionCount).toBe(1);
    expect(azureSnap.daoMeta.currentWorldId).toBe('azure-spirit-realm');
    expect(azureSnap.run.chamberIndex).toBe(0);
    expect(azureSnap.run.equippedBoonIds).toEqual([]);
    expect(azureSnap.combat.bounds).toEqual(AZURE_SPIRIT_REALM_PACK.bounds);
    expect(azureSnap.combat.enemies[0]!.maxHp).toBeGreaterThan(55);

    // Clear Azure chambers 1 -> 2 -> 3 (Azure Tempest Sovereign, 3 phases).
    stepToClearChamber(run);
    run.chooseBoon(run.getSnapshot().combat.pendingReward!.choices[0]!.id);
    stepToClearChamber(run);
    run.chooseBoon(run.getSnapshot().combat.pendingReward!.choices[0]!.id);

    const seenPhases = new Set<number>();
    for (let t = 0; t < 3200; t += 1) {
      const cur = run.getSnapshot();
      if (cur.run.status !== 'playing') break;
      const boss = cur.combat.enemies.find((e) => e.kind === 'boss');
      if (boss?.bossPhase) {
        seenPhases.add(boss.bossPhase);
      }
      const target = boss ?? cur.combat.enemies[0];
      const dx = target ? target.x - cur.combat.player.x : 1;
      const dy = target ? target.y - cur.combat.player.y : 0;
      const iso = worldToIso(dx, dy);
      run.step(
        {
          moveX: iso.x,
          moveY: iso.y,
          aimX: dx,
          aimY: dy,
          attack: target !== undefined && t % 2 === 0,
          dash: false,
          technique: target !== undefined && t % 12 === 0,
          artifact: target !== undefined && t % 20 === 0,
        },
        FIXED_DT,
      );
    }

    expect(seenPhases).toEqual(new Set([1, 2, 3]));
    expect(run.getSnapshot().run.status).toBe('breakthrough');
    expect(run.ascendToNextWorld()).toBe(false);
    expect(run.travelToWorld('mortal-realm')).toBe(true);
    expect(run.getSnapshot().world.id).toBe('mortal-realm');
    expect(run.travelToWorld('non-existent-realm')).toBe(false);

    // Prove arbitrary data-only 3rd WorldPack plugs in without engine changes.
    const customRealm: WorldPack = {
      ...AZURE_SPIRIT_REALM_PACK,
      id: 'celestial-void-realm',
      name: 'Celestial Void Realm',
      realmTier: 3,
      nextWorldId: null,
      chambers: [
        {
          id: 'void-gate',
          name: 'Void Gate',
          isBoss: true,
        },
      ],
      boss: {
        ...MORTAL_REALM_PACK.boss,
        id: 'boss-void-warden',
        name: 'Void Warden',
        maxHp: 30,
        phases: [MORTAL_REALM_PACK.boss.phases[0]!],
      },
    };
    const chainedAzure: WorldPack = {
      ...AZURE_SPIRIT_REALM_PACK,
      chambers: [{ id: 'azure-fast-boss', name: 'Fast Gate', isBoss: true }],
      boss: { ...AZURE_SPIRIT_REALM_PACK.boss, maxHp: 30, phases: [AZURE_SPIRIT_REALM_PACK.boss.phases[0]!] },
      nextWorldId: 'celestial-void-realm',
    };

    const pluggableRun = createWorldRun({ worlds: [chainedAzure, customRealm], seed: 7 });
    stepToClearChamber(pluggableRun);
    expect(pluggableRun.getSnapshot().run.status).toBe('breakthrough');
    expect(pluggableRun.ascendToNextWorld()).toBe(true);
    expect(pluggableRun.getSnapshot().world.id).toBe('celestial-void-realm');
  });
});

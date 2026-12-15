import { describe, expect, it } from 'vitest';
import { WORLD_PACKS } from '../../src/data/worlds';
import { MORTAL_REALM_PACK } from '../../src/data/worlds/mortal-realm';
import { createSaveStorage, SAVE_STORAGE_KEY, type StorageLike } from '../../src/platform/storage';
import type { CombatInput } from '../../src/sim/combat';
import { worldToIso } from '../../src/sim/iso';
import { FIXED_DT } from '../../src/sim/loop';
import {
  markDialogueSeen,
  matchesDialogueConditions,
  rankDialogues,
  selectDialogue,
  type DialogueEntry,
  type DialogueEvalContext,
} from '../../src/sim/narrative/queue';
import {
  SAVE_SCHEMA_VERSION,
  type DaoMetaState,
  type PersistedSaveData,
  type RunState,
  type WorldState,
} from '../../src/sim/state/types';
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

function makeCtx(overrides: Partial<DialogueEvalContext> = {}): DialogueEvalContext {
  const run: RunState = {
    runId: 1,
    worldId: 'mortal-realm',
    chamberIndex: 0,
    hp: 100,
    maxHp: 100,
    kills: 0,
    equippedBoonIds: [],
    qiDeviation: 0,
    status: 'playing',
  };
  const worldState: WorldState = {
    worldId: 'mortal-realm',
    attempts: 1,
    bossAttempts: 0,
    bossDefeated: false,
    highestChamber: 1,
    flags: {},
  };
  const daoMeta: DaoMetaState = {
    currentWorldId: 'mortal-realm',
    ascensionCount: 0,
    totalRuns: 1,
    totalDeaths: 0,
    totalKills: 0,
    daoInsight: 0,
    unlockedWorldIds: ['mortal-realm'],
    clearedWorldIds: [],
    lastKiller: null,
    forbiddenBoonIds: [],
    seenDialogueIds: [],
  };
  return {
    trigger: 'run_start',
    worldId: 'mortal-realm',
    run,
    worldState,
    daoMeta,
    activeForbiddenIds: [],
    ...overrides,
  };
}

function stepToClearChamber(run: WorldRun, maxTicks = 2400): void {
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

describe('BH-05 dialogue selector, priority ranking, conditions, and once deduplication', () => {
  it('ranks matching entries by descending priority and preserves order on ties', () => {
    const entries: DialogueEntry[] = [
      {
        id: 'low',
        trigger: 'run_start',
        priority: 10,
        lines: [{ speaker: 'A', role: 'senior', portraitGlyph: 'A', text: 'low' }],
      },
      {
        id: 'tie-first',
        trigger: 'run_start',
        priority: 50,
        lines: [{ speaker: 'B', role: 'senior', portraitGlyph: 'B', text: 'first' }],
      },
      {
        id: 'wrong-trigger',
        trigger: 'boss_intro',
        priority: 99,
        lines: [{ speaker: 'C', role: 'boss', portraitGlyph: 'C', text: 'boss' }],
      },
      {
        id: 'tie-second',
        trigger: 'run_start',
        priority: 50,
        lines: [{ speaker: 'D', role: 'senior', portraitGlyph: 'D', text: 'second' }],
      },
    ];

    const ranked = rankDialogues(entries, makeCtx());
    expect(ranked.map((e) => e.id)).toEqual(['tie-first', 'tie-second', 'low']);
    expect(selectDialogue(entries, makeCtx())?.id).toBe('tie-first');
  });

  it('evaluates killer, forbidden, boss attempts, ascensions, and world flag conditions', () => {
    const entry: DialogueEntry = {
      id: 'complex',
      trigger: 'death_return',
      priority: 60,
      conditions: {
        worldId: 'mortal-realm',
        lastKiller: ['Stone Gate Sovereign', 'Qi Deviation'],
        hasForbiddenEquipped: true,
        everUsedForbidden: true,
        forbiddenBoonId: 'forbidden-blood-sutra',
        minBossAttempts: 2,
        maxBossAttempts: 4,
        minAscensions: 1,
        minDeaths: 1,
        bossDefeated: false,
        requiredFlags: ['metElderLei'],
        forbiddenFlags: ['silenced'],
      },
      lines: [{ speaker: 'Bai', role: 'senior', portraitGlyph: '剑', text: 'test' }],
    };

    const ctx = makeCtx({
      trigger: 'death_return',
      activeForbiddenIds: ['forbidden-blood-sutra'],
    });
    ctx.run.equippedBoonIds = ['forbidden-blood-sutra'];
    ctx.worldState.bossAttempts = 2;
    ctx.worldState.flags = { metElderLei: true };
    ctx.daoMeta.lastKiller = 'Stone Gate Sovereign';
    ctx.daoMeta.forbiddenBoonIds = ['forbidden-blood-sutra'];
    ctx.daoMeta.ascensionCount = 1;
    ctx.daoMeta.totalDeaths = 1;

    expect(matchesDialogueConditions(entry, ctx)).toBe(true);

    ctx.worldState.flags.silenced = true;
    expect(matchesDialogueConditions(entry, ctx)).toBe(false);
    delete ctx.worldState.flags.silenced;

    ctx.daoMeta.lastKiller = 'disciple';
    expect(matchesDialogueConditions(entry, ctx)).toBe(false);
    ctx.daoMeta.lastKiller = 'Qi Deviation';
    expect(matchesDialogueConditions(entry, ctx)).toBe(true);

    ctx.activeForbiddenIds = [];
    expect(matchesDialogueConditions(entry, ctx)).toBe(false);
  });

  it('deduplicates once-only entries and keeps repeatable entries eligible', () => {
    const entries: DialogueEntry[] = [
      {
        id: 'once-high',
        trigger: 'run_start',
        priority: 80,
        once: true,
        setFlags: ['greeted'],
        lines: [{ speaker: 'Elder', role: 'senior', portraitGlyph: '雷', text: 'once' }],
      },
      {
        id: 'repeat-low',
        trigger: 'run_start',
        priority: 10,
        lines: [{ speaker: 'Elder', role: 'senior', portraitGlyph: '雷', text: 'repeat' }],
      },
    ];

    const ctx = makeCtx();
    const first = selectDialogue(entries, ctx);
    expect(first?.id).toBe('once-high');
    markDialogueSeen(first!, ctx.daoMeta, ctx.worldState);
    expect(ctx.daoMeta.seenDialogueIds).toEqual(['once-high']);
    expect(ctx.worldState.flags.greeted).toBe(true);

    const second = selectDialogue(entries, ctx);
    expect(second?.id).toBe('repeat-low');
    markDialogueSeen(second!, ctx.daoMeta, ctx.worldState);
    expect(selectDialogue(entries, ctx)?.id).toBe('repeat-low');
  });
});

describe('BH-05 WorldRun narrative facts, reactive triggers, and storage persistence', () => {
  it('triggers intro once, persists seenDialogueIds, and records forbidden/artifact/senior facts', () => {
    const backend = createMemoryStorage();
    const storage = createSaveStorage(backend);
    const run = createWorldRun({
      worlds: WORLD_PACKS,
      seed: 10801,
      onPersist: (save) => storage.save(save),
    });

    const startSnap = run.getSnapshot();
    expect(startSnap.activeDialogue?.id).toBe('mortal-intro-elder');
    expect(startSnap.daoMeta.seenDialogueIds).toContain('mortal-intro-elder');
    expect(startSnap.worldState.flags.metElderLei).toBe(true);

    expect(run.dismissDialogue()).toBe(true);
    expect(run.dismissDialogue()).toBe(false);
    expect(run.getSnapshot().activeDialogue).toBeNull();

    // Reloading or starting a fresh run does not replay once-only intro.
    const reloaded = createWorldRun({
      worlds: WORLD_PACKS,
      initialSave: storage.load(),
      seed: 10801,
    });
    expect(reloaded.getSnapshot().activeDialogue).toBeNull();
    reloaded.restartAfterDeath();
    expect(reloaded.getSnapshot().activeDialogue?.id).not.toBe('mortal-intro-elder');

    // Equipping a forbidden boon records DaoMeta + WorldState facts and unlocks forbidden pre-boss dialogue.
    expect(run.equipBoon('forbidden-blood-sutra')).toBe(true);
    const afterForbidden = run.getSnapshot();
    expect(afterForbidden.daoMeta.forbiddenBoonIds).toEqual(['forbidden-blood-sutra']);
    expect(afterForbidden.worldState.flags.usedForbidden).toBe(true);

    // Clear Chamber 1 and pick a boon; with forbidden already equipped, elder warns about forbidden arts.
    stepToClearChamber(run);
    const rewardChoices = run.getSnapshot().combat.pendingReward!.choices;
    const nonArtifact = rewardChoices.find((c) => c.archetype !== 'artifact') ?? rewardChoices[0]!;
    expect(run.chooseBoon(nonArtifact.id)).toBe(true);
    const boonDialogue = run.getSnapshot().activeDialogue;
    expect(
      boonDialogue?.id === 'mortal-boon-forbidden' ||
        boonDialogue?.id === 'mortal-artifact-forbidden-clash',
    ).toBe(true);
    run.dismissDialogue();

    // Clear Chamber 2 -> reach Boss Chamber with forbidden boon equipped -> forbidden boss intro.
    stepToClearChamber(run);
    const nextChoice = run.getSnapshot().combat.pendingReward!.choices[0]!;
    expect(run.chooseBoon(nextChoice.id)).toBe(true);
    expect(run.getSnapshot().world.isBossChamber).toBe(true);
    expect(run.getSnapshot().activeDialogue?.id).toBe('mortal-boss-intro-forbidden');
  });

  it('triggers death_return by lastKiller, boss rematch/defeated, and world-2 arrival dialogue', () => {
    const run = createWorldRun({
      worlds: WORLD_PACKS,
      seed: 4242,
    });
    run.dismissDialogue();

    // Die in Chamber 1 -> death_return dialogue triggers on restartAfterDeath.
    for (let t = 0; t < 1800; t += 1) {
      if (run.getSnapshot().run.status === 'dead') break;
      run.step(IDLE_INPUT, FIXED_DT);
    }
    expect(run.getSnapshot().run.status).toBe('dead');
    expect(run.getSnapshot().daoMeta.lastKiller).toBeTruthy();

    run.restartAfterDeath();
    expect(run.getSnapshot().activeDialogue?.id).toBe('mortal-death-courtyard');
    run.dismissDialogue();

    // Reach boss on attempt 1 -> first boss intro.
    stepToClearChamber(run);
    run.chooseBoon(run.getSnapshot().combat.pendingReward!.choices[0]!.id);
    run.dismissDialogue();
    stepToClearChamber(run);
    run.chooseBoon(run.getSnapshot().combat.pendingReward!.choices[0]!.id);
    expect(run.getSnapshot().worldState.bossAttempts).toBe(1);
    expect(run.getSnapshot().activeDialogue?.id).toBe('mortal-boss-intro-first');
    run.dismissDialogue();

    // Defeat Stone Gate Sovereign -> triggers boss_defeated while entering breakthrough.
    stepToClearChamber(run, 3000);
    const victorySnap = run.getSnapshot();
    expect(victorySnap.run.status).toBe('breakthrough');
    expect(victorySnap.activeDialogue?.id).toBe('mortal-boss-defeated-first');
    run.dismissDialogue();

    // Ascend to Azure Spirit Realm -> triggers World 2 arrival dialogue.
    expect(run.ascendToNextWorld()).toBe(true);
    const azureSnap = run.getSnapshot();
    expect(azureSnap.world.id).toBe('azure-spirit-realm');
    expect(azureSnap.activeDialogue?.id).toBe('azure-arrival-immortal');
    run.dismissDialogue();

    // Return to Mortal Realm -> Elder Lei reacts to ascension count >= 1.
    expect(run.travelToWorld('mortal-realm')).toBe(true);
    expect(run.getSnapshot().activeDialogue?.id).toBe('mortal-ascended-return');
  });

  it('triggers boss rematch dialogue on second boss attempt and validates storage narrative fields', () => {
    const rematchPack = {
      ...MORTAL_REALM_PACK,
      chambers: [MORTAL_REALM_PACK.chambers[2]!],
    };
    const run = createWorldRun({
      worlds: [rematchPack],
      seed: 99,
    });
    expect(run.getSnapshot().worldState.bossAttempts).toBe(1);
    expect(run.getSnapshot().activeDialogue?.id).toBe('mortal-boss-intro-first');
    run.dismissDialogue();

    run.restartAfterDeath();
    expect(run.getSnapshot().worldState.bossAttempts).toBe(2);
    expect(run.getSnapshot().activeDialogue?.id).toBe('mortal-boss-intro-rematch');

    const backend = createMemoryStorage();
    const storage = createSaveStorage(backend);
    const save = run.getSaveData();
    expect(save.daoMeta.seenDialogueIds).toEqual([
      'mortal-boss-intro-first',
      'mortal-boss-intro-rematch',
    ]);
    expect(storage.save(save)).toBe(true);
    expect(storage.load()?.daoMeta.seenDialogueIds).toEqual([
      'mortal-boss-intro-first',
      'mortal-boss-intro-rematch',
    ]);

    const badSave: PersistedSaveData = {
      ...save,
      schemaVersion: SAVE_SCHEMA_VERSION,
      daoMeta: {
        ...save.daoMeta,
        seenDialogueIds: [123 as unknown as string],
      },
    };
    backend.setItem(SAVE_STORAGE_KEY, JSON.stringify(badSave));
    expect(storage.load()).toBeNull();
  });
});

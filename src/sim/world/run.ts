import { createCombatSim, type CombatInput, type CombatSim, type CombatSnapshot } from '../combat';
import {
  markDialogueSeen,
  selectDialogue,
  type DialogueEntry,
  type DialogueTrigger,
} from '../narrative/queue';
import { createSeededRng, type Rng } from '../rng';
import {
  SAVE_SCHEMA_VERSION,
  type ChamberDefinition,
  type DaoMetaState,
  type PersistedSaveData,
  type RunState,
  type WorldPack,
  type WorldState,
} from '../state/types';

const CHAMBER_CLEAR_DELAY = 0.55;
const BETWEEN_CHAMBER_HEAL = 15;
const BOSS_CLEAR_INSIGHT = 25;
const KILL_INSIGHT = 2;

export interface WorldRunOptions {
  worlds: readonly WorldPack[];
  initialSave?: PersistedSaveData | null;
  seed?: number;
  onPersist?: (save: PersistedSaveData) => void;
}

export interface WorldRunSnapshot {
  world: {
    id: string;
    name: string;
    realmTier: number;
    nextWorldId: string | null;
    nextWorldName: string | null;
    chamberIndex: number;
    chamberCount: number;
    chamberId: string;
    chamberName: string;
    isBossChamber: boolean;
    bossTitle: string | null;
  };
  run: RunState;
  worldState: WorldState;
  daoMeta: DaoMetaState;
  combat: CombatSnapshot;
  activeDialogue: DialogueEntry | null;
}

export interface WorldRun {
  step(input: CombatInput, dt: number): void;
  chooseBoon(boonId: string): boolean;
  equipBoon(boonId: string): boolean;
  dismissDialogue(): boolean;
  restartAfterDeath(seed?: number): void;
  ascendToNextWorld(seed?: number): boolean;
  travelToWorld(worldId: string, seed?: number): boolean;
  getSnapshot(): WorldRunSnapshot;
  getSaveData(): PersistedSaveData;
  getActiveWorldPack(): WorldPack;
}

function createDefaultWorldState(worldId: string): WorldState {
  return {
    worldId,
    attempts: 0,
    bossAttempts: 0,
    bossDefeated: false,
    highestChamber: 0,
    flags: {},
  };
}

function createFreshRun(runId: number, worldId: string): RunState {
  return {
    runId,
    worldId,
    chamberIndex: 0,
    hp: 100,
    maxHp: 100,
    kills: 0,
    equippedBoonIds: [],
    qiDeviation: 0,
    status: 'playing',
  };
}

function cloneSaveData(
  daoMeta: DaoMetaState,
  worldStates: Record<string, WorldState>,
  run: RunState | null,
): PersistedSaveData {
  const worldsCopy: Record<string, WorldState> = {};
  for (const [id, entry] of Object.entries(worldStates)) {
    worldsCopy[id] = {
      ...entry,
      flags: { ...entry.flags },
    };
  }
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: Date.now(),
    daoMeta: {
      ...daoMeta,
      unlockedWorldIds: [...daoMeta.unlockedWorldIds],
      clearedWorldIds: [...daoMeta.clearedWorldIds],
      forbiddenBoonIds: [...(daoMeta.forbiddenBoonIds ?? [])],
      seenDialogueIds: [...(daoMeta.seenDialogueIds ?? [])],
    },
    worlds: worldsCopy,
    run: run
      ? {
          ...run,
          equippedBoonIds: [...run.equippedBoonIds],
        }
      : null,
  };
}

/**
 * Orchestrates 3-layer state (`RunState`, `WorldState`, `DaoMetaState`),
 * chamber progression, multi-phase World-Limit Bosses, and data-driven ascension.
 */
export function createWorldRun(options: WorldRunOptions): WorldRun {
  if (options.worlds.length === 0) {
    throw new Error('createWorldRun requires at least one WorldPack.');
  }

  const worldMap = new Map<string, WorldPack>();
  for (const pack of options.worlds) {
    worldMap.set(pack.id, pack);
  }
  const firstWorld = options.worlds[0]!;
  const baseSeed = options.seed ?? 10801;
  const onPersist = options.onPersist;

  let currentSeed = baseSeed;
  let rng: Rng = createSeededRng(currentSeed);

  const worldStates: Record<string, WorldState> = {};
  if (options.initialSave?.worlds) {
    for (const [id, entry] of Object.entries(options.initialSave.worlds)) {
      worldStates[id] = {
        ...entry,
        flags: { ...entry.flags },
      };
    }
  }

  function ensureWorldState(worldId: string): WorldState {
    let state = worldStates[worldId];
    if (!state) {
      state = createDefaultWorldState(worldId);
      worldStates[worldId] = state;
    }
    return state;
  }

  const savedMeta = options.initialSave?.daoMeta;
  const startingWorldId =
    savedMeta && worldMap.has(savedMeta.currentWorldId)
      ? savedMeta.currentWorldId
      : firstWorld.id;

  const daoMeta: DaoMetaState = savedMeta
    ? {
        ...savedMeta,
        currentWorldId: startingWorldId,
        unlockedWorldIds: savedMeta.unlockedWorldIds.includes(firstWorld.id)
          ? [...savedMeta.unlockedWorldIds]
          : [firstWorld.id, ...savedMeta.unlockedWorldIds],
        clearedWorldIds: [...savedMeta.clearedWorldIds],
        forbiddenBoonIds: [...(savedMeta.forbiddenBoonIds ?? [])],
        seenDialogueIds: [...(savedMeta.seenDialogueIds ?? [])],
      }
    : {
        currentWorldId: firstWorld.id,
        ascensionCount: 0,
        totalRuns: 0,
        totalDeaths: 0,
        totalKills: 0,
        daoInsight: 0,
        unlockedWorldIds: [firstWorld.id],
        clearedWorldIds: [],
        lastKiller: null,
        forbiddenBoonIds: [],
        seenDialogueIds: [],
      };

  let activeWorld: WorldPack = worldMap.get(daoMeta.currentWorldId) ?? firstWorld;
  let runState: RunState;
  let combatSim: CombatSim;
  let activeDialogue: DialogueEntry | null = null;
  let chamberClearTimer = 0;
  let lastSyncedCombatKills = 0;

  function persist(): void {
    if (onPersist) {
      onPersist(cloneSaveData(daoMeta, worldStates, runState));
    }
  }

  function createSimForWorld(pack: WorldPack, simSeed: number): CombatSim {
    return createCombatSim({
      seed: simSeed,
      bounds: pack.bounds,
      spawnInitialWave: false,
      autoWaveAdvance: false,
      boonPool: pack.boons,
      synergyPool: pack.synergies,
    });
  }

  function getCurrentChamber(): ChamberDefinition {
    const idx = Math.max(0, Math.min(activeWorld.chambers.length - 1, runState.chamberIndex));
    return activeWorld.chambers[idx]!;
  }

  function spawnChamberEncounters(chamber: ChamberDefinition): void {
    const ws = ensureWorldState(activeWorld.id);
    if (chamber.isBoss) {
      ws.bossAttempts += 1;
      ws.flags.bossEncountered = true;
      combatSim.spawnBoss(activeWorld.boss, 0, -2.5);
      return;
    }

    const margin = 1.0;
    const { minX, maxX, minY, maxY } = activeWorld.bounds;
    for (const group of chamber.enemies ?? []) {
      for (let i = 0; i < group.count; i += 1) {
        let sx = 0;
        let sy = 0;
        for (let attempt = 0; attempt < 16; attempt += 1) {
          sx = rng.range(minX + margin, maxX - margin);
          sy = rng.range(minY + margin, maxY - margin);
          if (Math.hypot(sx, sy) >= 3.0) {
            break;
          }
        }
        combatSim.spawnEnemy(group.kind, sx, sy, activeWorld.enemyScale);
      }
    }
  }

  function getActiveForbiddenIds(): string[] {
    const forbiddenIds = new Set(
      activeWorld.boons.filter((b) => b.archetype === 'forbidden').map((b) => b.id),
    );
    return runState.equippedBoonIds.filter((id) => forbiddenIds.has(id));
  }

  function recordBoonFacts(boonId: string): void {
    const def = activeWorld.boons.find((b) => b.id === boonId);
    if (!def) return;
    const ws = ensureWorldState(activeWorld.id);
    if (def.archetype === 'forbidden') {
      daoMeta.forbiddenBoonIds ??= [];
      if (!daoMeta.forbiddenBoonIds.includes(def.id)) {
        daoMeta.forbiddenBoonIds.push(def.id);
      }
      ws.flags.usedForbidden = true;
    } else if (def.archetype === 'artifact') {
      ws.flags.usedArtifact = true;
    } else if (def.archetype === 'senior') {
      ws.flags.metSenior = true;
    }
  }

  function triggerDialogue(
    trigger: DialogueTrigger,
    selectedBoonId?: string,
  ): DialogueEntry | null {
    const ws = ensureWorldState(activeWorld.id);
    const entry = selectDialogue(activeWorld.dialogues ?? [], {
      trigger,
      worldId: activeWorld.id,
      run: runState,
      worldState: ws,
      daoMeta,
      activeForbiddenIds: getActiveForbiddenIds(),
      selectedBoonId,
    });
    if (!entry) {
      return null;
    }
    markDialogueSeen(entry, daoMeta, ws);
    activeDialogue = entry;
    return entry;
  }

  function startFreshRunInWorld(
    pack: WorldPack,
    seedOverride?: number,
    opts?: { isDeathReturn?: boolean },
  ): void {
    activeWorld = pack;
    daoMeta.currentWorldId = pack.id;
    if (!daoMeta.unlockedWorldIds.includes(pack.id)) {
      daoMeta.unlockedWorldIds.push(pack.id);
    }
    daoMeta.totalRuns += 1;

    const ws = ensureWorldState(pack.id);
    ws.attempts += 1;
    ws.flags.entered = true;

    const nextRunId = (runState?.runId ?? 0) + 1;
    runState = createFreshRun(nextRunId, pack.id);
    currentSeed = seedOverride ?? baseSeed + daoMeta.totalRuns * 131;
    rng = createSeededRng(currentSeed);
    combatSim = createSimForWorld(pack, currentSeed);
    activeDialogue = null;
    chamberClearTimer = 0;
    lastSyncedCombatKills = 0;

    const chamber = getCurrentChamber();
    combatSim.prepareChamber(1, { resetPlayerPos: true });
    spawnChamberEncounters(chamber);
    if (chamber.isBoss) {
      triggerDialogue('boss_intro');
    } else if (opts?.isDeathReturn) {
      if (!triggerDialogue('death_return')) {
        triggerDialogue('run_start');
      }
    } else {
      triggerDialogue('run_start');
    }
    persist();
  }

  function initFromSave(): void {
    const savedRun = options.initialSave?.run;
    if (savedRun && savedRun.worldId === activeWorld.id && savedRun.status !== 'dead') {
      const clampedChamber = Math.max(
        0,
        Math.min(activeWorld.chambers.length - 1, savedRun.chamberIndex),
      );
      runState = {
        ...savedRun,
        chamberIndex: clampedChamber,
        equippedBoonIds: [...savedRun.equippedBoonIds],
      };
      const ws = ensureWorldState(activeWorld.id);
      ws.flags.entered = true;
      currentSeed = baseSeed + runState.runId * 131;
      rng = createSeededRng(currentSeed);
      combatSim = createSimForWorld(activeWorld, currentSeed);
      for (const boonId of runState.equippedBoonIds) {
        const def = activeWorld.boons.find((b) => b.id === boonId);
        if (def) {
          combatSim.equipBoon(def);
        }
        recordBoonFacts(boonId);
      }
      combatSim.prepareChamber(clampedChamber + 1, { resetPlayerPos: true });
      combatSim.setPlayerHp(runState.hp);
      activeDialogue = null;
      chamberClearTimer = 0;
      lastSyncedCombatKills = 0;

      if (runState.status === 'reward') {
        if (!combatSim.openRewardOffer(clampedChamber + 1)) {
          runState.status = 'playing';
          spawnChamberEncounters(getCurrentChamber());
        }
      } else if (runState.status === 'playing') {
        spawnChamberEncounters(getCurrentChamber());
      }
      return;
    }

    runState = createFreshRun(savedRun?.runId ?? 0, activeWorld.id);
    startFreshRunInWorld(activeWorld, savedRun ? undefined : baseSeed, {
      isDeathReturn: savedRun?.status === 'dead',
    });
  }

  initFromSave();

  function syncRunFromCombat(snap: CombatSnapshot): void {
    runState.hp = snap.player.hp;
    runState.maxHp = snap.player.maxHp;
    runState.qiDeviation = snap.boons.qiDeviation;

    if (snap.kills > lastSyncedCombatKills) {
      const delta = snap.kills - lastSyncedCombatKills;
      lastSyncedCombatKills = snap.kills;
      runState.kills += delta;
      daoMeta.totalKills += delta;
      daoMeta.daoInsight += delta * KILL_INSIGHT;
    }
  }

  function advanceChamber(healAmount: number): void {
    runState.chamberIndex += 1;
    runState.status = 'playing';
    chamberClearTimer = 0;
    const chamber = getCurrentChamber();
    combatSim.prepareChamber(runState.chamberIndex + 1, {
      resetPlayerPos: true,
      healAmount,
    });
    spawnChamberEncounters(chamber);
    const snap = combatSim.getSnapshot();
    runState.hp = snap.player.hp;
    runState.maxHp = snap.player.maxHp;
  }

  function step(input: CombatInput, dt: number): void {
    if (runState.status !== 'playing' || !Number.isFinite(dt) || dt <= 0) {
      return;
    }

    combatSim.step(input, dt);
    const snap = combatSim.getSnapshot();
    syncRunFromCombat(snap);

    const ws = ensureWorldState(activeWorld.id);
    ws.highestChamber = Math.max(ws.highestChamber, runState.chamberIndex + 1);

    if (!snap.player.alive) {
      runState.status = 'dead';
      daoMeta.totalDeaths += 1;
      daoMeta.lastKiller = snap.lastDamageSource ?? 'Qi Collapse';
      persist();
      return;
    }

    if (snap.enemies.length === 0) {
      chamberClearTimer += dt;
      if (chamberClearTimer >= CHAMBER_CLEAR_DELAY) {
        chamberClearTimer = 0;
        const chamber = getCurrentChamber();
        if (chamber.isBoss) {
          ws.bossDefeated = true;
          ws.flags.bossDefeated = true;
          if (!daoMeta.clearedWorldIds.includes(activeWorld.id)) {
            daoMeta.clearedWorldIds.push(activeWorld.id);
          }
          if (
            activeWorld.nextWorldId &&
            worldMap.has(activeWorld.nextWorldId) &&
            !daoMeta.unlockedWorldIds.includes(activeWorld.nextWorldId)
          ) {
            daoMeta.unlockedWorldIds.push(activeWorld.nextWorldId);
          }
          daoMeta.daoInsight += BOSS_CLEAR_INSIGHT;
          runState.status = 'breakthrough';
          triggerDialogue('boss_defeated');
          persist();
        } else if (runState.chamberIndex + 1 < activeWorld.chambers.length) {
          if (combatSim.openRewardOffer(runState.chamberIndex + 1)) {
            runState.status = 'reward';
            persist();
          } else {
            advanceChamber(BETWEEN_CHAMBER_HEAL);
            persist();
          }
        }
      }
    } else {
      chamberClearTimer = 0;
    }
  }

  function chooseBoon(boonId: string): boolean {
    if (runState.status !== 'reward') {
      return false;
    }
    if (!combatSim.chooseBoon(boonId)) {
      return false;
    }
    runState.equippedBoonIds.push(boonId);
    recordBoonFacts(boonId);
    advanceChamber(BETWEEN_CHAMBER_HEAL);
    if (getCurrentChamber().isBoss) {
      if (!triggerDialogue('boss_intro')) {
        triggerDialogue('boon_selected', boonId);
      }
    } else {
      triggerDialogue('boon_selected', boonId);
    }
    persist();
    return true;
  }

  function equipBoon(boonId: string): boolean {
    const def = activeWorld.boons.find((b) => b.id === boonId);
    if (!def) return false;
    combatSim.equipBoon(def);
    runState.equippedBoonIds.push(boonId);
    recordBoonFacts(boonId);
    const snap = combatSim.getSnapshot();
    runState.hp = snap.player.hp;
    runState.maxHp = snap.player.maxHp;
    return true;
  }

  function dismissDialogue(): boolean {
    if (!activeDialogue) {
      return false;
    }
    activeDialogue = null;
    return true;
  }

  function restartAfterDeath(seed?: number): void {
    startFreshRunInWorld(activeWorld, seed, { isDeathReturn: true });
  }

  function ascendToNextWorld(seed?: number): boolean {
    if (runState.status !== 'breakthrough' || !activeWorld.nextWorldId) {
      return false;
    }
    const nextPack = worldMap.get(activeWorld.nextWorldId);
    if (!nextPack) {
      return false;
    }
    const ws = ensureWorldState(activeWorld.id);
    ws.flags.ascended = true;
    daoMeta.ascensionCount += 1;
    startFreshRunInWorld(nextPack, seed);
    return true;
  }

  function travelToWorld(worldId: string, seed?: number): boolean {
    if (!daoMeta.unlockedWorldIds.includes(worldId)) {
      return false;
    }
    const targetPack = worldMap.get(worldId);
    if (!targetPack) {
      return false;
    }
    startFreshRunInWorld(targetPack, seed);
    return true;
  }

  function getSnapshot(): WorldRunSnapshot {
    const chamber = getCurrentChamber();
    const nextWorld = activeWorld.nextWorldId ? worldMap.get(activeWorld.nextWorldId) : undefined;
    const ws = ensureWorldState(activeWorld.id);
    return {
      world: {
        id: activeWorld.id,
        name: activeWorld.name,
        realmTier: activeWorld.realmTier,
        nextWorldId: activeWorld.nextWorldId,
        nextWorldName: nextWorld?.name ?? null,
        chamberIndex: runState.chamberIndex,
        chamberCount: activeWorld.chambers.length,
        chamberId: chamber.id,
        chamberName: chamber.name,
        isBossChamber: Boolean(chamber.isBoss),
        bossTitle: chamber.isBoss ? activeWorld.boss.title : null,
      },
      run: {
        ...runState,
        equippedBoonIds: [...runState.equippedBoonIds],
      },
      worldState: {
        ...ws,
        flags: { ...ws.flags },
      },
      daoMeta: {
        ...daoMeta,
        unlockedWorldIds: [...daoMeta.unlockedWorldIds],
        clearedWorldIds: [...daoMeta.clearedWorldIds],
        forbiddenBoonIds: [...(daoMeta.forbiddenBoonIds ?? [])],
        seenDialogueIds: [...(daoMeta.seenDialogueIds ?? [])],
      },
      combat: combatSim.getSnapshot(),
      activeDialogue,
    };
  }

  function getSaveData(): PersistedSaveData {
    return cloneSaveData(daoMeta, worldStates, runState);
  }

  function getActiveWorldPack(): WorldPack {
    return activeWorld;
  }

  return {
    step,
    chooseBoon,
    equipBoon,
    dismissDialogue,
    restartAfterDeath,
    ascendToNextWorld,
    travelToWorld,
    getSnapshot,
    getSaveData,
    getActiveWorldPack,
  };
}

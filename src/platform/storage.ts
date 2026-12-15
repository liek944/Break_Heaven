import {
  SAVE_SCHEMA_VERSION,
  type DaoMetaState,
  type PersistedSaveData,
  type RunState,
  type RunStatus,
  type WorldState,
} from '../sim/state/types';

export const SAVE_STORAGE_KEY = 'break-heaven:save';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveStorage {
  load(): PersistedSaveData | null;
  save(data: PersistedSaveData): boolean;
  clear(): void;
}

const VALID_RUN_STATUSES: ReadonlySet<RunStatus> = new Set([
  'playing',
  'reward',
  'dead',
  'breakthrough',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidDaoMeta(raw: unknown): raw is DaoMetaState {
  if (!isRecord(raw)) return false;
  return (
    typeof raw.currentWorldId === 'string' &&
    isFiniteNumber(raw.ascensionCount) &&
    isFiniteNumber(raw.totalRuns) &&
    isFiniteNumber(raw.totalDeaths) &&
    isFiniteNumber(raw.totalKills) &&
    isFiniteNumber(raw.daoInsight) &&
    isStringArray(raw.unlockedWorldIds) &&
    isStringArray(raw.clearedWorldIds) &&
    (raw.lastKiller === null || typeof raw.lastKiller === 'string') &&
    (raw.forbiddenBoonIds === undefined || isStringArray(raw.forbiddenBoonIds)) &&
    (raw.seenDialogueIds === undefined || isStringArray(raw.seenDialogueIds))
  );
}

function isValidWorldState(raw: unknown): raw is WorldState {
  if (!isRecord(raw) || !isRecord(raw.flags)) return false;
  const flagsValid = Object.values(raw.flags).every((v) => typeof v === 'boolean');
  return (
    typeof raw.worldId === 'string' &&
    isFiniteNumber(raw.attempts) &&
    isFiniteNumber(raw.bossAttempts) &&
    typeof raw.bossDefeated === 'boolean' &&
    isFiniteNumber(raw.highestChamber) &&
    flagsValid
  );
}

function isValidRunState(raw: unknown): raw is RunState {
  if (!isRecord(raw)) return false;
  return (
    isFiniteNumber(raw.runId) &&
    typeof raw.worldId === 'string' &&
    isFiniteNumber(raw.chamberIndex) &&
    isFiniteNumber(raw.hp) &&
    isFiniteNumber(raw.maxHp) &&
    isFiniteNumber(raw.kills) &&
    isStringArray(raw.equippedBoonIds) &&
    isFiniteNumber(raw.qiDeviation) &&
    typeof raw.status === 'string' &&
    VALID_RUN_STATUSES.has(raw.status as RunStatus)
  );
}

function parsePersistedSave(rawText: string): PersistedSaveData | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return null;
  }

  if (!isRecord(parsed)) return null;
  if (parsed.schemaVersion !== SAVE_SCHEMA_VERSION) return null;
  if (!isFiniteNumber(parsed.savedAt)) return null;
  if (!isValidDaoMeta(parsed.daoMeta)) return null;
  if (!isRecord(parsed.worlds)) return null;

  const worlds: Record<string, WorldState> = {};
  for (const [key, entry] of Object.entries(parsed.worlds)) {
    if (!isValidWorldState(entry) || entry.worldId !== key) {
      return null;
    }
    worlds[key] = {
      ...entry,
      flags: { ...entry.flags },
    };
  }

  let run: RunState | null = null;
  if (parsed.run !== null) {
    if (!isValidRunState(parsed.run)) return null;
    run = {
      ...parsed.run,
      equippedBoonIds: [...parsed.run.equippedBoonIds],
    };
  }

  const daoMeta: DaoMetaState = {
    ...parsed.daoMeta,
    unlockedWorldIds: [...parsed.daoMeta.unlockedWorldIds],
    clearedWorldIds: [...parsed.daoMeta.clearedWorldIds],
  };
  if (parsed.daoMeta.forbiddenBoonIds !== undefined) {
    daoMeta.forbiddenBoonIds = [...parsed.daoMeta.forbiddenBoonIds];
  }
  if (parsed.daoMeta.seenDialogueIds !== undefined) {
    daoMeta.seenDialogueIds = [...parsed.daoMeta.seenDialogueIds];
  }

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: parsed.savedAt,
    daoMeta,
    worlds,
    run,
  };
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Creates a versioned localStorage persistence adapter for 3-layer save data. */
export function createSaveStorage(backend?: StorageLike): SaveStorage {
  const storage = backend ?? resolveDefaultStorage();

  function load(): PersistedSaveData | null {
    if (!storage) return null;
    try {
      const raw = storage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return null;
      return parsePersistedSave(raw);
    } catch {
      return null;
    }
  }

  function save(data: PersistedSaveData): boolean {
    if (!storage) return false;
    try {
      const payload: PersistedSaveData = {
        ...data,
        schemaVersion: SAVE_SCHEMA_VERSION,
        savedAt: data.savedAt || Date.now(),
      };
      storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  function clear(): void {
    if (!storage) return;
    try {
      storage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // Ignore storage access errors in restricted browser contexts.
    }
  }

  return { load, save, clear };
}

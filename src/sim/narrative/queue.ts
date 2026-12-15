import type { DaoMetaState, RunState, WorldState } from '../state/types';

export type DialogueTrigger =
  | 'run_start'
  | 'boon_selected'
  | 'boss_intro'
  | 'boss_defeated'
  | 'death_return';

export type SpeakerRole = 'senior' | 'artifact' | 'boss' | 'forbidden';

export interface DialogueLine {
  speaker: string;
  title?: string;
  role: SpeakerRole;
  portraitGlyph: string;
  text: string;
}

export interface DialogueConditions {
  worldId?: string;
  lastKiller?: string | readonly string[];
  hasForbiddenEquipped?: boolean;
  everUsedForbidden?: boolean;
  forbiddenBoonId?: string;
  equippedBoonId?: string;
  minBossAttempts?: number;
  maxBossAttempts?: number;
  minAscensions?: number;
  maxAscensions?: number;
  minDeaths?: number;
  maxDeaths?: number;
  minRuns?: number;
  bossDefeated?: boolean;
  requiredFlags?: readonly string[];
  forbiddenFlags?: readonly string[];
}

export interface DialogueEntry {
  id: string;
  trigger: DialogueTrigger;
  priority: number;
  once?: boolean;
  conditions?: DialogueConditions;
  lines: readonly DialogueLine[];
  setFlags?: readonly string[];
}

export interface DialogueEvalContext {
  trigger: DialogueTrigger;
  worldId: string;
  run: RunState;
  worldState: WorldState;
  daoMeta: DaoMetaState;
  activeForbiddenIds: readonly string[];
  selectedBoonId?: string;
}

function matchesLastKiller(
  expected: string | readonly string[],
  actual: string | null,
): boolean {
  if (!actual) return false;
  return typeof expected === 'string' ? actual === expected : expected.includes(actual);
}

/** Checks whether a dialogue entry satisfies trigger, `once`, and world/run conditions. */
export function matchesDialogueConditions(
  entry: DialogueEntry,
  ctx: DialogueEvalContext,
): boolean {
  if (entry.trigger !== ctx.trigger) return false;
  if (entry.once && ctx.daoMeta.seenDialogueIds?.includes(entry.id)) return false;

  const cond = entry.conditions;
  if (!cond) return true;

  if (cond.worldId !== undefined && cond.worldId !== ctx.worldId) return false;
  if (cond.lastKiller !== undefined && !matchesLastKiller(cond.lastKiller, ctx.daoMeta.lastKiller)) {
    return false;
  }

  const hasForbidden = ctx.activeForbiddenIds.length > 0;
  if (cond.hasForbiddenEquipped !== undefined && cond.hasForbiddenEquipped !== hasForbidden) {
    return false;
  }

  const everForbidden = (ctx.daoMeta.forbiddenBoonIds?.length ?? 0) > 0;
  if (cond.everUsedForbidden !== undefined && cond.everUsedForbidden !== everForbidden) {
    return false;
  }

  if (
    cond.forbiddenBoonId !== undefined &&
    !ctx.activeForbiddenIds.includes(cond.forbiddenBoonId)
  ) {
    return false;
  }

  if (
    cond.equippedBoonId !== undefined &&
    !ctx.run.equippedBoonIds.includes(cond.equippedBoonId) &&
    ctx.selectedBoonId !== cond.equippedBoonId
  ) {
    return false;
  }

  if (cond.minBossAttempts !== undefined && ctx.worldState.bossAttempts < cond.minBossAttempts) {
    return false;
  }
  if (cond.maxBossAttempts !== undefined && ctx.worldState.bossAttempts > cond.maxBossAttempts) {
    return false;
  }
  if (cond.minAscensions !== undefined && ctx.daoMeta.ascensionCount < cond.minAscensions) {
    return false;
  }
  if (cond.maxAscensions !== undefined && ctx.daoMeta.ascensionCount > cond.maxAscensions) {
    return false;
  }
  if (cond.minDeaths !== undefined && ctx.daoMeta.totalDeaths < cond.minDeaths) {
    return false;
  }
  if (cond.maxDeaths !== undefined && ctx.daoMeta.totalDeaths > cond.maxDeaths) {
    return false;
  }
  if (cond.minRuns !== undefined && ctx.daoMeta.totalRuns < cond.minRuns) {
    return false;
  }
  if (cond.bossDefeated !== undefined && ctx.worldState.bossDefeated !== cond.bossDefeated) {
    return false;
  }

  if (cond.requiredFlags?.some((flag) => !ctx.worldState.flags[flag])) {
    return false;
  }
  if (cond.forbiddenFlags?.some((flag) => ctx.worldState.flags[flag])) {
    return false;
  }

  return true;
}

/** Returns matching dialogue entries sorted by descending priority, preserving order on ties. */
export function rankDialogues(
  entries: readonly DialogueEntry[],
  ctx: DialogueEvalContext,
): DialogueEntry[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => matchesDialogueConditions(entry, ctx))
    .sort((a, b) => b.entry.priority - a.entry.priority || a.index - b.index)
    .map(({ entry }) => entry);
}

/** Selects the highest-priority matching dialogue entry, or null when none qualify. */
export function selectDialogue(
  entries: readonly DialogueEntry[],
  ctx: DialogueEvalContext,
): DialogueEntry | null {
  return rankDialogues(entries, ctx)[0] ?? null;
}

/** Records `once` deduplication and world flags after a dialogue entry is triggered. */
export function markDialogueSeen(
  entry: DialogueEntry,
  daoMeta: DaoMetaState,
  worldState: WorldState,
): void {
  if (entry.once) {
    daoMeta.seenDialogueIds ??= [];
    if (!daoMeta.seenDialogueIds.includes(entry.id)) {
      daoMeta.seenDialogueIds.push(entry.id);
    }
  }
  if (entry.setFlags) {
    for (const flag of entry.setFlags) {
      worldState.flags[flag] = true;
    }
  }
}

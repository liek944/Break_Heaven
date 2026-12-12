import type { Rng } from '../rng';
import type {
  ActiveSynergySnapshot,
  BacklashRecord,
  BoonArchetype,
  BoonChoiceSnapshot,
  BoonDefinition,
  BoonEffect,
  BoonEngineSnapshot,
  BoonHookContext,
  BoonHookEventMap,
  BoonHookName,
  ComputedStats,
  EquippedBoonSnapshot,
  StatModifiers,
  SynergyDefinition,
  SynergyTag,
} from './types';

interface EquippedEntry {
  def: BoonDefinition;
  stacks: number;
  order: number;
}

interface ActiveSynergyEntry {
  def: SynergyDefinition;
  order: number;
}

const ARCHETYPES: readonly BoonArchetype[] = ['senior', 'artifact', 'forbidden'];

function createZeroStats(): ComputedStats {
  return {
    maxHpFlat: 0,
    damagePct: 0,
    attackSpeedPct: 0,
    moveSpeedPct: 0,
    dashCooldownPct: 0,
    techniqueCooldownPct: 0,
    artifactCooldownPct: 0,
    damageTakenPct: 0,
    rangePct: 0,
    critChance: 0,
  };
}

function addModifiers(target: ComputedStats, mods: StatModifiers | undefined, scale: number): void {
  if (!mods) return;
  target.maxHpFlat += (mods.maxHpFlat ?? 0) * scale;
  target.damagePct += (mods.damagePct ?? 0) * scale;
  target.attackSpeedPct += (mods.attackSpeedPct ?? 0) * scale;
  target.moveSpeedPct += (mods.moveSpeedPct ?? 0) * scale;
  target.dashCooldownPct += (mods.dashCooldownPct ?? 0) * scale;
  target.techniqueCooldownPct += (mods.techniqueCooldownPct ?? 0) * scale;
  target.artifactCooldownPct += (mods.artifactCooldownPct ?? 0) * scale;
  target.damageTakenPct += (mods.damageTakenPct ?? 0) * scale;
  target.rangePct += (mods.rangePct ?? 0) * scale;
  target.critChance += (mods.critChance ?? 0) * scale;
}

function shuffleWithRng<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i);
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
  return items;
}

function toChoiceSnapshot(boon: BoonDefinition, currentStacks: number): BoonChoiceSnapshot {
  return {
    id: boon.id,
    name: boon.name,
    archetype: boon.archetype,
    source: boon.source,
    rarity: boon.rarity,
    tags: [...boon.tags],
    description: boon.description,
    drawback: boon.drawback,
    currentStacks,
  };
}

export interface EmitResult<K extends BoonHookName> {
  event: BoonHookEventMap[K];
  effects: BoonEffect[];
  invokedIds: string[];
}

export interface BoonEngine {
  equip(boon: BoonDefinition): { newlyUnlockedSynergies: SynergyDefinition[] };
  emit<K extends BoonHookName>(hook: K, event: BoonHookEventMap[K], rng: Rng): EmitResult<K>;
  rollRewardChoices(pool: readonly BoonDefinition[], rng: Rng, count?: number): BoonChoiceSnapshot[];
  recordBacklash(record: BacklashRecord, qiDeviationDelta: number): void;
  getStats(): Readonly<ComputedStats>;
  getSnapshot(): BoonEngineSnapshot;
  reset(): void;
}

/**
 * Creates a deterministic, event-driven cultivation boon engine handling
 * Senior blessings, Ancient Artifacts, Forbidden drawbacks, and dual-tag synergies.
 */
export function createBoonEngine(synergies: readonly SynergyDefinition[] = []): BoonEngine {
  const equipped = new Map<string, EquippedEntry>();
  const activeSynergies = new Map<string, ActiveSynergyEntry>();
  const tagCounts = new Map<SynergyTag, number>();
  let stats: ComputedStats = createZeroStats();
  let nextOrder = 0;
  let qiDeviation = 0;
  let lastBacklash: BacklashRecord | null = null;

  function recompute(): SynergyDefinition[] {
    tagCounts.clear();
    for (const entry of equipped.values()) {
      for (const tag of entry.def.tags) {
        tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
      }
    }

    const newlyUnlockedSynergies: SynergyDefinition[] = [];
    for (const syn of synergies) {
      if (activeSynergies.has(syn.id)) continue;
      const [tagA, tagB] = syn.requiredTags;
      const unlocked =
        tagA === tagB
          ? (tagCounts.get(tagA) ?? 0) >= 2
          : (tagCounts.get(tagA) ?? 0) >= 1 && (tagCounts.get(tagB) ?? 0) >= 1;
      if (unlocked) {
        activeSynergies.set(syn.id, { def: syn, order: nextOrder++ });
        newlyUnlockedSynergies.push(syn);
      }
    }

    const nextStats = createZeroStats();
    for (const entry of equipped.values()) {
      addModifiers(nextStats, entry.def.stats, entry.stacks);
    }
    for (const syn of activeSynergies.values()) {
      addModifiers(nextStats, syn.def.stats, 1);
    }
    stats = nextStats;
    return newlyUnlockedSynergies;
  }

  function equip(boon: BoonDefinition): { newlyUnlockedSynergies: SynergyDefinition[] } {
    const existing = equipped.get(boon.id);
    if (existing) {
      existing.stacks += 1;
    } else {
      equipped.set(boon.id, { def: boon, stacks: 1, order: nextOrder++ });
    }
    const newlyUnlockedSynergies = recompute();
    return { newlyUnlockedSynergies };
  }

  function emit<K extends BoonHookName>(hook: K, event: BoonHookEventMap[K], rng: Rng): EmitResult<K> {
    interface HookRunner {
      id: string;
      priority: number;
      isSynergy: 0 | 1;
      order: number;
      stacks: number;
      fn: (ev: BoonHookEventMap[K], ctx: BoonHookContext) => void;
    }

    const runners: HookRunner[] = [];
    for (const entry of equipped.values()) {
      const fn = entry.def.hooks?.[hook];
      if (fn) {
        runners.push({
          id: entry.def.id,
          priority: entry.def.priority ?? 100,
          isSynergy: 0,
          order: entry.order,
          stacks: entry.stacks,
          fn,
        });
      }
    }
    for (const entry of activeSynergies.values()) {
      const fn = entry.def.hooks?.[hook];
      if (fn) {
        runners.push({
          id: entry.def.id,
          priority: entry.def.priority ?? 150,
          isSynergy: 1,
          order: entry.order,
          stacks: 1,
          fn,
        });
      }
    }

    runners.sort(
      (a, b) => a.priority - b.priority || a.isSynergy - b.isSynergy || a.order - b.order,
    );

    const effects: BoonEffect[] = [];
    const invokedIds: string[] = [];
    for (const runner of runners) {
      invokedIds.push(runner.id);
      runner.fn(event, {
        rng,
        stacks: runner.stacks,
        stats,
        emit(effect) {
          effects.push(effect);
        },
      });
    }

    return { event, effects, invokedIds };
  }

  function rollRewardChoices(
    pool: readonly BoonDefinition[],
    rng: Rng,
    count = 3,
  ): BoonChoiceSnapshot[] {
    if (pool.length === 0 || count <= 0) return [];

    const unowned = pool.filter((b) => !equipped.has(b.id));
    const owned = pool.filter((b) => equipped.has(b.id));
    const chosen: BoonDefinition[] = [];
    const chosenIds = new Set<string>();

    // Showcase all 3 archetypes when unowned candidates exist across each archetype.
    if (count >= 3) {
      const buckets = ARCHETYPES.map((arch) => unowned.filter((b) => b.archetype === arch));
      if (buckets.every((list) => list.length > 0)) {
        const order = shuffleWithRng([...buckets], rng);
        for (const list of order) {
          if (chosen.length >= count) break;
          const pick = rng.pick(list);
          chosen.push(pick);
          chosenIds.add(pick.id);
        }
      }
    }

    const remainingUnowned = shuffleWithRng(
      unowned.filter((b) => !chosenIds.has(b.id)),
      rng,
    );
    for (const boon of remainingUnowned) {
      if (chosen.length >= count) break;
      chosen.push(boon);
      chosenIds.add(boon.id);
    }

    if (chosen.length < count) {
      const remainingOwned = shuffleWithRng(
        owned.filter((b) => !chosenIds.has(b.id)),
        rng,
      );
      for (const boon of remainingOwned) {
        if (chosen.length >= count) break;
        chosen.push(boon);
        chosenIds.add(boon.id);
      }
    }

    return chosen.map((b) => toChoiceSnapshot(b, equipped.get(b.id)?.stacks ?? 0));
  }

  function recordBacklash(record: BacklashRecord, qiDeviationDelta: number): void {
    qiDeviation += Math.max(0, qiDeviationDelta);
    lastBacklash = { ...record };
  }

  function getStats(): Readonly<ComputedStats> {
    return stats;
  }

  function getSnapshot(): BoonEngineSnapshot {
    const equippedList: EquippedBoonSnapshot[] = Array.from(equipped.values())
      .sort((a, b) => a.order - b.order)
      .map(({ def, stacks }) => ({
        id: def.id,
        name: def.name,
        archetype: def.archetype,
        source: def.source,
        rarity: def.rarity,
        tags: [...def.tags],
        description: def.description,
        drawback: def.drawback,
        stacks,
      }));

    const synergyList: ActiveSynergySnapshot[] = Array.from(activeSynergies.values())
      .sort((a, b) => a.order - b.order)
      .map(({ def }) => ({
        id: def.id,
        name: def.name,
        requiredTags: [...def.requiredTags] as [SynergyTag, SynergyTag],
        rarity: def.rarity,
        description: def.description,
      }));

    return {
      equipped: equippedList,
      activeSynergies: synergyList,
      tags: Array.from(tagCounts.keys()),
      stats: { ...stats },
      qiDeviation,
      lastBacklash: lastBacklash ? { ...lastBacklash } : null,
    };
  }

  function reset(): void {
    equipped.clear();
    activeSynergies.clear();
    tagCounts.clear();
    stats = createZeroStats();
    nextOrder = 0;
    qiDeviation = 0;
    lastBacklash = null;
  }

  return {
    equip,
    emit,
    rollRewardChoices,
    recordBacklash,
    getStats,
    getSnapshot,
    reset,
  };
}

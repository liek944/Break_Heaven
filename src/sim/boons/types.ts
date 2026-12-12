import type { Rng } from '../rng';

export type BoonArchetype = 'senior' | 'artifact' | 'forbidden';
export type BoonRarity = 'common' | 'rare' | 'epic' | 'immortal';
export type SynergyTag = 'thunder' | 'flame' | 'sword' | 'shadow' | 'jade' | 'blood';
export type BoonHookName = 'onAttack' | 'onDash' | 'onHit' | 'onKill' | 'onCast' | 'onTakeDamage';

export interface StatModifiers {
  maxHpFlat?: number;
  damagePct?: number;
  attackSpeedPct?: number;
  moveSpeedPct?: number;
  dashCooldownPct?: number;
  techniqueCooldownPct?: number;
  artifactCooldownPct?: number;
  damageTakenPct?: number;
  rangePct?: number;
  critChance?: number;
}

export interface ComputedStats {
  maxHpFlat: number;
  damagePct: number;
  attackSpeedPct: number;
  moveSpeedPct: number;
  dashCooldownPct: number;
  techniqueCooldownPct: number;
  artifactCooldownPct: number;
  damageTakenPct: number;
  rangePct: number;
  critChance: number;
}

export interface OnAttackEvent {
  comboStep: number;
  baseDamage: number;
  damage: number;
  range: number;
}

export interface OnDashEvent {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  invulnDuration: number;
}

export interface OnHitEvent {
  enemyId: number;
  source: 'attack' | 'technique' | 'artifact' | 'boon';
  damage: number;
  x: number;
  y: number;
}

export interface OnKillEvent {
  enemyId: number;
  x: number;
  y: number;
  totalKills: number;
}

export interface OnCastEvent {
  castKind: 'technique' | 'artifact';
  baseDamage: number;
  damage: number;
  radius: number;
}

export interface OnTakeDamageEvent {
  rawDamage: number;
  damage: number;
  attackerId: number;
}

export interface BoonHookEventMap {
  onAttack: OnAttackEvent;
  onDash: OnDashEvent;
  onHit: OnHitEvent;
  onKill: OnKillEvent;
  onCast: OnCastEvent;
  onTakeDamage: OnTakeDamageEvent;
}

export type BoonEffect =
  | { kind: 'heal'; amount: number; sourceId: string }
  | {
      kind: 'selfDamage';
      amount: number;
      nonLethal: boolean;
      qiDeviationDelta: number;
      label: string;
      sourceId: string;
    }
  | {
      kind: 'aoeBurst';
      x?: number;
      y?: number;
      radius: number;
      damage: number;
      knockback: number;
      sourceId: string;
    }
  | {
      kind: 'cooldownRefund';
      dash?: number;
      technique?: number;
      artifact?: number;
      sourceId: string;
    }
  | { kind: 'grantInvuln'; duration: number; sourceId: string };

export interface BoonHookContext {
  rng: Rng;
  stacks: number;
  stats: Readonly<ComputedStats>;
  emit(effect: BoonEffect): void;
}

export type BoonHookMap = {
  [K in BoonHookName]: (event: BoonHookEventMap[K], ctx: BoonHookContext) => void;
};

export interface BoonDefinition {
  id: string;
  name: string;
  archetype: BoonArchetype;
  source: string;
  rarity: BoonRarity;
  tags: readonly SynergyTag[];
  description: string;
  drawback?: string;
  priority?: number;
  stats?: StatModifiers;
  hooks?: Partial<BoonHookMap>;
}

export interface SynergyDefinition {
  id: string;
  name: string;
  requiredTags: readonly [SynergyTag, SynergyTag];
  rarity: BoonRarity;
  description: string;
  priority?: number;
  stats?: StatModifiers;
  hooks?: Partial<BoonHookMap>;
}

export interface EquippedBoonSnapshot {
  id: string;
  name: string;
  archetype: BoonArchetype;
  source: string;
  rarity: BoonRarity;
  tags: readonly SynergyTag[];
  description: string;
  drawback?: string;
  stacks: number;
}

export interface ActiveSynergySnapshot {
  id: string;
  name: string;
  requiredTags: readonly [SynergyTag, SynergyTag];
  rarity: BoonRarity;
  description: string;
}

export interface BacklashRecord {
  boonId: string;
  label: string;
  selfDamage: number;
  tick: number;
}

export interface BoonChoiceSnapshot {
  id: string;
  name: string;
  archetype: BoonArchetype;
  source: string;
  rarity: BoonRarity;
  tags: readonly SynergyTag[];
  description: string;
  drawback?: string;
  currentStacks: number;
}

export interface BoonRewardOffer {
  waveCleared: number;
  choices: readonly BoonChoiceSnapshot[];
}

export interface BoonEngineSnapshot {
  equipped: readonly EquippedBoonSnapshot[];
  activeSynergies: readonly ActiveSynergySnapshot[];
  tags: readonly SynergyTag[];
  stats: Readonly<ComputedStats>;
  qiDeviation: number;
  lastBacklash: BacklashRecord | null;
}

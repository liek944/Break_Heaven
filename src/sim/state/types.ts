import type { BoonDefinition, SynergyDefinition } from '../boons/types';
import type { ChamberBounds } from '../iso';
import type { DialogueEntry } from '../narrative/queue';

export const SAVE_SCHEMA_VERSION = 1 as const;

export type MinionEnemyKind = 'disciple' | 'brute';

export interface WorldPalette {
  floor: number;
  tileAlt: number;
  grid: number;
  border: number;
  ringOuter: number;
  ringInner: number;
  pillarGlow: number;
  bossColor: number;
  bossAccent: number;
}

export interface ChamberEnemySpawn {
  kind: MinionEnemyKind;
  count: number;
}

export interface ChamberDefinition {
  id: string;
  name: string;
  isBoss?: boolean;
  enemies?: readonly ChamberEnemySpawn[];
}

export interface BossPhaseDefinition {
  phase: number;
  hpThresholdPct: number;
  name: string;
  speedMul: number;
  damageMul: number;
  telegraphMul: number;
  hitArc: number;
  hitRadius: number;
  summonKinds?: readonly MinionEnemyKind[];
}

export interface BossDefinition {
  id: string;
  name: string;
  title: string;
  maxHp: number;
  radius: number;
  speed: number;
  attackRange: number;
  telegraphDuration: number;
  attackDuration: number;
  recoverDuration: number;
  damage: number;
  knockback: number;
  hitArc: number;
  hitRadius: number;
  phases: readonly BossPhaseDefinition[];
}

export interface WorldPack {
  id: string;
  name: string;
  realmTier: number;
  nextWorldId: string | null;
  bounds: ChamberBounds;
  palette: WorldPalette;
  enemyScale: number;
  chambers: readonly ChamberDefinition[];
  boss: BossDefinition;
  boons: readonly BoonDefinition[];
  synergies: readonly SynergyDefinition[];
  dialogues?: readonly DialogueEntry[];
}

export type RunStatus = 'playing' | 'reward' | 'dead' | 'breakthrough';

export interface RunState {
  runId: number;
  worldId: string;
  chamberIndex: number;
  hp: number;
  maxHp: number;
  kills: number;
  equippedBoonIds: string[];
  qiDeviation: number;
  status: RunStatus;
}

export interface WorldState {
  worldId: string;
  attempts: number;
  bossAttempts: number;
  bossDefeated: boolean;
  highestChamber: number;
  flags: Record<string, boolean>;
}

export interface DaoMetaState {
  currentWorldId: string;
  ascensionCount: number;
  totalRuns: number;
  totalDeaths: number;
  totalKills: number;
  daoInsight: number;
  unlockedWorldIds: string[];
  clearedWorldIds: string[];
  lastKiller: string | null;
  forbiddenBoonIds?: string[];
  seenDialogueIds?: string[];
}

export interface PersistedSaveData {
  schemaVersion: typeof SAVE_SCHEMA_VERSION;
  savedAt: number;
  daoMeta: DaoMetaState;
  worlds: Record<string, WorldState>;
  run: RunState | null;
}

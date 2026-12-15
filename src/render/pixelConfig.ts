import type { EnemySnapshot, PlayerSnapshot } from '../sim/combat';
import { worldToIso, type ChamberBounds } from '../sim/iso';
import type { WorldPalette } from '../sim/state/types';

/** Each native pixel-art texel occupies 2 virtual isometric units (32x16 tile -> 64x32 iso). */
export const PIXEL_UNIT = 2;

export type RealmVisualTheme = 'mortal' | 'azure';
export type BossVisualVariant = 'stone' | 'azure';

export interface PlayerPoseFrame {
  frameName: string;
  flipX: boolean;
}

export interface EnemyPoseFrame {
  frameName: string;
  flipX: boolean;
  bossVariant?: BossVisualVariant;
  enraged?: boolean;
}

/** Infers Mortal vs Azure visual pack cleanly from the active world palette. */
export function detectRealmTheme(palette: WorldPalette): RealmVisualTheme {
  const borderR = (palette.border >> 16) & 0xff;
  const borderB = palette.border & 0xff;
  if (borderB > borderR + 40) {
    return 'azure';
  }
  return 'mortal';
}

/** Deterministic integer hash in [0, 1) for stable tile weathering & cracks. */
function hashTile(gx: number, gy: number): number {
  let n = (gx * 374761393 + gy * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967296;
}

/**
 * Selects one of the 6 tile variants (0..5) for grid coordinate (gx, gy):
 *  - 4: gilded / azure border slab along outer perimeter
 *  - 5: carved Dao seal tile at cardinal inner courtyard markers
 *  - 2: weathered fissure crack
 *  - 3: jade moss / spirit-vein crack
 *  - 0/1: subtle alternating stone checkerboard
 */
export function selectTileVariant(gx: number, gy: number, bounds: ChamberBounds): number {
  const isBorder =
    gx === bounds.minX ||
    gx === bounds.maxX - 1 ||
    gy === bounds.minY ||
    gy === bounds.maxY - 1;
  if (isBorder) {
    return 4;
  }

  // Cardinal inner Dao seal tiles surrounding the Bagua formation
  if (
    (gx === -3 && gy === 0) ||
    (gx === 2 && gy === 0) ||
    (gx === 0 && gy === -3) ||
    (gx === 0 && gy === 2)
  ) {
    return 5;
  }

  const h = hashTile(gx, gy);
  if (h > 0.88) return 2;
  if (h < 0.1) return 3;
  return (gx + gy) & 1;
}

/**
 * Computes a clean pixel-art camera zoom quantized in 0.25 steps so pixel
 * clusters remain sharp across desktop (1280x720) and mobile viewports.
 */
export function computePixelCameraZoom(viewW: number, viewH: number): number {
  const raw = Math.min(viewW / 760, viewH / 560);
  const clamped = Math.max(0.75, Math.min(1.5, raw));
  return Math.round(clamped * 4) / 4;
}

/** Snaps a coordinate onto the unified pixel-art grid. */
export function snapToPixelGrid(value: number, step = PIXEL_UNIT): number {
  return Math.round(value / step) * step;
}

/** Resolves facing direction into a horizontal sprite flip matching isometric screen X. */
export function shouldFlipLeft(facingX: number, facingY: number): boolean {
  const isoFacing = worldToIso(facingX, facingY);
  return isoFacing.x < -0.001;
}

/** Selects the animated frame name and horizontal flip for the Player Cultivator. */
export function selectPlayerPose(player: PlayerSnapshot, time: number): PlayerPoseFrame {
  const flipX = shouldFlipLeft(player.facingX, player.facingY);

  if (player.dashTimer > 0) {
    const f = Math.floor(time * 20) % 2;
    return { frameName: `player_dash_${f}`, flipX };
  }

  // Show active sword strike pose during the opening swing window of attackCooldown
  if (player.attackCooldown > 0.06 && player.comboStep >= 1 && player.comboStep <= 3) {
    return { frameName: `player_attack${player.comboStep}`, flipX };
  }

  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 0.35) {
    const f = Math.floor(time * 10) % 4;
    return { frameName: `player_run_${f}`, flipX };
  }

  const f = Math.floor(time * 4.5) % 4;
  return { frameName: `player_idle_${f}`, flipX };
}

/** Selects the animated frame name, flip, and boss styling for any active enemy. */
export function selectEnemyPose(enemy: EnemySnapshot, time: number): EnemyPoseFrame {
  const flipX = shouldFlipLeft(enemy.facingX, enemy.facingY);
  const phaseOffset = (enemy.id * 0.37) % 1;

  if (enemy.kind === 'boss') {
    const bossVariant: BossVisualVariant =
      enemy.bossId === 'boss-azure-tempest' ? 'azure' : 'stone';
    const enraged = (enemy.bossPhase ?? 1) > 1;
    const prefix = `boss_${bossVariant}${enraged ? '_p2' : ''}`;

    if (enemy.state === 'telegraph') {
      const f = Math.floor((time + phaseOffset) * 9) % 2;
      return { frameName: `${prefix}_telegraph_${f}`, flipX, bossVariant, enraged };
    }
    if (enemy.state === 'attack') {
      return { frameName: `${prefix}_attack`, flipX, bossVariant, enraged };
    }
    const f = Math.floor((time + phaseOffset) * 5) % 4;
    return { frameName: `${prefix}_idle_${f}`, flipX, bossVariant, enraged };
  }

  const prefix = enemy.kind === 'brute' ? 'brute' : 'disciple';
  if (enemy.state === 'telegraph') {
    const f = Math.floor((time + phaseOffset) * 10) % 2;
    return { frameName: `${prefix}_telegraph_${f}`, flipX };
  }
  if (enemy.state === 'attack') {
    return { frameName: `${prefix}_attack`, flipX };
  }
  const f = Math.floor((time + phaseOffset) * (enemy.kind === 'brute' ? 5.5 : 7.5)) % 4;
  return { frameName: `${prefix}_walk_${f}`, flipX };
}

import {
  DEFAULT_CHAMBER_BOUNDS,
  clampToChamber,
  screenDirToWorld,
  type ChamberBounds,
  type Vec2,
} from './iso';
import { createSeededRng, type Rng } from './rng';

export type EnemyKind = 'disciple' | 'brute';
export type EnemyAiState = 'chase' | 'telegraph' | 'attack' | 'recover';
export type SlashKind = 'combo1' | 'combo2' | 'combo3' | 'technique' | 'artifact' | 'enemy';

export interface CombatInput {
  moveX: number;
  moveY: number;
  aimX?: number;
  aimY?: number;
  attack: boolean;
  dash: boolean;
  technique: boolean;
  artifact: boolean;
}

export interface SlashVfx {
  id: number;
  kind: SlashKind;
  x: number;
  y: number;
  angle: number;
  radius: number;
  arc: number;
  ttl: number;
  duration: number;
}

export interface PlayerSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facingX: number;
  facingY: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  comboStep: number;
  comboWindowTimer: number;
  attackCooldown: number;
  dashTimer: number;
  dashCooldown: number;
  invulnTimer: number;
  techniqueCooldown: number;
  artifactCooldown: number;
  hitFlashTimer: number;
}

export interface EnemySnapshot {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  radius: number;
  facingX: number;
  facingY: number;
  hp: number;
  maxHp: number;
  state: EnemyAiState;
  telegraphProgress: number;
  targetAngle: number;
  hitArc: number;
  hitRadius: number;
  hitFlashTimer: number;
}

export interface CombatSnapshot {
  tick: number;
  time: number;
  wave: number;
  kills: number;
  bounds: ChamberBounds;
  player: PlayerSnapshot;
  enemies: readonly EnemySnapshot[];
  slashes: readonly SlashVfx[];
  cameraShake: number;
}

export interface CombatSimOptions {
  seed?: number;
  rng?: Rng;
  bounds?: ChamberBounds;
  spawnInitialWave?: boolean;
}

export interface CombatSim {
  step(input: CombatInput, dt: number): void;
  reset(seed?: number): void;
  spawnEnemy(kind: EnemyKind, x: number, y: number): number;
  getSnapshot(): CombatSnapshot;
}

interface ComboSpec {
  kind: 'combo1' | 'combo2' | 'combo3';
  damage: number;
  range: number;
  arc: number;
  knockback: number;
  cooldown: number;
  window: number;
  lunge: number;
  shake: number;
}

interface EnemyStats {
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
}

interface InternalEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  kbVx: number;
  kbVy: number;
  radius: number;
  facingX: number;
  facingY: number;
  hp: number;
  maxHp: number;
  state: EnemyAiState;
  stateTimer: number;
  telegraphProgress: number;
  targetAngle: number;
  attackHitDone: boolean;
  hitArc: number;
  hitRadius: number;
  hitFlashTimer: number;
}

const PLAYER_MAX_HP = 100;
const PLAYER_RADIUS = 0.34;
const PLAYER_MOVE_SPEED = 4.6;
const DASH_SPEED = 14.0;
const DASH_DURATION = 0.16;
const DASH_IFRAMES = 0.22;
const DASH_COOLDOWN = 0.45;
const TECHNIQUE_DAMAGE = 38;
const TECHNIQUE_RADIUS = 2.65;
const TECHNIQUE_KNOCKBACK = 9.5;
const TECHNIQUE_COOLDOWN = 3.0;
const ARTIFACT_DAMAGE = 24;
const ARTIFACT_RADIUS = 3.2;
const ARTIFACT_KNOCKBACK = 11.0;
const ARTIFACT_IFRAMES = 0.25;
const ARTIFACT_COOLDOWN = 6.0;
const KNOCKBACK_DAMPING = 10;
const HIT_FLASH_DURATION = 0.12;
const WAVE_RESPAWN_DELAY = 0.7;

const COMBO_SPECS: readonly [ComboSpec, ComboSpec, ComboSpec] = [
  {
    kind: 'combo1',
    damage: 18,
    range: 1.95,
    arc: 1.9,
    knockback: 4.5,
    cooldown: 0.22,
    window: 0.55,
    lunge: 3.2,
    shake: 0.12,
  },
  {
    kind: 'combo2',
    damage: 22,
    range: 2.05,
    arc: 2.1,
    knockback: 5.2,
    cooldown: 0.22,
    window: 0.55,
    lunge: 3.6,
    shake: 0.16,
  },
  {
    kind: 'combo3',
    damage: 34,
    range: 2.35,
    arc: 2.5,
    knockback: 8.5,
    cooldown: 0.34,
    window: 0,
    lunge: 5.0,
    shake: 0.32,
  },
];

const ENEMY_STATS: Record<EnemyKind, EnemyStats> = {
  disciple: {
    maxHp: 55,
    radius: 0.34,
    speed: 2.65,
    attackRange: 1.6,
    telegraphDuration: 0.55,
    attackDuration: 0.12,
    recoverDuration: 0.55,
    damage: 12,
    knockback: 5.5,
    hitArc: 1.5,
    hitRadius: 1.85,
  },
  brute: {
    maxHp: 110,
    radius: 0.48,
    speed: 1.75,
    attackRange: 1.9,
    telegraphDuration: 0.85,
    attackDuration: 0.15,
    recoverDuration: 0.8,
    damage: 22,
    knockback: 9.0,
    hitArc: Math.PI * 2,
    hitRadius: 2.05,
  },
};

function normalizeVec(x: number, y: number, fallback: Vec2 = { x: 1, y: 0 }): Vec2 {
  const mag = Math.hypot(x, y);
  if (!Number.isFinite(mag) || mag < 1e-6) {
    return fallback;
  }
  return { x: x / mag, y: y / mag };
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function isWithinCone(
  originX: number,
  originY: number,
  targetX: number,
  targetY: number,
  targetRadius: number,
  facingAngle: number,
  range: number,
  arc: number,
): boolean {
  const dx = targetX - originX;
  const dy = targetY - originY;
  const dist = Math.hypot(dx, dy);
  if (dist > range + targetRadius) {
    return false;
  }
  if (dist < 1e-4 || arc >= Math.PI * 2 - 1e-4) {
    return true;
  }
  return angleDiff(Math.atan2(dy, dx), facingAngle) <= arc * 0.5;
}

/** Creates a deterministic, headless isometric action-combat simulation. */
export function createCombatSim(options: CombatSimOptions = {}): CombatSim {
  const initialSeed = options.seed ?? 10801;
  const externalRng = options.rng;
  const bounds: ChamberBounds = { ...(options.bounds ?? DEFAULT_CHAMBER_BOUNDS) };
  const spawnInitialWave = options.spawnInitialWave ?? true;

  let rng: Rng = externalRng ?? createSeededRng(initialSeed);
  let tick = 0;
  let time = 0;
  let wave = 1;
  let kills = 0;
  let waveDelayTimer = 0;
  let cameraShake = 0;
  let nextEnemyId = 1;
  let nextSlashId = 1;

  let player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    kbVx: 0,
    kbVy: 0,
    dashDirX: 1,
    dashDirY: 0,
    radius: PLAYER_RADIUS,
    facingX: 1,
    facingY: 0,
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    alive: true,
    comboStep: 0,
    comboWindowTimer: 0,
    attackCooldown: 0,
    dashTimer: 0,
    dashCooldown: 0,
    invulnTimer: 0,
    techniqueCooldown: 0,
    artifactCooldown: 0,
    hitFlashTimer: 0,
  };

  let enemies: InternalEnemy[] = [];
  let slashes: SlashVfx[] = [];

  function addSlash(
    kind: SlashKind,
    x: number,
    y: number,
    angle: number,
    radius: number,
    arc: number,
    duration: number,
  ): void {
    slashes.push({
      id: nextSlashId++,
      kind,
      x,
      y,
      angle,
      radius,
      arc,
      ttl: duration,
      duration,
    });
  }

  function spawnEnemy(kind: EnemyKind, x: number, y: number): number {
    const stats = ENEMY_STATS[kind];
    const clamped = clampToChamber(x, y, stats.radius, bounds);
    const dirToPlayer = normalizeVec(player.x - clamped.x, player.y - clamped.y);
    const id = nextEnemyId++;
    enemies.push({
      id,
      kind,
      x: clamped.x,
      y: clamped.y,
      kbVx: 0,
      kbVy: 0,
      radius: stats.radius,
      facingX: dirToPlayer.x,
      facingY: dirToPlayer.y,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      state: 'chase',
      stateTimer: 0,
      telegraphProgress: 0,
      targetAngle: Math.atan2(dirToPlayer.y, dirToPlayer.x),
      attackHitDone: false,
      hitArc: stats.hitArc,
      hitRadius: stats.hitRadius,
      hitFlashTimer: 0,
    });
    return id;
  }

  function spawnWave(waveNum: number): void {
    const count = 2 + Math.min(waveNum, 4);
    const margin = 0.9;
    for (let i = 0; i < count; i += 1) {
      const kind: EnemyKind = waveNum >= 2 && i % 3 === 2 ? 'brute' : 'disciple';
      let sx = 0;
      let sy = 0;
      for (let attempt = 0; attempt < 12; attempt += 1) {
        sx = rng.range(bounds.minX + margin, bounds.maxX - margin);
        sy = rng.range(bounds.minY + margin, bounds.maxY - margin);
        if (Math.hypot(sx - player.x, sy - player.y) >= 3.2) {
          break;
        }
      }
      spawnEnemy(kind, sx, sy);
    }
  }

  function reset(seed?: number): void {
    if (seed !== undefined) {
      rng = createSeededRng(seed);
    } else {
      rng = externalRng ?? createSeededRng(initialSeed);
    }
    tick = 0;
    time = 0;
    wave = 1;
    kills = 0;
    waveDelayTimer = 0;
    cameraShake = 0;
    nextEnemyId = 1;
    nextSlashId = 1;
    enemies = [];
    slashes = [];
    player = {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      kbVx: 0,
      kbVy: 0,
      dashDirX: 1,
      dashDirY: 0,
      radius: PLAYER_RADIUS,
      facingX: 1,
      facingY: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      alive: true,
      comboStep: 0,
      comboWindowTimer: 0,
      attackCooldown: 0,
      dashTimer: 0,
      dashCooldown: 0,
      invulnTimer: 0,
      techniqueCooldown: 0,
      artifactCooldown: 0,
      hitFlashTimer: 0,
    };

    if (spawnInitialWave) {
      spawnWave(1);
    }
  }

  function damageEnemiesInArea(
    range: number,
    arc: number,
    facingAngle: number,
    damage: number,
    knockback: number,
  ): number {
    let hits = 0;
    for (const enemy of enemies) {
      if (enemy.hp <= 0) continue;
      if (!isWithinCone(player.x, player.y, enemy.x, enemy.y, enemy.radius, facingAngle, range, arc)) {
        continue;
      }
      enemy.hp = Math.max(0, enemy.hp - damage);
      enemy.hitFlashTimer = HIT_FLASH_DURATION;
      const kbDir = normalizeVec(enemy.x - player.x, enemy.y - player.y, {
        x: Math.cos(facingAngle),
        y: Math.sin(facingAngle),
      });
      enemy.kbVx += kbDir.x * knockback;
      enemy.kbVy += kbDir.y * knockback;
      hits += 1;
    }
    return hits;
  }

  function stepPlayerActions(input: CombatInput, worldMove: Vec2): void {
    const moveMag = Math.hypot(worldMove.x, worldMove.y);

    if (input.aimX !== undefined && input.aimY !== undefined) {
      const aim = normalizeVec(input.aimX, input.aimY, { x: player.facingX, y: player.facingY });
      player.facingX = aim.x;
      player.facingY = aim.y;
    } else if (moveMag > 1e-4) {
      const dir = normalizeVec(worldMove.x, worldMove.y);
      player.facingX = dir.x;
      player.facingY = dir.y;
    }

    if (input.dash && player.dashCooldown <= 0) {
      const dashDir = moveMag > 1e-4
        ? normalizeVec(worldMove.x, worldMove.y)
        : { x: player.facingX, y: player.facingY };
      player.dashDirX = dashDir.x;
      player.dashDirY = dashDir.y;
      player.facingX = dashDir.x;
      player.facingY = dashDir.y;
      player.dashTimer = DASH_DURATION;
      player.dashCooldown = DASH_COOLDOWN;
      player.invulnTimer = Math.max(player.invulnTimer, DASH_IFRAMES);
    }

    const facingAngle = Math.atan2(player.facingY, player.facingX);

    if (input.attack && player.attackCooldown <= 0 && player.dashTimer <= 0) {
      const nextIdx = player.comboWindowTimer > 0 && player.comboStep < 3 ? player.comboStep : 0;
      const spec = COMBO_SPECS[nextIdx]!;
      player.comboStep = nextIdx + 1;
      player.attackCooldown = spec.cooldown;
      player.comboWindowTimer = spec.window;
      player.kbVx += player.facingX * spec.lunge;
      player.kbVy += player.facingY * spec.lunge;

      const hits = damageEnemiesInArea(spec.range, spec.arc, facingAngle, spec.damage, spec.knockback);
      addSlash(spec.kind, player.x, player.y, facingAngle, spec.range, spec.arc, 0.16);
      if (hits > 0) {
        cameraShake = Math.min(0.6, cameraShake + spec.shake);
      }
    }

    if (input.technique && player.techniqueCooldown <= 0) {
      player.techniqueCooldown = TECHNIQUE_COOLDOWN;
      damageEnemiesInArea(TECHNIQUE_RADIUS, Math.PI * 2, facingAngle, TECHNIQUE_DAMAGE, TECHNIQUE_KNOCKBACK);
      addSlash('technique', player.x, player.y, 0, TECHNIQUE_RADIUS, Math.PI * 2, 0.28);
      cameraShake = Math.min(0.6, cameraShake + 0.28);
    }

    if (input.artifact && player.artifactCooldown <= 0) {
      // shortcut: placeholder talisman guard pulse until BH-03 boon engine wires real artifacts
      player.artifactCooldown = ARTIFACT_COOLDOWN;
      player.invulnTimer = Math.max(player.invulnTimer, ARTIFACT_IFRAMES);
      damageEnemiesInArea(ARTIFACT_RADIUS, Math.PI * 2, facingAngle, ARTIFACT_DAMAGE, ARTIFACT_KNOCKBACK);
      addSlash('artifact', player.x, player.y, 0, ARTIFACT_RADIUS, Math.PI * 2, 0.34);
      cameraShake = Math.min(0.6, cameraShake + 0.22);
    }
  }

  function stepEnemies(dt: number): void {
    const damp = Math.exp(-KNOCKBACK_DAMPING * dt);

    for (const enemy of enemies) {
      const stats = ENEMY_STATS[enemy.kind];
      enemy.hitFlashTimer = Math.max(0, enemy.hitFlashTimer - dt);

      const toPlayerX = player.x - enemy.x;
      const toPlayerY = player.y - enemy.y;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerY);
      const dirToPlayer = normalizeVec(toPlayerX, toPlayerY, { x: enemy.facingX, y: enemy.facingY });

      let moveVx = 0;
      let moveVy = 0;

      if (enemy.state === 'chase') {
        enemy.facingX = dirToPlayer.x;
        enemy.facingY = dirToPlayer.y;
        enemy.telegraphProgress = 0;
        if (player.alive && distToPlayer <= stats.attackRange) {
          enemy.state = 'telegraph';
          enemy.stateTimer = stats.telegraphDuration;
          enemy.targetAngle = Math.atan2(dirToPlayer.y, dirToPlayer.x);
          enemy.attackHitDone = false;
        } else if (player.alive) {
          moveVx = dirToPlayer.x * stats.speed;
          moveVy = dirToPlayer.y * stats.speed;
        }
      } else if (enemy.state === 'telegraph') {
        enemy.stateTimer -= dt;
        enemy.telegraphProgress = Math.min(1, Math.max(0, 1 - enemy.stateTimer / stats.telegraphDuration));
        if (enemy.stateTimer <= 0) {
          enemy.state = 'attack';
          enemy.stateTimer = stats.attackDuration;
          enemy.telegraphProgress = 1;
          addSlash('enemy', enemy.x, enemy.y, enemy.targetAngle, stats.hitRadius, stats.hitArc, 0.16);
        }
      } else if (enemy.state === 'attack') {
        if (!enemy.attackHitDone && player.alive) {
          enemy.attackHitDone = true;
          if (
            player.invulnTimer <= 0 &&
            isWithinCone(
              enemy.x,
              enemy.y,
              player.x,
              player.y,
              player.radius,
              enemy.targetAngle,
              stats.hitRadius,
              stats.hitArc,
            )
          ) {
            player.hp = Math.max(0, player.hp - stats.damage);
            player.hitFlashTimer = HIT_FLASH_DURATION;
            player.invulnTimer = Math.max(player.invulnTimer, 0.2);
            const kb = normalizeVec(player.x - enemy.x, player.y - enemy.y, {
              x: Math.cos(enemy.targetAngle),
              y: Math.sin(enemy.targetAngle),
            });
            player.kbVx += kb.x * stats.knockback;
            player.kbVy += kb.y * stats.knockback;
            cameraShake = Math.min(0.6, cameraShake + 0.35);
            if (player.hp <= 0) {
              player.alive = false;
            }
          }
        }

        enemy.stateTimer -= dt;
        if (enemy.stateTimer <= 0) {
          enemy.state = 'recover';
          enemy.stateTimer = stats.recoverDuration;
          enemy.telegraphProgress = 0;
        }
      } else {
        enemy.stateTimer -= dt;
        if (enemy.stateTimer <= 0) {
          enemy.state = 'chase';
          enemy.stateTimer = 0;
        }
      }

      enemy.x += (moveVx + enemy.kbVx) * dt;
      enemy.y += (moveVy + enemy.kbVy) * dt;
      enemy.kbVx *= damp;
      enemy.kbVy *= damp;

      const clamped = clampToChamber(enemy.x, enemy.y, enemy.radius, bounds);
      enemy.x = clamped.x;
      enemy.y = clamped.y;
    }

    // Soft pairwise separation keeps overlapping enemies readable.
    for (let i = 0; i < enemies.length; i += 1) {
      const a = enemies[i]!;
      for (let j = i + 1; j < enemies.length; j += 1) {
        const b = enemies[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const minDist = a.radius + b.radius;
        if (dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const dir = dist > 1e-5 ? { x: dx / dist, y: dy / dist } : { x: 1, y: 0 };
          a.x -= dir.x * push;
          a.y -= dir.y * push;
          b.x += dir.x * push;
          b.y += dir.y * push;
        }
      }
      const clamped = clampToChamber(a.x, a.y, a.radius, bounds);
      a.x = clamped.x;
      a.y = clamped.y;
    }
  }

  function step(input: CombatInput, dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) {
      return;
    }

    tick += 1;
    time += dt;
    cameraShake = Math.max(0, cameraShake - dt * 1.8);

    for (let i = slashes.length - 1; i >= 0; i -= 1) {
      const s = slashes[i]!;
      s.ttl -= dt;
      if (s.ttl <= 0) {
        slashes.splice(i, 1);
      }
    }

    player.attackCooldown = Math.max(0, player.attackCooldown - dt);
    player.comboWindowTimer = Math.max(0, player.comboWindowTimer - dt);
    if (player.comboWindowTimer === 0 && player.attackCooldown === 0) {
      player.comboStep = 0;
    }
    player.dashCooldown = Math.max(0, player.dashCooldown - dt);
    player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    player.techniqueCooldown = Math.max(0, player.techniqueCooldown - dt);
    player.artifactCooldown = Math.max(0, player.artifactCooldown - dt);
    player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);

    const worldMove = player.alive ? screenDirToWorld(input.moveX, input.moveY) : { x: 0, y: 0 };
    if (player.alive) {
      stepPlayerActions(input, worldMove);
    }

    const damp = Math.exp(-KNOCKBACK_DAMPING * dt);
    if (player.alive && player.dashTimer > 0) {
      player.dashTimer = Math.max(0, player.dashTimer - dt);
      player.vx = player.dashDirX * DASH_SPEED;
      player.vy = player.dashDirY * DASH_SPEED;
    } else if (player.alive) {
      player.vx = worldMove.x * PLAYER_MOVE_SPEED;
      player.vy = worldMove.y * PLAYER_MOVE_SPEED;
    } else {
      player.vx = 0;
      player.vy = 0;
    }

    player.x += (player.vx + player.kbVx) * dt;
    player.y += (player.vy + player.kbVy) * dt;
    player.kbVx *= damp;
    player.kbVy *= damp;

    const playerClamped = clampToChamber(player.x, player.y, player.radius, bounds);
    player.x = playerClamped.x;
    player.y = playerClamped.y;

    stepEnemies(dt);

    const beforeCount = enemies.length;
    enemies = enemies.filter((e) => e.hp > 0);
    const defeated = beforeCount - enemies.length;
    if (defeated > 0) {
      kills += defeated;
    }

    if (enemies.length === 0 && player.alive && spawnInitialWave) {
      if (waveDelayTimer <= 0) {
        waveDelayTimer = WAVE_RESPAWN_DELAY;
      } else {
        waveDelayTimer -= dt;
        if (waveDelayTimer <= 0) {
          waveDelayTimer = 0;
          wave += 1;
          spawnWave(wave);
        }
      }
    }
  }

  function getSnapshot(): CombatSnapshot {
    return {
      tick,
      time,
      wave,
      kills,
      bounds: { ...bounds },
      cameraShake,
      player: {
        x: player.x,
        y: player.y,
        vx: player.vx,
        vy: player.vy,
        radius: player.radius,
        facingX: player.facingX,
        facingY: player.facingY,
        hp: player.hp,
        maxHp: player.maxHp,
        alive: player.alive,
        comboStep: player.comboStep,
        comboWindowTimer: player.comboWindowTimer,
        attackCooldown: player.attackCooldown,
        dashTimer: player.dashTimer,
        dashCooldown: player.dashCooldown,
        invulnTimer: player.invulnTimer,
        techniqueCooldown: player.techniqueCooldown,
        artifactCooldown: player.artifactCooldown,
        hitFlashTimer: player.hitFlashTimer,
      },
      enemies: enemies.map((e) => ({
        id: e.id,
        kind: e.kind,
        x: e.x,
        y: e.y,
        radius: e.radius,
        facingX: e.facingX,
        facingY: e.facingY,
        hp: e.hp,
        maxHp: e.maxHp,
        state: e.state,
        telegraphProgress: e.telegraphProgress,
        targetAngle: e.targetAngle,
        hitArc: e.hitArc,
        hitRadius: e.hitRadius,
        hitFlashTimer: e.hitFlashTimer,
      })),
      slashes: slashes.map((s) => ({ ...s })),
    };
  }

  if (spawnInitialWave) {
    spawnWave(1);
  }

  return {
    step,
    reset,
    spawnEnemy,
    getSnapshot,
  };
}

import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { CombatSnapshot, SlashVfx } from '../sim/combat';
import { worldToIso, type ChamberBounds } from '../sim/iso';
import type { WorldPalette } from '../sim/state/types';
import { getFrameTexture, type PixelAssetBundle } from './pixelAssets';
import { PIXEL_UNIT, snapToPixelGrid, type RealmVisualTheme } from './pixelConfig';

interface PixelParticle {
  sprite: Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  baseScale: number;
  ambient: boolean;
}

interface DashGhost {
  sprite: Sprite;
  life: number;
  maxLife: number;
}

export interface PixelVfxLayer {
  telegraphGfx: Graphics;
  afterimageLayer: Container;
  vfxContainer: Container;
  update(
    snapshot: CombatSnapshot,
    theme: RealmVisualTheme,
    palette: WorldPalette,
    dt: number,
    playerFrame: Texture,
    playerFlipX: boolean,
  ): void;
  destroy(): void;
}

const MAX_PARTICLES = 96;
const MAX_GHOSTS = 5;

function buildSteppedIsoWedgePoints(
  wx: number,
  wy: number,
  radius: number,
  centerAngle: number,
  arc: number,
  steps = 16,
): number[] {
  const fullCircle = arc >= Math.PI * 2 - 1e-4;
  const pts: number[] = [];
  if (!fullCircle) {
    const center = worldToIso(wx, wy);
    pts.push(snapToPixelGrid(center.x), snapToPixelGrid(center.y));
  }
  const start = fullCircle ? 0 : centerAngle - arc * 0.5;
  const span = fullCircle ? Math.PI * 2 : arc;
  for (let i = 0; i <= steps; i += 1) {
    const a = start + (span * i) / steps;
    const p = worldToIso(wx + Math.cos(a) * radius, wy + Math.sin(a) * radius);
    pts.push(snapToPixelGrid(p.x), snapToPixelGrid(p.y));
  }
  return pts;
}

/**
 * Manages stepped pixel-art ground telegraphs, sword crescent sprites,
 * radial Qi shockwaves, cultivator dash ghosts, and pooled pixel particles.
 */
export function createPixelVfxLayer(assets: PixelAssetBundle): PixelVfxLayer {
  const telegraphGfx = new Graphics();
  const afterimageLayer = new Container();
  const vfxContainer = new Container();

  const slashLayer = new Container();
  const particleLayer = new Container();
  vfxContainer.addChild(slashLayer, particleLayer);

  const slashSprites = new Map<number, { sprite: Sprite; glow: Sprite }>();
  const particles: PixelParticle[] = [];
  const ghosts: DashGhost[] = [];

  const starTex = getFrameTexture(assets.worldSheet, 'spark_star');
  const squareTex = Texture.WHITE;

  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    const useStar = i % 5 === 0;
    const sprite = new Sprite(useStar ? starTex : squareTex);
    sprite.anchor.set(0.5);
    sprite.visible = false;
    particleLayer.addChild(sprite);
    particles.push({
      sprite,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      baseScale: useStar ? PIXEL_UNIT : PIXEL_UNIT * 2,
      ambient: false,
    });
  }

  for (let i = 0; i < MAX_GHOSTS; i += 1) {
    const sprite = new Sprite(Texture.EMPTY);
    sprite.anchor.set(0.5, 37 / 42);
    sprite.visible = false;
    afterimageLayer.addChild(sprite);
    ghosts.push({ sprite, life: 0, maxLife: 0.22 });
  }

  let particleCursor = 0;
  let ghostCursor = 0;
  let ghostCooldown = 0;
  let ambientCooldown = 0;
  let hadTelegraphs = false;
  let lastEnemyFlash = new Map<number, number>();
  let lastEnemyPos = new Map<number, { x: number; y: number }>();

  function spawnParticle(
    isoX: number,
    isoY: number,
    vx: number,
    vy: number,
    color: number,
    maxLife: number,
    sizeMul: number,
    ambient: boolean,
  ): void {
    const p = particles[particleCursor]!;
    particleCursor = (particleCursor + 1) % MAX_PARTICLES;
    p.x = isoX;
    p.y = isoY;
    p.vx = vx;
    p.vy = vy;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.ambient = ambient;
    p.sprite.tint = color;
    p.sprite.visible = true;
    p.sprite.blendMode = ambient ? 'add' : 'normal';
    const isStar = p.sprite.texture === starTex;
    p.baseScale = isStar ? PIXEL_UNIT * sizeMul : PIXEL_UNIT * 1.5 * sizeMul;
    p.sprite.scale.set(p.baseScale);
    p.sprite.position.set(snapToPixelGrid(p.x), snapToPixelGrid(p.y));
    p.sprite.alpha = ambient ? 0.65 : 1;
  }

  function spawnBurst(isoX: number, isoY: number, color: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + ((i * 1.37) % 0.6);
      const spd = 48 + ((i * 37) % 68);
      spawnParticle(
        isoX,
        isoY - 14,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd * 0.55 - 38,
        i % 3 === 0 ? 0xffffff : color,
        0.24 + (i % 3) * 0.08,
        i % 2 === 0 ? 1.0 : 0.75,
        false,
      );
    }
  }

  function spawnAmbientMote(bounds: ChamberBounds, theme: RealmVisualTheme, time: number): void {
    const seed = Math.sin(time * 13.7 + particleCursor * 2.13) * 43758.5453;
    const fx = seed - Math.floor(seed);
    const seed2 = Math.cos(time * 9.3 + particleCursor * 3.71) * 28461.1234;
    const fy = seed2 - Math.floor(seed2);
    const wx = bounds.minX + 0.5 + fx * (bounds.maxX - bounds.minX - 1);
    const wy = bounds.minY + 0.5 + fy * (bounds.maxY - bounds.minY - 1);
    const iso = worldToIso(wx, wy);
    const colors =
      theme === 'mortal'
        ? [0x6be7c7, 0xf2c65a, 0x9efbe3]
        : [0x6ee3ff, 0xc79bff, 0xebfaff];
    const col = colors[particleCursor % colors.length]!;
    spawnParticle(
      iso.x,
      iso.y - 6,
      (fx - 0.5) * 14,
      -16 - fy * 18,
      col,
      1.1 + fy * 0.9,
      0.7,
      true,
    );
  }

  function syncSlashes(slashes: readonly SlashVfx[]): void {
    const activeIds = new Set<number>();

    for (const s of slashes) {
      activeIds.add(s.id);
      const t = 1 - Math.max(0, Math.min(1, s.ttl / Math.max(0.001, s.duration)));
      const alpha = Math.max(0, Math.min(1, (1 - t) * 1.2));
      const iso = worldToIso(s.x, s.y);
      const isRing = s.kind === 'technique' || s.kind === 'artifact' || s.kind === 'boon';

      let entry = slashSprites.get(s.id);
      if (!entry) {
        const frameKey = isRing ? `ring_${s.kind}` : `slash_${s.kind}`;
        const sprite = new Sprite(getFrameTexture(assets.worldSheet, frameKey));
        sprite.anchor.set(0.5);
        const glow = new Sprite(assets.softGlow);
        glow.anchor.set(0.5);
        glow.blendMode = 'add';
        if (s.kind === 'technique') glow.tint = 0x59f0c8;
        else if (s.kind === 'artifact') glow.tint = 0xf2c65a;
        else if (s.kind === 'boon') glow.tint = 0xc77dff;
        else if (s.kind === 'combo3') glow.tint = 0xffd773;
        else if (s.kind === 'enemy') glow.tint = 0xff4d4d;
        else glow.tint = 0x73f2dc;
        slashLayer.addChild(glow, sprite);
        entry = { sprite, glow };
        slashSprites.set(s.id, entry);
      }

      const { sprite, glow } = entry;
      if (isRing) {
        // Isometric radial Qi ring expanding cleanly on the floor
        const radiusIso = s.radius * 32 * (0.45 + t * 0.72);
        const scale = (radiusIso * 2) / 90;
        sprite.position.set(snapToPixelGrid(iso.x), snapToPixelGrid(iso.y - 4));
        sprite.scale.set(scale);
        sprite.rotation = 0;
        sprite.alpha = alpha;

        glow.position.set(iso.x, iso.y - 4);
        glow.scale.set(scale * 1.45, scale * 0.75);
        glow.alpha = alpha * 0.34;
      } else {
        // Directional crescent slash projected cleanly onto 2:1 isometric combat plane
        const dir = worldToIso(Math.cos(s.angle), Math.sin(s.angle));
        const isoAngle = Math.atan2(dir.y, dir.x);
        const reachScale = (s.radius * 30) / 30;
        const grow = 0.85 + t * 0.32;
        sprite.position.set(
          snapToPixelGrid(iso.x + Math.cos(isoAngle) * 14),
          snapToPixelGrid(iso.y - 16 + Math.sin(isoAngle) * 7),
        );
        sprite.rotation = isoAngle;
        sprite.scale.set(reachScale * grow, reachScale * grow * 0.68);
        sprite.alpha = alpha;

        glow.position.set(sprite.x, sprite.y);
        glow.scale.set(reachScale * 1.15, reachScale * 0.65);
        glow.alpha = alpha * 0.28;
      }
    }

    for (const [id, entry] of slashSprites) {
      if (!activeIds.has(id)) {
        slashLayer.removeChild(entry.glow);
        slashLayer.removeChild(entry.sprite);
        entry.glow.destroy();
        entry.sprite.destroy();
        slashSprites.delete(id);
      }
    }
  }

  function update(
    snapshot: CombatSnapshot,
    theme: RealmVisualTheme,
    palette: WorldPalette,
    dt: number,
    playerFrame: Texture,
    playerFlipX: boolean,
  ): void {
    const safeDt = Math.max(0.001, Math.min(0.05, dt));

    // 1. Stepped Pixel-Art Isometric Ground Telegraphs
    const activeTelegraphs = snapshot.enemies.filter((e) => e.state === 'telegraph');
    if (activeTelegraphs.length > 0) {
      hadTelegraphs = true;
      telegraphGfx.clear();
      for (const enemy of activeTelegraphs) {
        const prog = Math.max(0.12, Math.min(1, enemy.telegraphProgress));
        const outerPts = buildSteppedIsoWedgePoints(
          enemy.x,
          enemy.y,
          enemy.hitRadius,
          enemy.targetAngle,
          enemy.hitArc,
          16,
        );
        const innerPts = buildSteppedIsoWedgePoints(
          enemy.x,
          enemy.y,
          enemy.hitRadius * prog,
          enemy.targetAngle,
          enemy.hitArc,
          16,
        );
        const warningColor = enemy.kind === 'boss' ? 0xff453a : 0xff5e4d;
        const fillColor = enemy.kind === 'boss' ? 0xff7b38 : 0xff5a4f;
        const pulse = prog > 0.78 ? 0.95 : 0.78;

        // Crisp dark pixel rim + pulsing crimson hazard zone + sweeping inner fill
        telegraphGfx
          .poly(outerPts)
          .fill({ color: 0x26080d, alpha: 0.24 })
          .stroke({ width: PIXEL_UNIT * 2, color: 0x1a080d, alpha: 0.75 })
          .poly(outerPts)
          .stroke({ width: PIXEL_UNIT, color: warningColor, alpha: pulse })
          .poly(innerPts)
          .fill({ color: fillColor, alpha: 0.18 + prog * 0.28 });
      }
    } else if (hadTelegraphs) {
      hadTelegraphs = false;
      telegraphGfx.clear();
    }

    // 2. Sword Crescents & Qi Shockwave Rings
    syncSlashes(snapshot.slashes);

    // 3. Player Dash Pixel Afterimages
    ghostCooldown = Math.max(0, ghostCooldown - safeDt);
    if (snapshot.player.dashTimer > 0 && ghostCooldown <= 0) {
      ghostCooldown = 0.032;
      const g = ghosts[ghostCursor]!;
      ghostCursor = (ghostCursor + 1) % MAX_GHOSTS;
      const pIso = worldToIso(snapshot.player.x, snapshot.player.y);
      g.sprite.texture = playerFrame;
      g.sprite.position.set(snapToPixelGrid(pIso.x), snapToPixelGrid(pIso.y));
      g.sprite.scale.set(playerFlipX ? -PIXEL_UNIT : PIXEL_UNIT, PIXEL_UNIT);
      g.sprite.tint = theme === 'azure' ? 0x8ef2ff : 0x62f5d2;
      g.sprite.blendMode = 'add';
      g.sprite.visible = true;
      g.life = g.maxLife;
    }

    for (const g of ghosts) {
      if (g.life <= 0) continue;
      g.life -= safeDt;
      if (g.life <= 0) {
        g.sprite.visible = false;
      } else {
        g.sprite.alpha = (g.life / g.maxLife) * 0.58;
      }
    }

    // 4. Detect enemy hits & kills to emit crisp pixel spark bursts
    const nextFlash = new Map<number, number>();
    const nextPos = new Map<number, { x: number; y: number }>();
    for (const enemy of snapshot.enemies) {
      const iso = worldToIso(enemy.x, enemy.y);
      nextFlash.set(enemy.id, enemy.hitFlashTimer);
      nextPos.set(enemy.id, iso);

      const prevF = lastEnemyFlash.get(enemy.id) ?? 0;
      if (enemy.hitFlashTimer > prevF + 0.01) {
        const sparkCol = enemy.kind === 'boss' ? palette.bossAccent : 0x7df5dc;
        spawnBurst(iso.x, iso.y, sparkCol, enemy.kind === 'boss' ? 10 : 6);
      }

      // Boss Phase 2+ rising molten/lightning embers
      if (enemy.kind === 'boss' && (enemy.bossPhase ?? 1) > 1 && Math.floor(snapshot.time * 60) % 4 === 0) {
        const off = ((enemy.id * 17 + snapshot.tick * 13) % 40) - 20;
        const bossCol = enemy.bossId === 'boss-azure-tempest' ? 0x7ce8ff : 0xff8a47;
        spawnParticle(iso.x + off, iso.y - 26, off * 0.4, -34, bossCol, 0.55, 0.85, true);
      }
    }

    for (const [oldId, oldIso] of lastEnemyPos) {
      if (!nextPos.has(oldId)) {
        spawnBurst(oldIso.x, oldIso.y, palette.ringInner, 12);
      }
    }
    lastEnemyFlash = nextFlash;
    lastEnemyPos = nextPos;

    // 5. Ambient floating courtyard Dao spirit motes
    ambientCooldown -= safeDt;
    if (ambientCooldown <= 0) {
      ambientCooldown = 0.14;
      spawnAmbientMote(snapshot.bounds, theme, snapshot.time);
    }

    // 6. Step pooled particles
    for (const p of particles) {
      if (p.life <= 0) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        continue;
      }
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      if (!p.ambient) {
        p.vy += 125 * safeDt; // snappy arc gravity for combat sparks
      }
      const frac = p.life / p.maxLife;
      p.sprite.position.set(snapToPixelGrid(p.x), snapToPixelGrid(p.y));
      p.sprite.alpha = p.ambient ? Math.sin(frac * Math.PI) * 0.72 : Math.min(1, frac * 1.4);
      p.sprite.scale.set(p.baseScale * (p.ambient ? 1 : 0.5 + frac * 0.5));
    }
  }

  function destroy(): void {
    for (const [, entry] of slashSprites) {
      entry.glow.destroy();
      entry.sprite.destroy();
    }
    slashSprites.clear();
    telegraphGfx.destroy();
    afterimageLayer.destroy({ children: true });
    vfxContainer.destroy({ children: true });
  }

  return {
    telegraphGfx,
    afterimageLayer,
    vfxContainer,
    update,
    destroy,
  };
}

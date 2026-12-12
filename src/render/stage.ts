import { Application, Container, Graphics } from 'pixi.js';
import type { CombatSnapshot, EnemyKind, EnemySnapshot, SlashVfx } from '../sim/combat';
import { isoDepth, worldToIso, type ChamberBounds, type Vec2 } from '../sim/iso';

export interface IsometricStage {
  render(snapshot: CombatSnapshot): void;
  getPlayerScreenPos(): Vec2;
  destroy(): void;
}

interface EnemyVisual {
  root: Container;
  body: Graphics;
  telegraphRing: Graphics;
  hpFill: Graphics;
  kind: EnemyKind;
}

function buildIsoWedgePoints(
  wx: number,
  wy: number,
  radius: number,
  centerAngle: number,
  arc: number,
  steps = 14,
): number[] {
  const fullCircle = arc >= Math.PI * 2 - 1e-4;
  const pts: number[] = [];
  if (!fullCircle) {
    const center = worldToIso(wx, wy);
    pts.push(center.x, center.y);
  }
  const start = fullCircle ? 0 : centerAngle - arc * 0.5;
  const span = fullCircle ? Math.PI * 2 : arc;
  for (let i = 0; i <= steps; i += 1) {
    const a = start + (span * i) / steps;
    const p = worldToIso(wx + Math.cos(a) * radius, wy + Math.sin(a) * radius);
    pts.push(p.x, p.y);
  }
  return pts;
}

function drawCourtyardFloor(gfx: Graphics, bounds: ChamberBounds): void {
  gfx.clear();

  const c0 = worldToIso(bounds.minX, bounds.minY);
  const c1 = worldToIso(bounds.maxX, bounds.minY);
  const c2 = worldToIso(bounds.maxX, bounds.maxY);
  const c3 = worldToIso(bounds.minX, bounds.maxY);

  gfx
    .poly([c0.x, c0.y, c1.x, c1.y, c2.x, c2.y, c3.x, c3.y])
    .fill({ color: 0x151923 })
    .stroke({ width: 3, color: 0xc9a04e, alpha: 0.85 });

  // Batch lighter checkerboard tiles into a single fill pass.
  for (let gx = bounds.minX; gx < bounds.maxX; gx += 1) {
    for (let gy = bounds.minY; gy < bounds.maxY; gy += 1) {
      if ((gx + gy) % 2 !== 0) continue;
      const p0 = worldToIso(gx, gy);
      const p1 = worldToIso(gx + 1, gy);
      const p2 = worldToIso(gx + 1, gy + 1);
      const p3 = worldToIso(gx, gy + 1);
      gfx.poly([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y]);
    }
  }
  gfx.fill({ color: 0x1b212e, alpha: 0.9 });

  // Batch grid lines into a single stroke pass.
  for (let gx = bounds.minX + 1; gx < bounds.maxX; gx += 1) {
    const a = worldToIso(gx, bounds.minY);
    const b = worldToIso(gx, bounds.maxY);
    gfx.moveTo(a.x, a.y).lineTo(b.x, b.y);
  }
  for (let gy = bounds.minY + 1; gy < bounds.maxY; gy += 1) {
    const a = worldToIso(bounds.minX, gy);
    const b = worldToIso(bounds.maxX, gy);
    gfx.moveTo(a.x, a.y).lineTo(b.x, b.y);
  }
  gfx.stroke({ width: 1, color: 0x2a3446, alpha: 0.65 });

  // Central Dao / Bagua meditation ring.
  const outerRing = buildIsoWedgePoints(0, 0, 2.3, 0, Math.PI * 2, 28);
  const innerRing = buildIsoWedgePoints(0, 0, 1.15, 0, Math.PI * 2, 24);
  gfx
    .poly(outerRing)
    .stroke({ width: 2, color: 0x45b89a, alpha: 0.45 })
    .poly(innerRing)
    .stroke({ width: 1.5, color: 0xd4ad56, alpha: 0.5 });
}

function createPillar(wx: number, wy: number): Container {
  const pillar = new Container();
  const pos = worldToIso(wx, wy);
  pillar.position.set(pos.x, pos.y);
  pillar.zIndex = isoDepth(wx, wy);

  const g = new Graphics();
  g.ellipse(0, 2, 16, 8).fill({ color: 0x07080d, alpha: 0.55 });
  g.rect(-9, -42, 18, 42).fill({ color: 0x2c303e }).stroke({ width: 1.5, color: 0x5c647a });
  g.roundRect(-13, -52, 26, 12, 3).fill({ color: 0x1c222e }).stroke({ width: 1.5, color: 0xc9a04e });
  g.circle(0, -46, 4).fill({ color: 0x59e3c0, alpha: 0.9 });
  pillar.addChild(g);
  return pillar;
}

function createPlayerNodes(): {
  root: Container;
  aura: Graphics;
  body: Graphics;
  sword: Graphics;
} {
  const root = new Container();

  const aura = new Graphics();
  aura
    .ellipse(0, -10, 22, 16)
    .fill({ color: 0x52e0c4, alpha: 0.24 })
    .stroke({ width: 2, color: 0x8ef7df, alpha: 0.85 });
  aura.visible = false;

  const body = new Graphics();
  body.ellipse(0, 4, 15, 7.5).fill({ color: 0x05060a, alpha: 0.55 });
  body
    .poly([-11, 2, -8, -22, 8, -22, 11, 2])
    .fill({ color: 0x2c8c7c })
    .stroke({ width: 1.5, color: 0xe3ba62 });
  body.rect(-9, -11, 18, 4).fill({ color: 0xe3ba62 });
  body.circle(0, -28, 7.5).fill({ color: 0xf1e7d3 }).stroke({ width: 1.2, color: 0x1e222b });
  body.circle(0, -36, 3.2).fill({ color: 0x1c1e26 }).stroke({ width: 1, color: 0xe3ba62 });

  const sword = new Graphics();
  sword.position.set(0, -14);
  sword.moveTo(6, 0).lineTo(25, 0).stroke({ width: 3, color: 0xeaf7ff });

  root.addChild(aura, body, sword);
  return { root, aura, body, sword };
}

function createEnemyVisual(kind: EnemyKind): EnemyVisual {
  const root = new Container();
  const isBrute = kind === 'brute';

  const telegraphRing = new Graphics();
  telegraphRing
    .ellipse(0, 2, isBrute ? 24 : 17, isBrute ? 12 : 8.5)
    .stroke({ width: 2, color: 0xff5a4f, alpha: 0.9 });
  telegraphRing.visible = false;

  const body = new Graphics();
  body.ellipse(0, 4, isBrute ? 20 : 14, isBrute ? 10 : 7).fill({ color: 0x05060a, alpha: 0.55 });

  if (isBrute) {
    body
      .poly([-16, 3, -13, -30, 13, -30, 16, 3])
      .fill({ color: 0x7c482b })
      .stroke({ width: 2, color: 0xd69a4b });
    body.circle(0, -35, 9).fill({ color: 0x5c231c }).stroke({ width: 1.5, color: 0xd69a4b });
  } else {
    body
      .poly([-10, 2, -7, -21, 7, -21, 10, 2])
      .fill({ color: 0x8f2934 })
      .stroke({ width: 1.5, color: 0xd66464 });
    body.circle(0, -27, 6.8).fill({ color: 0xe8d9c5 });
  }

  const barW = isBrute ? 34 : 24;
  const barY = isBrute ? -49 : -40;
  const hpBg = new Graphics();
  hpBg.rect(-barW / 2, barY, barW, 4).fill({ color: 0x0e0d12, alpha: 0.85 });

  const hpFill = new Graphics();
  hpFill.position.set(-barW / 2, barY);
  hpFill.rect(0, 0, barW, 4).fill({ color: isBrute ? 0xf08c3a : 0xe34b54 });

  root.addChild(telegraphRing, body, hpBg, hpFill);
  return { root, body, telegraphRing, hpFill, kind };
}

function updateEnemyVisual(visual: EnemyVisual, enemy: EnemySnapshot): void {
  visual.telegraphRing.visible = enemy.state === 'telegraph';
  if (visual.telegraphRing.visible) {
    visual.telegraphRing.alpha = 0.5 + enemy.telegraphProgress * 0.5;
  }
  visual.body.tint = enemy.hitFlashTimer > 0 ? 0xffc6c6 : 0xffffff;
  visual.hpFill.scale.x = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
}

function drawSlashes(gfx: Graphics, slashes: readonly SlashVfx[]): void {
  gfx.clear();
  for (const s of slashes) {
    const alpha = Math.max(0, Math.min(1, s.ttl / s.duration));
    if (s.kind === 'technique' || s.kind === 'artifact' || s.kind === 'boon') {
      const expand = 1 - alpha * 0.35;
      const pts = buildIsoWedgePoints(s.x, s.y, s.radius * expand, 0, Math.PI * 2, 24);
      const color = s.kind === 'technique' ? 0x59f0c8 : s.kind === 'artifact' ? 0xf2c65a : 0xc77dff;
      gfx
        .poly(pts)
        .fill({ color, alpha: alpha * 0.22 })
        .stroke({ width: 3.5, color, alpha: alpha * 0.9 });
      continue;
    }

    const pts = buildIsoWedgePoints(s.x, s.y, s.radius, s.angle, s.arc, 12);
    const color = s.kind === 'enemy' ? 0xff4d4d : s.kind === 'combo3' ? 0xf6cf6b : 0x7df5dc;
    gfx
      .poly(pts)
      .fill({ color, alpha: alpha * 0.28 })
      .stroke({ width: s.kind === 'combo3' ? 3.5 : 2.5, color, alpha: alpha * 0.9 });
  }
}

/**
 * Mounts a read-only PixiJS v8 isometric chamber renderer into `host`.
 * Handles React 19 StrictMode async-init cleanup safely.
 */
export function mountStage(host: HTMLElement): IsometricStage {
  const app = new Application();
  let ready = false;
  let disposed = false;

  const worldContainer = new Container();
  const floorGfx = new Graphics();
  const telegraphGfx = new Graphics();
  const entityLayer = new Container();
  entityLayer.sortableChildren = true;
  const vfxGfx = new Graphics();

  const playerNodes = createPlayerNodes();
  entityLayer.addChild(playerNodes.root);

  worldContainer.addChild(floorGfx, telegraphGfx, entityLayer, vfxGfx);

  const enemyVisuals = new Map<number, EnemyVisual>();
  let pillarsSpawned = false;
  let floorDrawnKey = '';
  let hadTelegraphs = false;
  let hadSlashes = false;
  let camX = 0;
  let camY = 0;
  let shakeTick = 0;
  let lastPlayerScreenPos: Vec2 = { x: host.clientWidth / 2, y: host.clientHeight / 2 };

  void app
    .init({
      resizeTo: host,
      backgroundColor: 0x0d0c12,
      antialias: true,
      autoStart: false,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    })
    .then(() => {
      if (disposed) {
        app.destroy(true, true);
        return;
      }
      ready = true;
      app.canvas.style.display = 'block';
      app.canvas.style.width = '100%';
      app.canvas.style.height = '100%';
      app.stage.addChild(worldContainer);
      host.appendChild(app.canvas);
    });

  function render(snapshot: CombatSnapshot): void {
    if (disposed || !ready) {
      return;
    }

    const boundsKey = `${snapshot.bounds.minX},${snapshot.bounds.maxX},${snapshot.bounds.minY},${snapshot.bounds.maxY}`;
    if (floorDrawnKey !== boundsKey) {
      floorDrawnKey = boundsKey;
      drawCourtyardFloor(floorGfx, snapshot.bounds);
    }

    if (!pillarsSpawned) {
      pillarsSpawned = true;
      const { minX, maxX, minY, maxY } = snapshot.bounds;
      entityLayer.addChild(
        createPillar(minX + 0.6, minY + 0.6),
        createPillar(maxX - 0.6, minY + 0.6),
        createPillar(minX + 0.6, maxY - 0.6),
        createPillar(maxX - 0.6, maxY - 0.6),
      );
    }

    const activeTelegraphs = snapshot.enemies.filter((e) => e.state === 'telegraph');
    if (activeTelegraphs.length > 0) {
      hadTelegraphs = true;
      telegraphGfx.clear();
      for (const enemy of activeTelegraphs) {
        const pts = buildIsoWedgePoints(
          enemy.x,
          enemy.y,
          enemy.hitRadius,
          enemy.targetAngle,
          enemy.hitArc,
          14,
        );
        const fillPts = buildIsoWedgePoints(
          enemy.x,
          enemy.y,
          enemy.hitRadius * Math.max(0.15, enemy.telegraphProgress),
          enemy.targetAngle,
          enemy.hitArc,
          14,
        );
        telegraphGfx
          .poly(pts)
          .stroke({ width: 2, color: 0xff5548, alpha: 0.75 })
          .poly(fillPts)
          .fill({ color: 0xff6b3d, alpha: 0.16 + enemy.telegraphProgress * 0.24 });
      }
    } else if (hadTelegraphs) {
      hadTelegraphs = false;
      telegraphGfx.clear();
    }

    // Player
    const playerIso = worldToIso(snapshot.player.x, snapshot.player.y);
    const facingIso = worldToIso(snapshot.player.facingX, snapshot.player.facingY);
    playerNodes.root.position.set(playerIso.x, playerIso.y);
    playerNodes.root.zIndex = isoDepth(snapshot.player.x, snapshot.player.y);
    playerNodes.aura.visible = snapshot.player.invulnTimer > 0 || snapshot.player.dashTimer > 0;
    playerNodes.aura.alpha = snapshot.player.dashTimer > 0 ? 1 : 0.65;
    playerNodes.body.tint = snapshot.player.hitFlashTimer > 0 ? 0xffb8b8 : 0xffffff;
    playerNodes.sword.rotation = Math.atan2(facingIso.y, facingIso.x);

    // Enemies
    const activeIds = new Set<number>();
    for (const enemy of snapshot.enemies) {
      activeIds.add(enemy.id);
      let visual = enemyVisuals.get(enemy.id);
      if (!visual) {
        visual = createEnemyVisual(enemy.kind);
        entityLayer.addChild(visual.root);
        enemyVisuals.set(enemy.id, visual);
      }
      const pos = worldToIso(enemy.x, enemy.y);
      visual.root.position.set(pos.x, pos.y);
      visual.root.zIndex = isoDepth(enemy.x, enemy.y);
      updateEnemyVisual(visual, enemy);
    }

    for (const [id, visual] of enemyVisuals) {
      if (!activeIds.has(id)) {
        entityLayer.removeChild(visual.root);
        visual.root.destroy({ children: true });
        enemyVisuals.delete(id);
      }
    }

    if (snapshot.slashes.length > 0) {
      hadSlashes = true;
      drawSlashes(vfxGfx, snapshot.slashes);
    } else if (hadSlashes) {
      hadSlashes = false;
      vfxGfx.clear();
    }

    // Responsive camera follow + screen shake
    const viewW = app.screen.width;
    const viewH = app.screen.height;
    const scale = Math.max(0.75, Math.min(1.25, Math.min(viewW / 760, viewH / 560)));
    worldContainer.scale.set(scale);

    camX += (playerIso.x - camX) * 0.18;
    camY += (playerIso.y - camY) * 0.18;

    shakeTick += 1;
    const shakePx = snapshot.cameraShake * 18;
    const shakeX = Math.sin(shakeTick * 1.9) * shakePx;
    const shakeY = Math.cos(shakeTick * 2.3) * shakePx;

    worldContainer.position.set(
      viewW * 0.5 - camX * scale + shakeX,
      viewH * 0.48 - camY * scale + shakeY,
    );

    const rect = app.canvas.getBoundingClientRect();
    lastPlayerScreenPos = {
      x: rect.left + worldContainer.position.x + playerIso.x * scale,
      y: rect.top + worldContainer.position.y + playerIso.y * scale,
    };

    app.render();
  }

  function getPlayerScreenPos(): Vec2 {
    return lastPlayerScreenPos;
  }

  function destroy(): void {
    disposed = true;
    enemyVisuals.clear();
    if (ready) {
      ready = false;
      app.destroy(true, true);
    }
  }

  return {
    render,
    getPlayerScreenPos,
    destroy,
  };
}

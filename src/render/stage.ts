import { Application, Container, Graphics, Sprite, TextureStyle } from 'pixi.js';
import type { CombatSnapshot, EnemyKind, EnemySnapshot } from '../sim/combat';
import { isoDepth, worldToIso, type ChamberBounds, type Vec2 } from '../sim/iso';
import type { WorldPalette } from '../sim/state/types';
import { getFrameTexture, loadPixelAssets, type PixelAssetBundle } from './pixelAssets';
import {
  PIXEL_UNIT,
  computePixelCameraZoom,
  detectRealmTheme,
  selectEnemyPose,
  selectPlayerPose,
  selectTileVariant,
  snapToPixelGrid,
  type RealmVisualTheme,
} from './pixelConfig';
import { createPixelVfxLayer, type PixelVfxLayer } from './pixelVfx';

export interface IsometricStage {
  render(snapshot: CombatSnapshot, palette?: WorldPalette): void;
  getPlayerScreenPos(): Vec2;
  destroy(): void;
}

const DEFAULT_PALETTE: WorldPalette = {
  floor: 0x151923,
  tileAlt: 0x1b212e,
  grid: 0x2a3446,
  border: 0xc9a04e,
  ringOuter: 0x45b89a,
  ringInner: 0xd4ad56,
  pillarGlow: 0x59e3c0,
  bossColor: 0x8b3a2e,
  bossAccent: 0xf2c65a,
};

interface PropAnimNode {
  root: Container;
  sprite: Sprite;
  glow: Sprite;
  prefix: string;
  frameCount: number;
  phase: number;
}

interface EnemyVisual {
  root: Container;
  halo: Sprite | null;
  auraGlow: Sprite | null;
  sprite: Sprite;
  hpBg: Graphics;
  hpFill: Graphics;
  kind: EnemyKind;
  barWidth: number;
}

function createPixelHealthBar(
  kind: EnemyKind,
  palette: WorldPalette,
): { hpBg: Graphics; hpFill: Graphics; barWidth: number } {
  const isBoss = kind === 'boss';
  const isBrute = kind === 'brute';
  const barWidth = isBoss ? 68 : isBrute ? 42 : 30;
  const barH = isBoss ? 6 : 4;
  const barY = isBoss ? -136 : isBrute ? -86 : -70;

  const hpBg = new Graphics();
  hpBg
    .rect(-barWidth / 2 - 2, barY - 2, barWidth + 4, barH + 4)
    .fill({ color: 0x110e1c, alpha: 0.92 })
    .rect(-barWidth / 2, barY, barWidth, barH)
    .fill({ color: 0x241d2e, alpha: 0.95 });

  const hpFill = new Graphics();
  hpFill.position.set(-barWidth / 2, barY);
  const fillCol = isBoss ? palette.bossAccent : isBrute ? 0xf0923e : 0xe84d58;
  hpFill
    .rect(0, 0, barWidth, barH)
    .fill({ color: fillCol })
    .rect(0, 0, barWidth, 2)
    .fill({ color: 0xffffff, alpha: 0.28 });

  return { hpBg, hpFill, barWidth };
}

/**
 * Mounts a read-only High-Craft Pixel Art PixiJS v8 isometric chamber renderer.
 * Enforces strict nearest-neighbor sampling on a unified 2:1 pixel grid paired with
 * HD-2D atmospheric spirit-lantern glow, multi-frame character animations, and
 * dynamic Mortal / Azure Spirit Realm theming.
 */
export function mountStage(host: HTMLElement): IsometricStage {
  TextureStyle.defaultOptions.scaleMode = 'nearest';

  const app = new Application();
  let ready = false;
  let disposed = false;
  let assets: PixelAssetBundle | null = null;
  let vfx: PixelVfxLayer | null = null;

  // Screen-space panoramic pixel sky backdrop
  const skyLayer = new Container();
  let skySprite: Sprite | null = null;
  let skyTheme: RealmVisualTheme | null = null;

  // World-space isometric scene layers
  const worldContainer = new Container();
  const cliffLayer = new Container();
  const floorLayer = new Container();
  const floorGlowLayer = new Container();
  const entityLayer = new Container();
  entityLayer.sortableChildren = true;

  let baguaSprite: Sprite | null = null;
  let baguaGlow: Sprite | null = null;

  // Player display nodes
  const playerRoot = new Container();
  let playerAuraGlow: Sprite | null = null;
  let playerSprite: Sprite | null = null;

  const enemyVisuals = new Map<number, EnemyVisual>();
  const propNodes: PropAnimNode[] = [];

  let layoutDrawnKey = '';
  let camX = 0;
  let camY = 0;
  let shakeTick = 0;
  let lastRenderTime = 0;
  let lastPlayerScreenPos: Vec2 = { x: host.clientWidth / 2, y: host.clientHeight / 2 };

  function buildStageContent(loaded: PixelAssetBundle): void {
    assets = loaded;
    vfx = createPixelVfxLayer(loaded);

    skySprite = new Sprite(loaded.skyMortal);
    skySprite.anchor.set(0.5);
    skyLayer.addChild(skySprite);

    playerAuraGlow = new Sprite(loaded.softGlow);
    playerAuraGlow.anchor.set(0.5);
    playerAuraGlow.position.set(0, -24);
    playerAuraGlow.scale.set(1.15, 0.9);
    playerAuraGlow.blendMode = 'add';
    playerAuraGlow.tint = 0x59f0c8;
    playerAuraGlow.visible = false;

    playerSprite = new Sprite(getFrameTexture(loaded.entitiesSheet, 'player_idle_0'));
    playerSprite.anchor.set(0.5, 37 / 42);
    playerSprite.scale.set(PIXEL_UNIT);

    playerRoot.addChild(playerAuraGlow, playerSprite);
    entityLayer.addChild(playerRoot);

    worldContainer.addChild(
      cliffLayer,
      floorLayer,
      floorGlowLayer,
      vfx.telegraphGfx,
      vfx.afterimageLayer,
      entityLayer,
      vfx.vfxContainer,
    );
  }

  function clearContainer(c: Container): void {
    while (c.children.length > 0) {
      const child = c.removeChildAt(0);
      child.destroy({ children: true, texture: false, textureSource: false });
    }
  }

  function rebuildCourtyard(
    bounds: ChamberBounds,
    theme: RealmVisualTheme,
    palette: WorldPalette,
  ): void {
    if (!assets) return;

    clearContainer(cliffLayer);
    clearContainer(floorLayer);
    clearContainer(floorGlowLayer);
    baguaSprite = null;
    baguaGlow = null;

    for (const prop of propNodes) {
      entityLayer.removeChild(prop.root);
      prop.root.destroy({ children: true, texture: false, textureSource: false });
    }
    propNodes.length = 0;

    for (const [id, visual] of enemyVisuals) {
      entityLayer.removeChild(visual.root);
      visual.root.destroy({ children: true, texture: false, textureSource: false });
      enemyVisuals.delete(id);
    }

    // 1. Isometric Courtyard Floor Tiles (exact 32x16 native -> 64x32 at 2x)
    for (let gx = bounds.minX; gx < bounds.maxX; gx += 1) {
      for (let gy = bounds.minY; gy < bounds.maxY; gy += 1) {
        const variant = selectTileVariant(gx, gy, bounds);
        const tex = getFrameTexture(assets.worldSheet, `tile_${theme}_${variant}`);
        const tile = new Sprite(tex);
        tile.anchor.set(0.5);
        const center = worldToIso(gx + 0.5, gy + 0.5);
        tile.position.set(snapToPixelGrid(center.x), snapToPixelGrid(center.y));
        tile.scale.set(PIXEL_UNIT);
        floorLayer.addChild(tile);
      }
    }

    // 2. 3D Stepped Floating Cliff Pedestal Edges beneath front-facing SW and SE boundaries
    const cliffSwTex = getFrameTexture(assets.worldSheet, `cliff_${theme}_sw`);
    const cliffSeTex = getFrameTexture(assets.worldSheet, `cliff_${theme}_se`);

    // SW edge: gy === bounds.maxY (front-left sloping down-right)
    for (let gx = bounds.minX; gx < bounds.maxX; gx += 1) {
      const topCorner = worldToIso(gx, bounds.maxY);
      const cliff = new Sprite(cliffSwTex);
      cliff.anchor.set(0, 0);
      cliff.position.set(snapToPixelGrid(topCorner.x), snapToPixelGrid(topCorner.y));
      cliff.scale.set(PIXEL_UNIT);
      cliffLayer.addChild(cliff);
    }

    // SE edge: gx === bounds.maxX (front-right sloping up-right)
    for (let gy = bounds.minY; gy < bounds.maxY; gy += 1) {
      const leftCorner = worldToIso(bounds.maxX, gy + 1);
      const cliff = new Sprite(cliffSeTex);
      cliff.anchor.set(0, 0);
      cliff.position.set(snapToPixelGrid(leftCorner.x), snapToPixelGrid(leftCorner.y - 14));
      cliff.scale.set(PIXEL_UNIT);
      cliffLayer.addChild(cliff);
    }

    // 3. Central Bagua & Taiji Formation Medallion + Subtle Spirit Light Pool
    baguaSprite = new Sprite(getFrameTexture(assets.worldSheet, `bagua_${theme}_0`));
    baguaSprite.anchor.set(0.5);
    baguaSprite.position.set(0, 0);
    baguaSprite.scale.set(PIXEL_UNIT);
    floorLayer.addChild(baguaSprite);

    baguaGlow = new Sprite(assets.softGlow);
    baguaGlow.anchor.set(0.5);
    baguaGlow.position.set(0, 0);
    baguaGlow.scale.set(3.2, 1.6);
    baguaGlow.tint = palette.ringOuter;
    baguaGlow.blendMode = 'add';
    baguaGlow.alpha = 0.14;
    floorGlowLayer.addChild(baguaGlow);

    // 4. Four Carved Pagoda Corner Pillars with Hovering Spirit Orbs & Additive Glow
    const { minX, maxX, minY, maxY } = bounds;
    const pillarCoords: Array<[number, number]> = [
      [minX + 0.65, minY + 0.65],
      [maxX - 0.65, minY + 0.65],
      [minX + 0.65, maxY - 0.65],
      [maxX - 0.65, maxY - 0.65],
    ];

    pillarCoords.forEach(([wx, wy], idx) => {
      const root = new Container();
      const pos = worldToIso(wx, wy);
      root.position.set(snapToPixelGrid(pos.x), snapToPixelGrid(pos.y));
      root.zIndex = isoDepth(wx, wy);

      const sprite = new Sprite(getFrameTexture(assets!.worldSheet, `pillar_${theme}_0`));
      sprite.anchor.set(0.5, 53 / 60);
      sprite.scale.set(PIXEL_UNIT);

      const glow = new Sprite(assets!.softGlow);
      glow.anchor.set(0.5);
      glow.position.set(0, -84);
      glow.scale.set(1.55);
      glow.tint = palette.pillarGlow;
      glow.blendMode = 'add';
      glow.alpha = 0.42;

      // Ground bounce light pool beneath each pagoda pillar
      const floorPool = new Sprite(assets!.softGlow);
      floorPool.anchor.set(0.5);
      floorPool.position.set(snapToPixelGrid(pos.x), snapToPixelGrid(pos.y));
      floorPool.scale.set(1.4, 0.72);
      floorPool.tint = palette.pillarGlow;
      floorPool.blendMode = 'add';
      floorPool.alpha = 0.16;
      floorGlowLayer.addChild(floorPool);

      root.addChild(sprite, glow);
      entityLayer.addChild(root);
      propNodes.push({
        root,
        sprite,
        glow,
        prefix: `pillar_${theme}`,
        frameCount: 3,
        phase: idx * 0.85,
      });
    });

    // 5. Four Mid-Edge Glowing Incense Braziers flanking the arena
    const midX = (minX + maxX) * 0.5;
    const midY = (minY + maxY) * 0.5;
    const brazierCoords: Array<[number, number]> = [
      [midX, minY + 0.55],
      [minX + 0.55, midY],
      [maxX - 0.55, midY],
      [midX, maxY - 0.55],
    ];
    brazierCoords.forEach(([wx, wy], idx) => {
      const root = new Container();
      const pos = worldToIso(wx, wy);
      root.position.set(snapToPixelGrid(pos.x), snapToPixelGrid(pos.y));
      root.zIndex = isoDepth(wx, wy);

      const sprite = new Sprite(getFrameTexture(assets!.worldSheet, `brazier_${theme}_0`));
      sprite.anchor.set(0.5, 20 / 24);
      sprite.scale.set(PIXEL_UNIT);

      const glow = new Sprite(assets!.softGlow);
      glow.anchor.set(0.5);
      glow.position.set(0, -22);
      glow.scale.set(0.95);
      glow.tint = theme === 'mortal' ? 0xffae4d : 0x69e2ff;
      glow.blendMode = 'add';
      glow.alpha = 0.34;

      root.addChild(sprite, glow);
      entityLayer.addChild(root);
      propNodes.push({
        root,
        sprite,
        glow,
        prefix: `brazier_${theme}`,
        frameCount: 3,
        phase: idx * 0.65 + 0.3,
      });
    });
  }

  function createEnemyVisual(enemy: EnemySnapshot, palette: WorldPalette): EnemyVisual {
    const root = new Container();
    const isBoss = enemy.kind === 'boss';
    let halo: Sprite | null = null;
    let auraGlow: Sprite | null = null;

    if (isBoss && assets) {
      const haloKey = enemy.bossId === 'boss-azure-tempest' ? 'halo_azure' : 'halo_stone';
      halo = new Sprite(getFrameTexture(assets.entitiesSheet, haloKey));
      halo.anchor.set(0.5);
      halo.position.set(0, -76);
      halo.scale.set(PIXEL_UNIT);
      halo.alpha = 0.85;

      auraGlow = new Sprite(assets.softGlow);
      auraGlow.anchor.set(0.5);
      auraGlow.position.set(0, -68);
      auraGlow.scale.set(2.35);
      auraGlow.tint = palette.bossAccent;
      auraGlow.blendMode = 'add';
      auraGlow.alpha = 0.24;

      root.addChild(auraGlow, halo);
    }

    const sprite = new Sprite();
    if (isBoss) {
      sprite.anchor.set(0.5, 64 / 70);
    } else if (enemy.kind === 'brute') {
      sprite.anchor.set(0.5, 41 / 46);
    } else {
      sprite.anchor.set(0.5, 33 / 38);
    }
    sprite.scale.set(PIXEL_UNIT);

    const { hpBg, hpFill, barWidth } = createPixelHealthBar(enemy.kind, palette);
    root.addChild(sprite, hpBg, hpFill);

    return { root, halo, auraGlow, sprite, hpBg, hpFill, kind: enemy.kind, barWidth };
  }

  void Promise.all([
    app.init({
      resizeTo: host,
      backgroundColor: 0x090b15,
      antialias: false,
      roundPixels: true,
      autoStart: false,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    }),
    loadPixelAssets(),
  ]).then(([, loadedAssets]) => {
    if (disposed) {
      app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false });
      return;
    }
    ready = true;
    app.canvas.style.display = 'block';
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    app.canvas.style.imageRendering = 'pixelated';

    buildStageContent(loadedAssets);
    app.stage.addChild(skyLayer, worldContainer);
    host.appendChild(app.canvas);
  });

  function render(snapshot: CombatSnapshot, palette: WorldPalette = DEFAULT_PALETTE): void {
    if (disposed || !ready || !assets || !vfx || !playerSprite || !playerAuraGlow) {
      return;
    }

    const dt = lastRenderTime > 0 ? Math.max(0.001, Math.min(0.05, snapshot.time - lastRenderTime)) : 1 / 60;
    lastRenderTime = snapshot.time;
    const theme = detectRealmTheme(palette);

    // 1. Sync panoramic pixel-art sky backdrop & cover viewport cleanly
    const viewW = app.screen.width;
    const viewH = app.screen.height;
    if (skySprite) {
      if (skyTheme !== theme) {
        skyTheme = theme;
        skySprite.texture = theme === 'azure' ? assets.skyAzure : assets.skyMortal;
        app.renderer.background.color = theme === 'azure' ? 0x060a18 : 0x070811;
      }
      const isPortrait = viewH > viewW;
      const coverScale = isPortrait
        ? Math.max(viewW / 240, viewH / 320)
        : Math.max(viewW / 320, viewH / 180) * 1.04;
      skySprite.scale.set(coverScale);
      const baseSkyY = isPortrait ? viewH - 180 * coverScale * 0.5 : viewH * 0.5;
      skySprite.position.set(
        Math.round(viewW * 0.5 - camX * 0.04),
        Math.round(baseSkyY - camY * 0.025),
      );
    }

    // 2. Rebuild courtyard tiles, cliff skirt, pillars & braziers on world/bounds change
    const layoutKey = `${snapshot.bounds.minX},${snapshot.bounds.maxX},${snapshot.bounds.minY},${snapshot.bounds.maxY}:${theme}:${palette.border},${palette.bossAccent}`;
    if (layoutDrawnKey !== layoutKey) {
      layoutDrawnKey = layoutKey;
      rebuildCourtyard(snapshot.bounds, theme, palette);
    }

    // 3. Animate Bagua floor seal & pagoda pillar / brazier spirit flames
    if (baguaSprite && baguaGlow) {
      const pulseFrame = Math.floor(snapshot.time * 1.8) % 2;
      baguaSprite.texture = getFrameTexture(assets.worldSheet, `bagua_${theme}_${pulseFrame}`);
      baguaGlow.alpha = 0.11 + Math.sin(snapshot.time * 2.4) * 0.05;
    }
    for (const prop of propNodes) {
      const f = Math.floor(snapshot.time * 5.2 + prop.phase) % prop.frameCount;
      prop.sprite.texture = getFrameTexture(assets.worldSheet, `${prop.prefix}_${f}`);
      prop.glow.alpha = 0.30 + Math.sin(snapshot.time * 5.6 + prop.phase * 2.1) * 0.09;
    }

    // 4. Player Cultivator animated pixel sprite + aura + hit flash
    const playerIso = worldToIso(snapshot.player.x, snapshot.player.y);
    const playerPose = selectPlayerPose(snapshot.player, snapshot.time);
    const playerTex = getFrameTexture(assets.entitiesSheet, playerPose.frameName);

    playerRoot.position.set(snapToPixelGrid(playerIso.x), snapToPixelGrid(playerIso.y));
    playerRoot.zIndex = isoDepth(snapshot.player.x, snapshot.player.y);
    playerSprite.texture = playerTex;
    playerSprite.scale.set(playerPose.flipX ? -PIXEL_UNIT : PIXEL_UNIT, PIXEL_UNIT);
    playerSprite.tint = snapshot.player.hitFlashTimer > 0 ? 0xff9e9e : 0xffffff;

    const showAura = snapshot.player.invulnTimer > 0 || snapshot.player.dashTimer > 0;
    playerAuraGlow.visible = showAura;
    if (showAura) {
      playerAuraGlow.tint = theme === 'azure' ? 0x7ce8ff : 0x59f0c8;
      playerAuraGlow.alpha = snapshot.player.dashTimer > 0 ? 0.56 : 0.34;
    }

    // 5. Enemies & World-Limit Bosses
    const activeIds = new Set<number>();
    for (const enemy of snapshot.enemies) {
      activeIds.add(enemy.id);
      let visual = enemyVisuals.get(enemy.id);
      if (!visual || visual.kind !== enemy.kind) {
        if (visual) {
          entityLayer.removeChild(visual.root);
          visual.root.destroy({ children: true, texture: false, textureSource: false });
        }
        visual = createEnemyVisual(enemy, palette);
        entityLayer.addChild(visual.root);
        enemyVisuals.set(enemy.id, visual);
      }

      const pos = worldToIso(enemy.x, enemy.y);
      const pose = selectEnemyPose(enemy, snapshot.time);
      visual.root.position.set(snapToPixelGrid(pos.x), snapToPixelGrid(pos.y));
      visual.root.zIndex = isoDepth(enemy.x, enemy.y);
      visual.sprite.texture = getFrameTexture(assets.entitiesSheet, pose.frameName);
      visual.sprite.scale.set(pose.flipX ? -PIXEL_UNIT : PIXEL_UNIT, PIXEL_UNIT);

      if (enemy.hitFlashTimer > 0) {
        visual.sprite.tint = 0xffa8a8;
      } else if (enemy.state === 'telegraph') {
        visual.sprite.tint = 0xffe4d6;
      } else {
        visual.sprite.tint = 0xffffff;
      }

      if (visual.halo && visual.auraGlow) {
        const enraged = pose.enraged ?? false;
        const haloKey =
          pose.bossVariant === 'azure'
            ? 'halo_azure'
            : enraged
              ? 'halo_stone_p2'
              : 'halo_stone';
        visual.halo.texture = getFrameTexture(assets.entitiesSheet, haloKey);
        visual.halo.rotation = snapshot.time * (enraged ? 1.55 : 0.75);
        visual.auraGlow.alpha =
          (enraged ? 0.38 : 0.22) + Math.sin(snapshot.time * (enraged ? 8 : 3.5)) * 0.08;
        visual.auraGlow.tint =
          pose.bossVariant === 'azure'
            ? 0x7ce8ff
            : enraged
              ? 0xff5e3a
              : palette.bossAccent;
      }

      visual.hpFill.scale.x = Math.max(0, Math.min(1, enemy.hp / Math.max(1, enemy.maxHp)));
    }

    for (const [id, visual] of enemyVisuals) {
      if (!activeIds.has(id)) {
        entityLayer.removeChild(visual.root);
        visual.root.destroy({ children: true, texture: false, textureSource: false });
        enemyVisuals.delete(id);
      }
    }

    // 6. Pixel-Art VFX (Telegraphs, Crescent Slashes, Qi Rings, Dash Ghosts, Particles)
    vfx.update(snapshot, theme, palette, dt, playerTex, playerPose.flipX);

    // 7. Pixel-Snapped Camera Follow & Screen Shake
    const scale = computePixelCameraZoom(viewW, viewH);
    worldContainer.scale.set(scale);

    camX += (playerIso.x - camX) * 0.18;
    camY += (playerIso.y - camY) * 0.18;

    shakeTick += 1;
    const shakePx = snapshot.cameraShake * 16;
    const shakeX = Math.round(Math.sin(shakeTick * 1.9) * shakePx);
    const shakeY = Math.round(Math.cos(shakeTick * 2.3) * shakePx);

    const snappedCamX = snapToPixelGrid(camX);
    const snappedCamY = snapToPixelGrid(camY);

    worldContainer.position.set(
      Math.round(viewW * 0.5 - snappedCamX * scale + shakeX),
      Math.round(viewH * 0.49 - snappedCamY * scale + shakeY),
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
    propNodes.length = 0;
    enemyVisuals.clear();
    if (vfx) {
      vfx.destroy();
      vfx = null;
    }
    if (ready) {
      ready = false;
      app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false });
    }
  }

  return {
    render,
    getPlayerScreenPos,
    destroy,
  };
}

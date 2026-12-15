import { Assets, Spritesheet, Texture, TextureSource } from 'pixi.js';

export interface PixelAssetBundle {
  worldSheet: Spritesheet;
  entitiesSheet: Spritesheet;
  skyMortal: Texture;
  skyAzure: Texture;
  softGlow: Texture;
}

let cachedPromise: Promise<PixelAssetBundle> | null = null;
let cachedSoftGlow: Texture | null = null;

function enforceNearest(source: TextureSource): void {
  source.scaleMode = 'nearest';
  source.autoGenerateMipmaps = false;
  source.style.scaleMode = 'nearest';
  source.style.update();
}

function createSoftGlowTexture(): Texture {
  if (cachedSoftGlow && !cachedSoftGlow.destroyed) {
    return cachedSoftGlow;
  }
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.42)');
    grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.09)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = Texture.from(canvas);
  tex.source.scaleMode = 'linear';
  cachedSoftGlow = tex;
  return tex;
}

/**
 * Loads and caches all High-Craft Pixel Art spritesheet atlases and skies
 * with strict nearest-neighbor sampling (zero blur, zero mipmap bleeding).
 * Safe across React 19 StrictMode double mount/unmount cycles.
 */
function assetUrl(relPath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relPath.replace(/^\/+/, '')}`;
}

export function loadPixelAssets(): Promise<PixelAssetBundle> {
  if (cachedPromise) {
    return cachedPromise;
  }

  cachedPromise = (async () => {
    const [worldSheet, entitiesSheet, skyMortal, skyAzure] = await Promise.all([
      Assets.load<Spritesheet>(assetUrl('assets/pixel/world-atlas.json')),
      Assets.load<Spritesheet>(assetUrl('assets/pixel/entities-atlas.json')),
      Assets.load<Texture>(assetUrl('assets/pixel/sky-mortal.png')),
      Assets.load<Texture>(assetUrl('assets/pixel/sky-azure.png')),
    ]);

    enforceNearest(worldSheet.textureSource);
    enforceNearest(entitiesSheet.textureSource);
    enforceNearest(skyMortal.source);
    enforceNearest(skyAzure.source);

    return {
      worldSheet,
      entitiesSheet,
      skyMortal,
      skyAzure,
      softGlow: createSoftGlowTexture(),
    };
  })().catch((err: unknown) => {
    cachedPromise = null;
    throw err;
  });

  return cachedPromise;
}

/** Safely fetches a named frame texture from a parsed PixiJS Spritesheet. */
export function getFrameTexture(sheet: Spritesheet, name: string): Texture {
  const tex = sheet.textures[name];
  return tex ?? Texture.EMPTY;
}

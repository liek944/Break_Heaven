export const ISO_TILE_WIDTH = 64;
export const ISO_TILE_HEIGHT = 32;

export interface Vec2 {
  x: number;
  y: number;
}

export interface ChamberBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export const DEFAULT_CHAMBER_BOUNDS: Readonly<ChamberBounds> = {
  minX: -6,
  maxX: 6,
  minY: -6,
  maxY: 6,
};

/** Projects simulation world coordinates into 2:1 isometric screen coordinates. */
export function worldToIso(
  wx: number,
  wy: number,
  tileW = ISO_TILE_WIDTH,
  tileH = ISO_TILE_HEIGHT,
): Vec2 {
  return {
    x: (wx - wy) * (tileW / 2),
    y: (wx + wy) * (tileH / 2),
  };
}

/** Inverse of worldToIso: converts 2:1 isometric screen coordinates back to world coordinates. */
export function isoToWorld(
  sx: number,
  sy: number,
  tileW = ISO_TILE_WIDTH,
  tileH = ISO_TILE_HEIGHT,
): Vec2 {
  const halfW = tileW / 2;
  const halfH = tileH / 2;
  const diff = sx / halfW;
  const sum = sy / halfH;
  return {
    x: (sum + diff) / 2,
    y: (sum - diff) / 2,
  };
}

/** Canonical painter's-algorithm depth key matching isometric screen Y order. */
export function isoDepth(wx: number, wy: number): number {
  return wx + wy;
}

/**
 * Converts a screen-space direction vector (virtual thumbstick / WASD) into a
 * world-space movement vector scaled to at most unit length in world space.
 */
export function screenDirToWorld(dx: number, dy: number): Vec2 {
  const screenMag = Math.hypot(dx, dy);
  if (!Number.isFinite(screenMag) || screenMag < 1e-6) {
    return { x: 0, y: 0 };
  }

  const wx = dx * 0.5 + dy;
  const wy = dy - dx * 0.5;
  const worldMag = Math.hypot(wx, wy);
  if (worldMag < 1e-6) {
    return { x: 0, y: 0 };
  }

  const clampedMag = Math.min(1, screenMag);
  return {
    x: (wx / worldMag) * clampedMag,
    y: (wy / worldMag) * clampedMag,
  };
}

/** Clamps a circular actor position inside rectangular chamber bounds. */
export function clampToChamber(
  x: number,
  y: number,
  radius: number,
  bounds: ChamberBounds,
): { x: number; y: number; collided: boolean } {
  const r = Math.max(0, radius);
  const minX = bounds.minX + r;
  const maxX = bounds.maxX - r;
  const minY = bounds.minY + r;
  const maxY = bounds.maxY - r;

  const clampedX = minX <= maxX ? Math.min(maxX, Math.max(minX, x)) : (bounds.minX + bounds.maxX) * 0.5;
  const clampedY = minY <= maxY ? Math.min(maxY, Math.max(minY, y)) : (bounds.minY + bounds.maxY) * 0.5;

  return {
    x: clampedX,
    y: clampedY,
    collided: clampedX !== x || clampedY !== y,
  };
}

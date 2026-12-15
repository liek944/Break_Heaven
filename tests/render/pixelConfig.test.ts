import { describe, expect, it } from 'vitest';
import { AZURE_SPIRIT_REALM_PACK } from '../../src/data/worlds/azure-spirit-realm';
import { MORTAL_REALM_PACK } from '../../src/data/worlds/mortal-realm';
import {
  PIXEL_UNIT,
  computePixelCameraZoom,
  detectRealmTheme,
  selectEnemyPose,
  selectPlayerPose,
  selectTileVariant,
  snapToPixelGrid,
} from '../../src/render/pixelConfig';
import type { EnemySnapshot, PlayerSnapshot } from '../../src/sim/combat';
import { resolvePixelPortrait } from '../../src/ui/portraits';

function makePlayer(overrides: Partial<PlayerSnapshot> = {}): PlayerSnapshot {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 0.34,
    facingX: 1,
    facingY: 0,
    hp: 100,
    maxHp: 100,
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
    ...overrides,
  };
}

function makeEnemy(overrides: Partial<EnemySnapshot> = {}): EnemySnapshot {
  return {
    id: 1,
    kind: 'disciple',
    x: 2,
    y: 0,
    radius: 0.34,
    facingX: -1,
    facingY: 0,
    hp: 55,
    maxHp: 55,
    state: 'chase',
    telegraphProgress: 0,
    targetAngle: 0,
    hitArc: 1.5,
    hitRadius: 1.85,
    hitFlashTimer: 0,
    ...overrides,
  };
}

describe('pixel-art renderer config & portrait mapping', () => {
  it('detects Mortal vs Azure realm themes cleanly from world palettes', () => {
    expect(detectRealmTheme(MORTAL_REALM_PACK.palette)).toBe('mortal');
    expect(detectRealmTheme(AZURE_SPIRIT_REALM_PACK.palette)).toBe('azure');
  });

  it('assigns gilded border slabs on perimeter and deterministic variants inside bounds', () => {
    const bounds = MORTAL_REALM_PACK.bounds;
    expect(selectTileVariant(bounds.minX, 0, bounds)).toBe(4);
    expect(selectTileVariant(bounds.maxX - 1, 0, bounds)).toBe(4);
    expect(selectTileVariant(0, bounds.minY, bounds)).toBe(4);
    expect(selectTileVariant(0, bounds.maxY - 1, bounds)).toBe(4);
    expect(selectTileVariant(-3, 0, bounds)).toBe(5);

    const interiorA = selectTileVariant(1, -2, bounds);
    const interiorB = selectTileVariant(1, -2, bounds);
    expect(interiorA).toBe(interiorB);
    expect(interiorA).toBeGreaterThanOrEqual(0);
    expect(interiorA).toBeLessThanOrEqual(5);
  });

  it('quantizes camera zoom to crisp 0.25 steps and snaps coordinates to PIXEL_UNIT', () => {
    for (const [w, h] of [
      [1280, 720],
      [390, 844],
      [844, 390],
      [1920, 1080],
    ]) {
      const z = computePixelCameraZoom(w!, h!);
      expect(z).toBeGreaterThanOrEqual(0.75);
      expect(z).toBeLessThanOrEqual(1.5);
      expect(Math.round(z * 4)).toBe(z * 4);
    }

    expect(snapToPixelGrid(13.4)).toBe(14);
    expect(snapToPixelGrid(-7.1)).toBe(-8);
    expect(snapToPixelGrid(13.4) % PIXEL_UNIT).toBe(0);
  });

  it('selects animated player and enemy poses matching combat states and boss phases', () => {
    expect(selectPlayerPose(makePlayer(), 0.1).frameName).toMatch(/^player_idle_[0-3]$/);
    expect(selectPlayerPose(makePlayer({ vx: 3.5 }), 0.2).frameName).toMatch(/^player_run_[0-3]$/);
    expect(selectPlayerPose(makePlayer({ dashTimer: 0.12 }), 0.2).frameName).toMatch(
      /^player_dash_[01]$/,
    );
    expect(
      selectPlayerPose(makePlayer({ comboStep: 3, attackCooldown: 0.2 }), 0.2).frameName,
    ).toBe('player_attack3');
    expect(selectPlayerPose(makePlayer({ facingX: -1, facingY: 1 }), 0).flipX).toBe(true);

    expect(
      selectEnemyPose(makeEnemy({ kind: 'disciple', state: 'telegraph' }), 0.3).frameName,
    ).toMatch(/^disciple_telegraph_[01]$/);
    expect(selectEnemyPose(makeEnemy({ kind: 'brute', state: 'attack' }), 0.3).frameName).toBe(
      'brute_attack',
    );
    expect(
      selectEnemyPose(
        makeEnemy({ kind: 'boss', bossId: 'boss-stone-sovereign', bossPhase: 2, state: 'chase' }),
        0.4,
      ),
    ).toMatchObject({
      frameName: expect.stringMatching(/^boss_stone_p2_idle_[0-3]$/),
      bossVariant: 'stone',
      enraged: true,
    });
    expect(
      selectEnemyPose(
        makeEnemy({ kind: 'boss', bossId: 'boss-azure-tempest', bossPhase: 1, state: 'telegraph' }),
        0.4,
      ),
    ).toMatchObject({
      frameName: expect.stringMatching(/^boss_azure_telegraph_[01]$/),
      bossVariant: 'azure',
      enraged: false,
    });
  });

  it('resolves all dialogue speaker portraits and role fallbacks cleanly', () => {
    const speakers: Array<[string, 'senior' | 'artifact' | 'boss', string]> = [
      ['Elder Lei Zhen', 'senior', 'assets/pixel/portraits/elder-lei-zhen.png'],
      ['Sword Saint Bai', 'senior', 'assets/pixel/portraits/sword-saint-bai.png'],
      ['Matriarch Qinglian', 'senior', 'assets/pixel/portraits/matriarch-qinglian.png'],
      ['Cauldron Spirit', 'artifact', 'assets/pixel/portraits/artifact-spirit.png'],
      ['Spirit Bell Remnant', 'artifact', 'assets/pixel/portraits/artifact-spirit.png'],
      ['Stone Gate Sovereign', 'boss', 'assets/pixel/portraits/stone-gate-sovereign.png'],
      ['Immortal Yun He', 'senior', 'assets/pixel/portraits/immortal-yun-he.png'],
    ];

    for (const [speaker, role, expectedSuffix] of speakers) {
      const resolved = resolvePixelPortrait(speaker, role);
      expect(resolved).not.toBeNull();
      expect(resolved!.endsWith(expectedSuffix)).toBe(true);
    }

    expect(resolvePixelPortrait('Unknown Spirit', 'artifact')?.endsWith('assets/pixel/portraits/artifact-spirit.png')).toBe(
      true,
    );
    expect(resolvePixelPortrait('Unknown Echo', 'forbidden')).toBeNull();
  });
});

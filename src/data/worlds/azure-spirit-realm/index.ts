import type { BoonDefinition, SynergyDefinition } from '../../../sim/boons/types';
import type { WorldPack } from '../../../sim/state/types';
import { MORTAL_REALM_BOONS, MORTAL_REALM_SYNERGIES } from '../mortal-realm/boons';

const AZURE_EXCLUSIVE_BOONS: readonly BoonDefinition[] = [
  {
    id: 'senior-azure-crane',
    name: 'Azure Crane Cloud-Piercer',
    archetype: 'senior',
    source: 'Immortal Yun He',
    rarity: 'epic',
    tags: ['thunder', 'jade'],
    description: '+20% move speed, +15% attack reach, and dashing restores 4 Vital Qi.',
    stats: { moveSpeedPct: 0.2, rangePct: 0.15 },
    hooks: {
      onDash(_event, ctx) {
        ctx.emit({
          kind: 'heal',
          amount: 4 * ctx.stacks,
          sourceId: 'senior-azure-crane',
        });
      },
    },
  },
  {
    id: 'artifact-starlight-mirror',
    name: 'Nine-Heavens Starlight Mirror',
    archetype: 'artifact',
    source: 'Ancient Spirit Artifact',
    rarity: 'immortal',
    tags: ['sword', 'shadow'],
    description: '+20% crit chance and -20% Relic cooldown. Casting Relic fires a starlight pulse.',
    stats: { critChance: 0.2, artifactCooldownPct: 0.2 },
    hooks: {
      onCast(event, ctx) {
        if (event.castKind !== 'artifact') return;
        ctx.emit({
          kind: 'aoeBurst',
          radius: 3.1,
          damage: 22 * ctx.stacks,
          knockback: 7,
          sourceId: 'artifact-starlight-mirror',
        });
      },
    },
  },
  {
    id: 'forbidden-sky-sunder',
    name: 'Sky-Sundering Heavenly Tribulation',
    archetype: 'forbidden',
    source: 'Forbidden Scroll',
    rarity: 'immortal',
    tags: ['thunder', 'blood'],
    description: '+60% all damage and +25% attack speed.',
    drawback: 'Each strike drains 4 Vital Qi (non-lethal) and adds heavy Qi Deviation.',
    stats: { damagePct: 0.6, attackSpeedPct: 0.25 },
    hooks: {
      onAttack(_event, ctx) {
        ctx.emit({
          kind: 'selfDamage',
          amount: 4 * ctx.stacks,
          nonLethal: true,
          qiDeviationDelta: 6,
          label: 'Tribulation Backlash',
          sourceId: 'forbidden-sky-sunder',
        });
      },
    },
  },
];

const AZURE_EXCLUSIVE_SYNERGIES: readonly SynergyDefinition[] = [
  {
    id: 'synergy-thunder-jade',
    name: 'Celestial Crane Rebirth',
    requiredTags: ['thunder', 'jade'],
    rarity: 'immortal',
    description: '+18% damage and -15% Qi Art cooldown. Kills release a thunder pulse.',
    stats: { damagePct: 0.18, techniqueCooldownPct: 0.15 },
    hooks: {
      onKill(event, ctx) {
        ctx.emit({
          kind: 'aoeBurst',
          x: event.x,
          y: event.y,
          radius: 2.3,
          damage: 18,
          knockback: 4,
          sourceId: 'synergy-thunder-jade',
        });
      },
    },
  },
];

export const AZURE_SPIRIT_REALM_PACK: WorldPack = {
  id: 'azure-spirit-realm',
  name: 'Azure Spirit Realm',
  realmTier: 2,
  nextWorldId: null,
  bounds: {
    minX: -7,
    maxX: 7,
    minY: -7,
    maxY: 7,
  },
  palette: {
    floor: 0x101a2b,
    tileAlt: 0x16253d,
    grid: 0x264166,
    border: 0x62d4ff,
    ringOuter: 0x69e2ff,
    ringInner: 0xb88cff,
    pillarGlow: 0x7ce8ff,
    bossColor: 0x2a5a9e,
    bossAccent: 0x7ce8ff,
  },
  enemyScale: 1.3,
  chambers: [
    {
      id: 'azure-cloud-terrace',
      name: 'Cloud-Sea Terrace',
      enemies: [
        { kind: 'disciple', count: 3 },
        { kind: 'brute', count: 1 },
      ],
    },
    {
      id: 'azure-star-bridge',
      name: 'Starlight Spirit Bridge',
      enemies: [
        { kind: 'disciple', count: 2 },
        { kind: 'brute', count: 2 },
      ],
    },
    {
      id: 'azure-celestial-altar',
      name: 'Nine-Heavens Altar',
      isBoss: true,
    },
  ],
  boss: {
    id: 'boss-azure-tempest',
    name: 'Azure Tempest Sovereign',
    title: 'World-Limit Guardian of the Azure Firmament',
    maxHp: 360,
    radius: 0.68,
    speed: 2.35,
    attackRange: 2.5,
    telegraphDuration: 0.66,
    attackDuration: 0.16,
    recoverDuration: 0.6,
    damage: 24,
    knockback: 10.5,
    hitArc: 2.2,
    hitRadius: 2.55,
    phases: [
      {
        phase: 1,
        hpThresholdPct: 1,
        name: 'Cloud-Splitting Gale',
        speedMul: 1,
        damageMul: 1,
        telegraphMul: 1,
        hitArc: 2.2,
        hitRadius: 2.55,
      },
      {
        phase: 2,
        hpThresholdPct: 0.6,
        name: 'Thundercloud Array',
        speedMul: 1.18,
        damageMul: 1.15,
        telegraphMul: 0.85,
        hitArc: 2.6,
        hitRadius: 2.75,
        summonKinds: ['disciple'],
      },
      {
        phase: 3,
        hpThresholdPct: 0.3,
        name: 'Heavenly Tribulation',
        speedMul: 1.35,
        damageMul: 1.35,
        telegraphMul: 0.72,
        hitArc: Math.PI * 2,
        hitRadius: 3.0,
        summonKinds: ['disciple'],
      },
    ],
  },
  boons: [...AZURE_EXCLUSIVE_BOONS, ...MORTAL_REALM_BOONS],
  synergies: [...AZURE_EXCLUSIVE_SYNERGIES, ...MORTAL_REALM_SYNERGIES],
  dialogues: [
    {
      id: 'azure-arrival-immortal',
      trigger: 'run_start',
      priority: 50,
      once: true,
      conditions: { minAscensions: 1 },
      lines: [
        {
          speaker: 'Immortal Yun He',
          title: 'Azure Crane Patriarch',
          role: 'senior',
          portraitGlyph: '鹤',
          text: 'Welcome to the Azure Spirit Realm, newly ascended one. Here the spirit density strengthens foes and secrets alike—reach the Nine-Heavens Altar.',
        },
      ],
    },
  ],
};

import type { BoonDefinition, SynergyDefinition } from '../../../sim/boons/types';

export const MORTAL_REALM_BOONS: readonly BoonDefinition[] = [
  {
    id: 'senior-thunder-step',
    name: 'Nine-Heavens Thunder Step',
    archetype: 'senior',
    source: 'Elder Lei Zhen',
    rarity: 'rare',
    tags: ['thunder'],
    description:
      'Reduces Dash cooldown by 15% and unleashes a lightning shockwave at your dash origin.',
    stats: { dashCooldownPct: 0.15 },
    hooks: {
      onDash(event, ctx) {
        ctx.emit({
          kind: 'aoeBurst',
          x: event.x,
          y: event.y,
          radius: 2.2,
          damage: 16 * ctx.stacks,
          knockback: 4,
          sourceId: 'senior-thunder-step',
        });
      },
    },
  },
  {
    id: 'senior-jade-lotus',
    name: 'Immortal Jade Lotus Aura',
    archetype: 'senior',
    source: 'Matriarch Qinglian',
    rarity: 'common',
    tags: ['jade'],
    description:
      'Grants +25 Max Vital Qi, -10% damage taken, and restores 6 Vital Qi on each kill.',
    stats: { maxHpFlat: 25, damageTakenPct: -0.1 },
    hooks: {
      onKill(_event, ctx) {
        ctx.emit({
          kind: 'heal',
          amount: 6 * ctx.stacks,
          sourceId: 'senior-jade-lotus',
        });
      },
    },
  },
  {
    id: 'senior-azure-sword',
    name: 'Azure Cloud Sword Intent',
    archetype: 'senior',
    source: 'Sword Saint Bai',
    rarity: 'rare',
    tags: ['sword'],
    description:
      '+20% strike damage and +15% attack speed. Your 3rd combo finisher gains +35% damage and reach.',
    stats: { damagePct: 0.2, attackSpeedPct: 0.15 },
    hooks: {
      onAttack(event, ctx) {
        if (event.comboStep === 3) {
          event.damage *= 1 + 0.35 * ctx.stacks;
          event.range += 0.35;
        }
      },
    },
  },
  {
    id: 'artifact-vermilion-cauldron',
    name: 'Vermilion Bird Cauldron',
    archetype: 'artifact',
    source: 'Ancient Spirit Artifact',
    rarity: 'epic',
    tags: ['flame'],
    description:
      'Reduces Relic cooldown by 20% and empowers Relic activation with a scorching flame burst.',
    stats: { artifactCooldownPct: 0.2 },
    hooks: {
      onCast(event, ctx) {
        if (event.castKind !== 'artifact') return;
        event.damage += 18 * ctx.stacks;
        event.radius += 0.7;
        ctx.emit({
          kind: 'aoeBurst',
          radius: 2.8,
          damage: 14 * ctx.stacks,
          knockback: 5,
          sourceId: 'artifact-vermilion-cauldron',
        });
      },
    },
  },
  {
    id: 'artifact-void-bell',
    name: 'Shattered Void Spirit Bell',
    archetype: 'artifact',
    source: 'Ancient Spirit Artifact',
    rarity: 'rare',
    tags: ['shadow'],
    description:
      '-15% Qi Art cooldown. When struck, reduces damage by 25%, grants brief i-frames, and rings out a counter-wave.',
    stats: { techniqueCooldownPct: 0.15 },
    hooks: {
      onTakeDamage(event, ctx) {
        event.damage *= 0.75;
        ctx.emit({
          kind: 'grantInvuln',
          duration: 0.25,
          sourceId: 'artifact-void-bell',
        });
        ctx.emit({
          kind: 'aoeBurst',
          radius: 2.6,
          damage: 18 * ctx.stacks,
          knockback: 8,
          sourceId: 'artifact-void-bell',
        });
      },
    },
  },
  {
    id: 'artifact-thunder-seal',
    name: 'Sky-Rending Thunder Seal',
    archetype: 'artifact',
    source: 'Ancient Spirit Artifact',
    rarity: 'epic',
    tags: ['thunder'],
    description:
      '+15% crit chance. Strikes and arts have a 35% chance on hit to call down a thunder arc.',
    stats: { critChance: 0.15 },
    hooks: {
      onHit(event, ctx) {
        if (event.source === 'boon') return;
        if (ctx.rng.next() < 0.35) {
          ctx.emit({
            kind: 'aoeBurst',
            x: event.x,
            y: event.y,
            radius: 1.8,
            damage: 12 * ctx.stacks,
            knockback: 2,
            sourceId: 'artifact-thunder-seal',
          });
        }
      },
    },
  },
  {
    id: 'forbidden-blood-sutra',
    name: 'Asura Blood-Burning Sutra',
    archetype: 'forbidden',
    source: 'Forbidden Scroll',
    rarity: 'epic',
    tags: ['blood'],
    description: '+45% all damage and restores 8 Vital Qi on each kill.',
    drawback: 'Each strike drains 3 Vital Qi (non-lethal) and adds Qi Deviation.',
    stats: { damagePct: 0.45 },
    hooks: {
      onAttack(_event, ctx) {
        ctx.emit({
          kind: 'selfDamage',
          amount: 3 * ctx.stacks,
          nonLethal: true,
          qiDeviationDelta: 4,
          label: 'Blood Tribute',
          sourceId: 'forbidden-blood-sutra',
        });
      },
      onKill(_event, ctx) {
        ctx.emit({
          kind: 'heal',
          amount: 8 * ctx.stacks,
          sourceId: 'forbidden-blood-sutra',
        });
      },
    },
  },
  {
    id: 'forbidden-crimson-furnace',
    name: 'Crimson Marrow Furnace',
    archetype: 'forbidden',
    source: 'Forbidden Scroll',
    rarity: 'immortal',
    tags: ['flame'],
    description: 'Reduces Qi Art cooldown by 30% and amplifies Qi Art and Relic damage by 55%.',
    drawback: 'Casting Qi Art or Relic inflicts 8 Qi Deviation backlash damage and +20% damage taken.',
    stats: { techniqueCooldownPct: 0.3, damageTakenPct: 0.2 },
    hooks: {
      onCast(event, ctx) {
        event.damage *= 1 + 0.55 * ctx.stacks;
        ctx.emit({
          kind: 'selfDamage',
          amount: 8 * ctx.stacks,
          nonLethal: false,
          qiDeviationDelta: 12,
          label: 'Qi Deviation',
          sourceId: 'forbidden-crimson-furnace',
        });
      },
    },
  },
  {
    id: 'forbidden-soul-step',
    name: 'Netherworld Soul-Severing Step',
    archetype: 'forbidden',
    source: 'Forbidden Scroll',
    rarity: 'rare',
    tags: ['shadow'],
    description: '+22% move speed, -25% Dash cooldown, and +0.10s Dash i-frames.',
    drawback: 'Dashing sears meridians for 4 Vital Qi (non-lethal) and adds Qi Deviation.',
    stats: { moveSpeedPct: 0.22, dashCooldownPct: 0.25 },
    hooks: {
      onDash(event, ctx) {
        event.invulnDuration += 0.1;
        ctx.emit({
          kind: 'selfDamage',
          amount: 4 * ctx.stacks,
          nonLethal: true,
          qiDeviationDelta: 5,
          label: 'Meridian Burn',
          sourceId: 'forbidden-soul-step',
        });
      },
    },
  },
];

export const MORTAL_REALM_SYNERGIES: readonly SynergyDefinition[] = [
  {
    id: 'synergy-thunder-sword',
    name: 'Tempest Sword Resonance',
    requiredTags: ['thunder', 'sword'],
    rarity: 'immortal',
    description: '+15% damage. Every melee strike hit discharges a crackling lightning arc.',
    stats: { damagePct: 0.15 },
    hooks: {
      onHit(event, ctx) {
        if (event.source !== 'attack') return;
        ctx.emit({
          kind: 'aoeBurst',
          x: event.x,
          y: event.y,
          radius: 1.6,
          damage: 10,
          knockback: 2,
          sourceId: 'synergy-thunder-sword',
        });
      },
    },
  },
  {
    id: 'synergy-blood-flame',
    name: 'Infernal Blood Awakening',
    requiredTags: ['blood', 'flame'],
    rarity: 'immortal',
    description:
      '+12% damage. Slaying a foe triggers a crimson detonation and refunds 0.6s Qi Art cooldown.',
    stats: { damagePct: 0.12 },
    hooks: {
      onKill(event, ctx) {
        ctx.emit({
          kind: 'aoeBurst',
          x: event.x,
          y: event.y,
          radius: 2.6,
          damage: 24,
          knockback: 6,
          sourceId: 'synergy-blood-flame',
        });
        ctx.emit({
          kind: 'cooldownRefund',
          technique: 0.6,
          sourceId: 'synergy-blood-flame',
        });
      },
    },
  },
  {
    id: 'synergy-shadow-jade',
    name: 'Phantom Jade Rebirth',
    requiredTags: ['shadow', 'jade'],
    rarity: 'immortal',
    description: '-10% damage taken and dashing mends 3 Vital Qi.',
    stats: { damageTakenPct: -0.1 },
    hooks: {
      onDash(_event, ctx) {
        ctx.emit({
          kind: 'heal',
          amount: 3,
          sourceId: 'synergy-shadow-jade',
        });
      },
    },
  },
];

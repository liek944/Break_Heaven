import type { DialogueEntry } from '../../../sim/narrative/queue';

export const MORTAL_REALM_DIALOGUES: readonly DialogueEntry[] = [
  {
    id: 'mortal-intro-elder',
    trigger: 'run_start',
    priority: 10,
    once: true,
    setFlags: ['metElderLei'],
    lines: [
      {
        speaker: 'Elder Lei Zhen',
        title: 'Thunder Sect Preceptor',
        role: 'senior',
        portraitGlyph: '雷',
        text: 'Your foundation is newly forged, junior. Clear the Outer Courtyard and claim a senior dao before the Stone Gate Sovereign stirs.',
      },
      {
        speaker: 'Elder Lei Zhen',
        title: 'Thunder Sect Preceptor',
        role: 'senior',
        portraitGlyph: '雷',
        text: 'Strike swiftly, dash through telegraphs, and beware any forbidden scroll that offers power at the cost of your meridians.',
      },
    ],
  },
  {
    id: 'mortal-ascended-return',
    trigger: 'run_start',
    priority: 40,
    once: true,
    conditions: { minAscensions: 1 },
    lines: [
      {
        speaker: 'Elder Lei Zhen',
        title: 'Thunder Sect Preceptor',
        role: 'senior',
        portraitGlyph: '雷',
        text: 'That celestial pressure around your robe... you have already broken Heaven once and returned to walk the Mortal Realm.',
      },
    ],
  },
  {
    id: 'mortal-death-forbidden',
    trigger: 'death_return',
    priority: 70,
    once: true,
    conditions: {
      lastKiller: ['Qi Deviation', 'Blood Tribute', 'Meridian Burn', 'Tribulation Backlash'],
    },
    lines: [
      {
        speaker: 'Sword Saint Bai',
        title: 'Azure Cloud Hermit',
        role: 'senior',
        portraitGlyph: '剑',
        text: 'Your own stolen flame devoured your dantian. A blade bent by forbidden qi turns inward before it cuts the sky.',
      },
    ],
  },
  {
    id: 'mortal-death-boss',
    trigger: 'death_return',
    priority: 60,
    once: true,
    conditions: { lastKiller: 'Stone Gate Sovereign' },
    lines: [
      {
        speaker: 'Matriarch Qinglian',
        title: 'Jade Lotus Sanctuary',
        role: 'senior',
        portraitGlyph: '莲',
        text: 'The Stone Gate Sovereign crushed countless geniuses before you. Mend your Vital Qi, remember his sweeping wrath, and strike anew.',
      },
    ],
  },
  {
    id: 'mortal-death-courtyard',
    trigger: 'death_return',
    priority: 20,
    once: true,
    conditions: { minDeaths: 1 },
    lines: [
      {
        speaker: 'Elder Lei Zhen',
        title: 'Thunder Sect Preceptor',
        role: 'senior',
        portraitGlyph: '雷',
        text: 'Even a fallen disciple retains Dao Insight. Rise again and read the crimson ground-marks before the steel falls.',
      },
    ],
  },
  {
    id: 'mortal-artifact-forbidden-clash',
    trigger: 'boon_selected',
    priority: 90,
    once: true,
    conditions: {
      hasForbiddenEquipped: true,
      requiredFlags: ['usedArtifact'],
    },
    lines: [
      {
        speaker: 'Cauldron Spirit',
        title: 'Ancient Spirit Artifact',
        role: 'artifact',
        portraitGlyph: '器',
        text: 'Hmph! You bind an ancient spirit relic beside a forbidden scroll? Temper that Qi Deviation before both vessel and bearer fracture.',
      },
    ],
  },
  {
    id: 'mortal-boon-forbidden',
    trigger: 'boon_selected',
    priority: 80,
    once: true,
    conditions: { hasForbiddenEquipped: true },
    lines: [
      {
        speaker: 'Elder Lei Zhen',
        title: 'Thunder Sect Preceptor',
        role: 'senior',
        portraitGlyph: '雷',
        text: 'A Forbidden Art... fierce beyond mortal measure, yet every strike feeds Qi Deviation. Do not lose yourself before the gate.',
      },
    ],
  },
  {
    id: 'mortal-boon-artifact',
    trigger: 'boon_selected',
    priority: 60,
    once: true,
    conditions: { requiredFlags: ['usedArtifact'] },
    lines: [
      {
        speaker: 'Spirit Bell Remnant',
        title: 'Ancient Spirit Artifact',
        role: 'artifact',
        portraitGlyph: '器',
        text: 'At last, a meridian worthy of my chime! Feed me your Relic qi and I shall answer with ancient thunder and flame.',
      },
    ],
  },
  {
    id: 'mortal-boon-senior',
    trigger: 'boon_selected',
    priority: 25,
    once: true,
    conditions: { requiredFlags: ['metSenior'] },
    lines: [
      {
        speaker: 'Matriarch Qinglian',
        title: 'Jade Lotus Sanctuary',
        role: 'senior',
        portraitGlyph: '莲',
        text: 'Our sect lineages echo within your dantian. Seek a second resonance tag and the heavens themselves will answer.',
      },
    ],
  },
  {
    id: 'mortal-boss-intro-forbidden',
    trigger: 'boss_intro',
    priority: 75,
    once: true,
    conditions: { hasForbiddenEquipped: true },
    lines: [
      {
        speaker: 'Stone Gate Sovereign',
        title: 'World-Limit Guardian',
        role: 'boss',
        portraitGlyph: '尊',
        text: 'You reek of forbidden blood-scripts! I shall shatter your corrupted core before you stain the Azure Firmament.',
      },
    ],
  },
  {
    id: 'mortal-boss-intro-rematch',
    trigger: 'boss_intro',
    priority: 50,
    once: true,
    conditions: { minBossAttempts: 2 },
    lines: [
      {
        speaker: 'Stone Gate Sovereign',
        title: 'World-Limit Guardian',
        role: 'boss',
        portraitGlyph: '尊',
        text: 'Back at my threshold again, little spark? Let us see whether defeat carved sharper steel.',
      },
    ],
  },
  {
    id: 'mortal-boss-intro-first',
    trigger: 'boss_intro',
    priority: 30,
    once: true,
    conditions: { minBossAttempts: 1 },
    lines: [
      {
        speaker: 'Stone Gate Sovereign',
        title: 'World-Limit Guardian',
        role: 'boss',
        portraitGlyph: '尊',
        text: 'Halt! Beyond this stone threshold lies the Azure Spirit Realm, barred to every half-formed cultivator.',
      },
      {
        speaker: 'Stone Gate Sovereign',
        title: 'World-Limit Guardian',
        role: 'boss',
        portraitGlyph: '尊',
        text: 'Endure my Earth-Seal Stance and my Heaven-Shattering Wrath—only then may you break the mortal limit!',
      },
    ],
  },
  {
    id: 'mortal-boss-defeated-forbidden',
    trigger: 'boss_defeated',
    priority: 70,
    once: true,
    conditions: { hasForbiddenEquipped: true },
    lines: [
      {
        speaker: 'Stone Gate Sovereign',
        title: 'World-Limit Guardian',
        role: 'boss',
        portraitGlyph: '尊',
        text: 'You felled me with forbidden fury... Ascend if you dare, but the Azure Spirit Realm remembers every debt of blood.',
      },
    ],
  },
  {
    id: 'mortal-boss-defeated-first',
    trigger: 'boss_defeated',
    priority: 40,
    once: true,
    conditions: { bossDefeated: true },
    lines: [
      {
        speaker: 'Stone Gate Sovereign',
        title: 'World-Limit Guardian',
        role: 'boss',
        portraitGlyph: '尊',
        text: 'My seal cracks... Your dao has surpassed the Mortal Realm. Step through the unsealed gate and break heaven!',
      },
    ],
  },
];

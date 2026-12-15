import type { SpeakerRole } from '../sim/narrative/queue';

const SPEAKER_PORTRAIT_MAP: Readonly<Record<string, string>> = {
  'Elder Lei Zhen': '/assets/pixel/portraits/elder-lei-zhen.png',
  'Sword Saint Bai': '/assets/pixel/portraits/sword-saint-bai.png',
  'Matriarch Qinglian': '/assets/pixel/portraits/matriarch-qinglian.png',
  'Cauldron Spirit': '/assets/pixel/portraits/artifact-spirit.png',
  'Spirit Bell Remnant': '/assets/pixel/portraits/artifact-spirit.png',
  'Stone Gate Sovereign': '/assets/pixel/portraits/stone-gate-sovereign.png',
  'Immortal Yun He': '/assets/pixel/portraits/immortal-yun-he.png',
};

const ROLE_FALLBACK_PORTRAIT: Partial<Record<SpeakerRole, string>> = {
  artifact: '/assets/pixel/portraits/artifact-spirit.png',
  boss: '/assets/pixel/portraits/stone-gate-sovereign.png',
};

/** Resolves a dialogue speaker/role to its 96x96 32-bit pixel-art portrait URL. */
export function resolvePixelPortrait(speaker: string, role: SpeakerRole): string | null {
  return SPEAKER_PORTRAIT_MAP[speaker] ?? ROLE_FALLBACK_PORTRAIT[role] ?? null;
}

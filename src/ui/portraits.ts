import type { SpeakerRole } from '../sim/narrative/queue';

function portraitUrl(filename: string): string {
  const base = import.meta.env?.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}assets/pixel/portraits/${filename}`;
}

const SPEAKER_PORTRAIT_FILE: Readonly<Record<string, string>> = {
  'Elder Lei Zhen': 'elder-lei-zhen.png',
  'Sword Saint Bai': 'sword-saint-bai.png',
  'Matriarch Qinglian': 'matriarch-qinglian.png',
  'Cauldron Spirit': 'artifact-spirit.png',
  'Spirit Bell Remnant': 'artifact-spirit.png',
  'Stone Gate Sovereign': 'stone-gate-sovereign.png',
  'Immortal Yun He': 'immortal-yun-he.png',
};

const ROLE_FALLBACK_FILE: Partial<Record<SpeakerRole, string>> = {
  artifact: 'artifact-spirit.png',
  boss: 'stone-gate-sovereign.png',
};

/** Resolves a dialogue speaker/role to its 96x96 32-bit pixel-art portrait URL. */
export function resolvePixelPortrait(speaker: string, role: SpeakerRole): string | null {
  const file = SPEAKER_PORTRAIT_FILE[speaker] ?? ROLE_FALLBACK_FILE[role];
  return file ? portraitUrl(file) : null;
}

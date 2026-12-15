import type { WorldPack } from '../../sim/state/types';
import { AZURE_SPIRIT_REALM_PACK } from './azure-spirit-realm';
import { MORTAL_REALM_PACK } from './mortal-realm';

export const WORLD_PACKS: readonly WorldPack[] = [
  MORTAL_REALM_PACK,
  AZURE_SPIRIT_REALM_PACK,
];

export function getWorldPack(worldId: string): WorldPack | undefined {
  return WORLD_PACKS.find((w) => w.id === worldId);
}

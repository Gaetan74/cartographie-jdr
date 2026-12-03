import { BUILTIN_ASSETS } from '../assets/builtin';
import type { AssetDef } from '../model/types';
import { useEditor } from './store';

const builtinById = new Map(BUILTIN_ASSETS.map((a) => [a.id, a]));

/** Cherche un asset intégré ou importé */
export function getAsset(id: string): AssetDef | undefined {
  return builtinById.get(id) ?? useEditor.getState().userAssets.find((a) => a.id === id);
}

export function allAssets(): AssetDef[] {
  return [...BUILTIN_ASSETS, ...useEditor.getState().userAssets];
}

import { fail, ok, type Result } from '@/core/result';
import { addResources, addWeapon, hasResources } from '@/core/stateUtils';
import type { GameState } from '@/core/types';
import { getRecipe } from '@/data/recipes';
import { getWeapon } from '@/data/weapons';
import { RESOURCES } from '@/data/resources';

export function craft(s: GameState, recipeId: string): Result {
  const r = getRecipe(recipeId);
  if (!r) return fail('Công thức không tồn tại.');
  if (!hasResources(s.resources, r.cost)) return fail('Không đủ nguyên liệu.');
  const paid = addResources(s.resources, r.cost, -1);
  if (r.output.kind === 'weapon') {
    return ok({ ...s, resources: paid, weapons: addWeapon(s.weapons, r.output.weaponId) }, `Đã chế tạo ${getWeapon(r.output.weaponId).name}!`);
  }
  const { resourceId, amount } = r.output;
  return ok({ ...s, resources: addResources(paid, { [resourceId]: amount }) }, `Chế tạo ${RESOURCES[resourceId].icon} ×${amount}`);
}

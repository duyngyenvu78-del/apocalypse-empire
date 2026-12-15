import { GEAR, bLv } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, addWeapon, hasResources } from '@/core/stateUtils';
import type { GameState, Recipe, Resources } from '@/core/types';
import { getRecipe } from '@/data/recipes';
import { getWeapon } from '@/data/weapons';
import { RESOURCES } from '@/data/resources';

/** Xưởng vũ khí cấp ≥ bậc này mới chế tạo/ghép được món đó (0 = tự do). */
export const requiredArmory = (r: Recipe): number => (r.output.kind === 'weapon' ? GEAR.armoryTier[getWeapon(r.output.weaponId).tier] : 0);

/** Giá thật: nguyên liệu thường được Xưởng vũ khí giảm; mảnh ghép giữ nguyên. */
export function recipeCost(s: GameState, r: Recipe): Partial<Resources> {
  const disc = r.group === 'weapon' ? 1 - 0.08 * bLv(s, 'armory') : 1;
  return Object.fromEntries(Object.entries(r.cost).map(([k, v]) => [k, Math.max(1, Math.round((v ?? 0) * disc))])) as Partial<Resources>;
}

export function craft(s: GameState, recipeId: string): Result {
  const r = getRecipe(recipeId);
  if (!r) return fail('Công thức không tồn tại.');
  if (bLv(s, 'armory') < requiredArmory(r)) return fail(`Cần Xưởng vũ khí cấp ${requiredArmory(r)}.`);
  const cost = recipeCost(s, r);
  if (!hasResources(s.resources, cost)) return fail('Không đủ nguyên liệu.');
  const paid = addResources(s.resources, cost, -1);
  if (r.output.kind === 'weapon') {
    return ok({ ...s, resources: paid, stats: { ...s.stats, crafts: s.stats.crafts + 1 }, weapons: addWeapon(s.weapons, r.output.weaponId) }, `Đã chế tạo ${getWeapon(r.output.weaponId).name}!`);
  }
  const { resourceId, amount } = r.output;
  return ok({ ...s, stats: { ...s.stats, crafts: s.stats.crafts + 1 }, resources: addResources(paid, { [resourceId]: amount }) }, `Chế tạo ${RESOURCES[resourceId].icon} ×${amount}`);
}

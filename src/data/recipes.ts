import { FRAGMENTS, GEAR } from '@/core/balance';
import type { Recipe, ResourceId, WeaponDef } from '@/core/types';
import { RESOURCES } from './resources';
import { WEAPONS } from './weapons';

/**
 * Công thức vũ khí được sinh tự động: tổng giá trị nguyên liệu ≈ 60% giá vàng của món đồ,
 * nên tự chế luôn lời hơn mua nhưng tốn công đi nhặt. Bậc Huyền thoại/Thần thoại chỉ ghép từ mảnh (xem FRAGMENTS). Bậc cao cần Xưởng vũ khí cấp tương ứng (GEAR.armoryTier).
 */
const COST_ORDER: ResourceId[] = ['scrap', 'wood', 'cloth', 'chemical'];

function weaponCost(w: WeaponDef, tierIndex: number): Partial<Record<ResourceId, number>> {
  const chem = GEAR.chemicalShare[tierIndex] ?? 0;
  const budget = w.goldPrice * GEAR.craftRatio;
  const cost: Partial<Record<ResourceId, number>> = {};
  for (const [id, share] of Object.entries(GEAR.comp[w.slot]) as [ResourceId, number][]) {
    cost[id] = Math.max(1, Math.round((budget * share * (id === 'chemical' ? 1 : 1 - chem)) / RESOURCES[id].value));
  }
  if (chem > 0 && !cost.chemical) cost.chemical = Math.max(1, Math.round((budget * chem) / RESOURCES.chemical.value));
  if (w.usesAmmo) cost.ammo = 5 * (tierIndex + 1);
  return Object.fromEntries(Object.entries(cost).sort((a, b) => COST_ORDER.indexOf(a[0] as ResourceId) - COST_ORDER.indexOf(b[0] as ResourceId))) as Partial<Record<ResourceId, number>>;
}

const SUPPLY: Recipe[] = [
  {
    id: 'craft_ammo', name: 'Đạn ×6', icon: '🟡', group: 'supply',
    cost: { scrap: 2, chemical: 1 },
    output: { kind: 'resource', resourceId: 'ammo', amount: 6 },
  },
  {
    id: 'craft_medicine', name: 'Thuốc ×2', icon: '💊', group: 'supply',
    cost: { cloth: 2, chemical: 1 },
    output: { kind: 'resource', resourceId: 'medicine', amount: 2 },
  },
];

const WEAPON_RECIPES: Recipe[] = WEAPONS.filter((w) => w.tier === 'basic' || w.tier === 'intermediate' || w.tier === 'advanced').map((w) => ({
  id: `craft_${w.id}`,
  name: w.name,
  icon: w.icon,
  group: 'weapon' as const,
  cost: weaponCost(w, ['basic', 'intermediate', 'advanced'].indexOf(w.tier)),
  output: { kind: 'weapon' as const, weaponId: w.id },
}));

/** Ghép mảnh: đủ mảnh của cấp nào thì ghép ra vũ khí cấp đó (mỗi loại một công thức). */
const FRAGMENT_RECIPES: Recipe[] = WEAPONS.flatMap((w) => {
  const f = FRAGMENTS[w.tier];
  if (!f) return [];
  return [{
    id: `assemble_${w.id}`, name: w.name, icon: w.icon, group: 'fragment' as const,
    cost: { [f.resource]: f.assembleCost },
    output: { kind: 'weapon' as const, weaponId: w.id },
  }];
});

export const RECIPES: Recipe[] = [...SUPPLY, ...WEAPON_RECIPES, ...FRAGMENT_RECIPES];
export const getRecipe = (id: string): Recipe | undefined => RECIPES.find((r) => r.id === id);

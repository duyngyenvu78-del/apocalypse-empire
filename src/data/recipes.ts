import { FRAGMENTS } from '@/core/balance';
import type { Recipe, ResourceId, WeaponType } from '@/core/types';
import { RESOURCES } from './resources';
import { WEAPONS, TYPE_INFO } from './weapons';

/**
 * Công thức vũ khí được sinh tự động: tổng giá trị nguyên liệu ≈ 60% giá vàng của món đồ,
 * nên tự chế luôn lời hơn mua nhưng tốn công đi nhặt. Cấp Huyền thoại chỉ ghép từ mảnh (xem FRAGMENTS).
 */
const CRAFT_RATIO = 0.6;

const COMPOSITION: Record<WeaponType, Partial<Record<ResourceId, number>>> = {
  knife: { scrap: 0.6, wood: 0.1, cloth: 0.3 },
  club: { wood: 0.6, scrap: 0.25, cloth: 0.15 },
  sword: { scrap: 0.75, wood: 0.1, cloth: 0.15 },
  gun: { scrap: 0.7, wood: 0.15, cloth: 0.15 },
};
const CHEMICAL_SHARE = [0, 0.15, 0.3];

function weaponCost(type: WeaponType, tierIndex: number, goldPrice: number): Partial<Record<ResourceId, number>> {
  const chem = CHEMICAL_SHARE[tierIndex];
  const budget = goldPrice * CRAFT_RATIO;
  const cost: Partial<Record<ResourceId, number>> = {};
  for (const [id, w] of Object.entries(COMPOSITION[type]) as [ResourceId, number][]) {
    cost[id] = Math.max(1, Math.round((budget * w * (1 - chem)) / RESOURCES[id].value));
  }
  if (chem > 0) cost.chemical = Math.max(1, Math.round((budget * chem) / RESOURCES.chemical.value));
  if (type === 'gun') cost.ammo = 5 * (tierIndex + 1);
  return cost;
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

const WEAPON_RECIPES: Recipe[] = WEAPONS.filter((w) => w.tier !== 'rare').map((w) => ({
  id: `craft_${w.id}`,
  name: w.name,
  icon: TYPE_INFO[w.type].icon,
  group: 'weapon' as const,
  cost: weaponCost(w.type, ['basic', 'intermediate', 'advanced'].indexOf(w.tier), w.goldPrice),
  output: { kind: 'weapon' as const, weaponId: w.id },
}));

/** Ghép mảnh: đủ mảnh của cấp nào thì ghép ra vũ khí cấp đó (mỗi loại một công thức). */
const FRAGMENT_RECIPES: Recipe[] = WEAPONS.flatMap((w) => {
  const f = FRAGMENTS[w.tier];
  if (!f) return [];
  return [{
    id: `assemble_${w.id}`, name: w.name, icon: TYPE_INFO[w.type].icon, group: 'fragment' as const,
    cost: { [f.resource]: f.assembleCost },
    output: { kind: 'weapon' as const, weaponId: w.id },
  }];
});

export const RECIPES: Recipe[] = [...SUPPLY, ...WEAPON_RECIPES, ...FRAGMENT_RECIPES];
export const getRecipe = (id: string): Recipe | undefined => RECIPES.find((r) => r.id === id);

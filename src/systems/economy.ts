import { BALANCE, maxHpOf } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, addWeapon } from '@/core/stateUtils';
import type { GameState, ResourceId } from '@/core/types';
import { RESOURCES } from '@/data/resources';
import type { ShopOffer } from '@/data/shop';
import { getWeapon } from '@/data/weapons';

export function buyOffer(s: GameState, offer: ShopOffer): Result {
  const balance = offer.currency === 'gold' ? s.gold : s.gems;
  if (balance < offer.price) return fail(offer.currency === 'gold' ? 'Không đủ Vàng.' : 'Không đủ Kim cương.');
  let next: GameState = {
    ...s,
    gold: offer.currency === 'gold' ? s.gold - offer.price : s.gold,
    gems: offer.currency === 'gems' ? s.gems - offer.price : s.gems,
  };
  const r = offer.reward;
  switch (r.kind) {
    case 'resources':
      next = { ...next, resources: addResources(next.resources, r.items) };
      break;
    case 'weapon':
      next = { ...next, weapons: addWeapon(next.weapons, r.weaponId) };
      break;
    case 'gold':
      next = { ...next, gold: next.gold + r.amount };
      break;
    case 'energy':
      next = { ...next, energy: Math.max(next.energy, BALANCE.energyPerDay) };
      break;
    case 'fullHeal':
      next = { ...next, hp: maxHpOf(next.day) };
      break;
  }
  return ok(next, `Đã mua ${offer.name}`);
}

export function equip(s: GameState, weaponId: string): Result {
  if (!s.weapons[weaponId]) return fail('Bạn không sở hữu vũ khí này.');
  if (s.run) return fail('Không đổi vũ khí khi đang đi.');
  return ok({ ...s, equipped: weaponId }, `Đã trang bị ${getWeapon(weaponId).name}`);
}

export function sellWeapon(s: GameState, weaponId: string): Result {
  const owned = s.weapons[weaponId] ?? 0;
  if (owned < 1) return fail('Bạn không sở hữu vũ khí này.');
  if (weaponId === s.equipped && owned === 1) return fail('Không thể bán vũ khí đang dùng.');
  const w = getWeapon(weaponId);
  const weapons = { ...s.weapons, [weaponId]: owned - 1 };
  if (weapons[weaponId] === 0) delete weapons[weaponId];
  return ok({ ...s, weapons, gold: s.gold + w.sellPrice }, `Bán ${w.name} +${w.sellPrice} 🪙`);
}

export function sellResource(s: GameState, id: ResourceId, amount: number): Result {
  const n = Math.min(amount, s.resources[id]);
  if (n < 1) return fail('Không có gì để bán.');
  const gold = Math.floor(n * RESOURCES[id].value * BALANCE.resourceSellRatio);
  return ok(
    { ...s, gold: s.gold + gold, resources: addResources(s.resources, { [id]: n }, -1) },
    `Bán ${RESOURCES[id].icon}×${n} +${gold} 🪙`,
  );
}

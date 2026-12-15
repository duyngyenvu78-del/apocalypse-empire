import { BALANCE, WEAR_SLOTS } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, addWeapon } from '@/core/stateUtils';
import type { GameState, ResourceId, WearSlot } from '@/core/types';
import { RESOURCES } from '@/data/resources';
import type { ShopOffer } from '@/data/shop';
import { getWeapon, isWeaponSlot } from '@/data/weapons';
import { buyGemRestore } from './energy';
import { playerLevel } from './progress';

export function buyOffer(s: GameState, offer: ShopOffer): Result {
  // Hồi năng lượng/máu bằng kim cương: một đường mua duy nhất (systems/energy.ts).
  if (offer.reward.kind === 'energy') return buyGemRestore(s, 'energy');
  if (offer.reward.kind === 'fullHeal') return buyGemRestore(s, 'heal');
  if (offer.gear && playerLevel(s) < offer.gear.minLevel) return fail(`🔒 Mở mua ở Cấp ${offer.gear.minLevel}.`);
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
  }
  return ok(next, `Đã mua ${offer.name}`);
}

export function equip(s: GameState, weaponId: string): Result {
  if (!s.weapons[weaponId]) return fail('Bạn không sở hữu món này.');
  if (s.run) return fail('Không đổi trang bị khi đang đi.');
  const w = getWeapon(weaponId);
  if (w.slot === 'consumable') return fail('Vật tiêu hao dùng trực tiếp, không mặc được.');
  const next = isWeaponSlot(w.slot) ? { ...s, equipped: weaponId } : { ...s, gear: { ...s.gear, slots: { ...s.gear.slots, [w.slot]: weaponId } } };
  return ok(next, `Đã trang bị ${w.name}`);
}

export function unequip(s: GameState, slot: WearSlot): Result {
  if (s.run) return fail('Không đổi trang bị khi đang đi.');
  return ok({ ...s, gear: { ...s.gear, slots: { ...s.gear.slots, [slot]: '' } } });
}

export function sellWeapon(s: GameState, weaponId: string): Result {
  const owned = s.weapons[weaponId] ?? 0;
  if (owned < 1) return fail('Bạn không sở hữu món này.');
  const worn = weaponId === s.equipped || WEAR_SLOTS.some((k) => s.gear.slots[k] === weaponId);
  if (worn && owned === 1) return fail('Không thể bán món đang dùng.');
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

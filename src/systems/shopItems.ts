import { SHOP_ITEM } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, hasResources } from '@/core/stateUtils';
import type { GameState } from '@/core/types';

/** Mua 1 lần: trừ vàng + tài nguyên, tự đặt vào căn cứ. */
export function buyShopItem(s: GameState, id: string): Result {
  const d = SHOP_ITEM[id];
  if (!d) return fail('Vật phẩm không tồn tại.');
  if (s.shopItems.owned.includes(id)) return fail('Bạn đã sở hữu rồi.');
  if (s.gold < d.gold || !hasResources(s.resources, d.res)) return fail('Không đủ vàng hoặc vật liệu.');
  return ok({ ...s, gold: s.gold - d.gold, resources: addResources(s.resources, d.res, -1),
    shopItems: { owned: [...s.shopItems.owned, id], placed: [...s.shopItems.placed, id] } }, `Đã mua ${d.name}`);
}

export function placeShopItem(s: GameState, id: string, on: boolean): Result {
  if (!s.shopItems.owned.includes(id)) return fail('Bạn chưa sở hữu vật phẩm này.');
  const placed = s.shopItems.placed.filter((x) => x !== id);
  return ok({ ...s, shopItems: { ...s.shopItems, placed: on ? [...placed, id] : placed } }, on ? 'Đã đặt vào căn cứ' : 'Đã cất đi');
}

import { fail, ok, type Result } from '@/core/result';
import type { GameState } from '@/core/types';
import { COSMETIC_PRICE } from '@/core/balance';
import { getCosmetic, priceOf } from '@/data/cosmetics';

export function buyCosmetic(s: GameState, id: string): Result {
  const c = getCosmetic(id);
  if (!c) return fail('Vật phẩm không tồn tại.');
  if (s.cosmetics.owned.includes(id)) return fail('Bạn đã sở hữu rồi.');
  if (!(id in COSMETIC_PRICE)) return fail('Vật phẩm này chỉ nhận được từ sự kiện, không bán.');
  const price = priceOf(id);
  if (s.gems < price) return fail('Không đủ Kim cương.');
  return ok({ ...s, gems: s.gems - price, cosmetics: { ...s.cosmetics, owned: [...s.cosmetics.owned, id] } }, `Đã mua ${c.name}`);
}

export function equipCosmetic(s: GameState, id: string): Result {
  const c = getCosmetic(id);
  if (!c) return fail('Vật phẩm không tồn tại.');
  if (!s.cosmetics.owned.includes(id)) return fail('Bạn chưa sở hữu vật phẩm này.');
  return ok({ ...s, cosmetics: { ...s.cosmetics, equipped: { ...s.cosmetics.equipped, [c.kind]: id } } }, `Đã mặc ${c.name}`);
}

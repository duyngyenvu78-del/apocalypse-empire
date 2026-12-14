import { fail, ok, type Result } from '@/core/result';
import { addResources } from '@/core/stateUtils';
import type { GameState } from '@/core/types';
import { getAllianceItem } from '@/data/allianceShop';
import { getCosmetic } from '@/data/cosmetics';
import { RESOURCES } from '@/data/resources';
import { weekKeyOf } from './clock';

/** Điểm đóng góp còn có thể tiêu (tổng đã kiếm − đã tiêu). */
export const spendablePoints = (s: GameState): number => Math.max(0, s.world.contrib - s.allianceShop.spent);

/** Lượt đã mua trong tuần hiện tại (sang tuần mới mà chưa kịp reset thì coi là 0). */
export const boughtThisWeek = (s: GameState, itemId: string, now = Date.now()): number =>
  s.allianceShop.weekKey === weekKeyOf(now) ? s.allianceShop.bought[itemId] ?? 0 : 0;

export function buyAllianceItem(s: GameState, itemId: string, now = Date.now()): Result {
  const item = getAllianceItem(itemId);
  if (!item) return fail('Vật phẩm không tồn tại.');
  if (boughtThisWeek(s, itemId, now) >= item.weeklyLimit) return fail('Đã hết lượt mua tuần này.');
  if (spendablePoints(s) < item.cost) return fail('Không đủ Điểm đóng góp liên minh.');
  const r = item.reward;
  let next: GameState = s;
  if (r.kind === 'resource') {
    next = { ...s, resources: addResources(s.resources, { [r.id]: r.amount }) };
  } else {
    if (s.cosmetics.owned.includes(r.id)) return fail('Bạn đã sở hữu vật phẩm này rồi.');
    next = { ...s, cosmetics: { ...s.cosmetics, owned: [...s.cosmetics.owned, r.id] } };
  }
  const week = weekKeyOf(now);
  const bought = s.allianceShop.weekKey === week ? s.allianceShop.bought : {};
  const shop = { weekKey: week, spent: s.allianceShop.spent + item.cost, bought: { ...bought, [itemId]: (bought[itemId] ?? 0) + 1 } };
  const what = r.kind === 'resource' ? `+${r.amount} ${RESOURCES[r.id].name}` : getCosmetic(r.id)?.name ?? item.name;
  return ok({ ...next, allianceShop: shop }, `🏴 Đã mua ${item.name} (${what})`);
}

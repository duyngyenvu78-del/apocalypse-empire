import { CHESTS, TIER_ORDER, type ChestId, type QuestReward } from '@/core/balance';
import { weightedPick, type Rng } from '@/core/rng';
import { addResources, addWeapon } from '@/core/stateUtils';
import type { GameState, ResourceId, WeaponTier } from '@/core/types';
import { GEAR_INFO, WEAPONS } from '@/data/weapons';

/** Một món rơi ra từ rương / phần thưởng (để UI hiện hiệu ứng mở rương). */
export interface Drop { kind: 'weapon' | 'res' | 'gold' | 'gems'; id: string; n: number; tier?: WeaponTier }
export interface Reveal { chest: ChestId | null; title: string; drops: Drop[]; pity?: { have: number; every: number; hit: boolean } }

const tierIdx = (t: WeaponTier): number => TIER_ORDER.indexOf(t);

/** Tỉ lệ % rơi từng bậc (để xem trước). */
export function chestOdds(id: ChestId): { tier: WeaponTier; pct: number }[] {
  const def = CHESTS[id];
  const total = Object.values(def.tiers).reduce((a, b) => a + (b ?? 0), 0);
  return TIER_ORDER.filter((t) => (def.tiers[t] ?? 0) > 0).map((t) => ({ tier: t, pct: ((def.tiers[t] ?? 0) / total) * 100 }));
}

/** Số lần mở còn lại tới khi chắc chắn ra bậc bảo hiểm (1 = lần mở kế tiếp). */
export const pityLeft = (s: GameState, id: ChestId): number => {
  const g = CHESTS[id].guarantee;
  return g ? Math.max(1, g.every - (s.shop.pity[id] ?? 0)) : 0;
};

/** Mở một rương: chọn bậc theo trọng số, áp bảo hiểm, cộng đồ + quà kèm theo. */
export function openChest(s: GameState, id: ChestId, rng: Rng = Math.random): { state: GameState; drops: Drop[]; hitPity: boolean } {
  const def = CHESTS[id];
  const tiers = TIER_ORDER.filter((t) => (def.tiers[t] ?? 0) > 0);
  let tier = weightedPick(rng, tiers, (t) => def.tiers[t] ?? 0);
  const g = def.guarantee, have = s.shop.pity[id] ?? 0;
  let hitPity = false;
  if (g && tierIdx(tier) < tierIdx(g.tier) && have + 1 >= g.every) {
    const hi = tiers.filter((t) => tierIdx(t) >= tierIdx(g.tier));
    tier = weightedPick(rng, hi, (t) => def.tiers[t] ?? 0);
    hitPity = true;
  }
  const pool = WEAPONS.filter((w) => w.tier === tier && w.slot !== 'consumable' && (def.heavyOnly ? !!GEAR_INFO[w.tpl]?.heavy : true));
  const w = pool[Math.floor(rng() * pool.length)]!;
  const drops: Drop[] = [{ kind: 'weapon', id: w.id, n: 1, tier }];
  let next: GameState = { ...s, weapons: addWeapon(s.weapons, w.id) };
  if (def.bonus.gold) { next = { ...next, gold: next.gold + def.bonus.gold }; drops.push({ kind: 'gold', id: 'gold', n: def.bonus.gold }); }
  next = { ...next, resources: addResources(next.resources, def.bonus.resources) };
  for (const [rid, n] of Object.entries(def.bonus.resources)) drops.push({ kind: 'res', id: rid, n: n ?? 0 });
  const got = g ? tierIdx(tier) >= tierIdx(g.tier) : false;
  next = { ...next, shop: { ...next.shop, pity: { ...next.shop.pity, [id]: got ? 0 : have + 1 } } };
  return { state: next, drops, hitPity: hitPity || got };
}

/** Trao một phần thưởng (nhiệm vụ/mốc/thành tựu). Rương được mở ngay. */
export function grantReward(s: GameState, r: QuestReward, rng: Rng = Math.random): { state: GameState; drops: Drop[] } {
  const drops: Drop[] = [];
  let next: GameState = { ...s, gold: s.gold + (r.gold ?? 0), gems: s.gems + (r.gems ?? 0) };
  if (r.gold) drops.push({ kind: 'gold', id: 'gold', n: r.gold });
  if (r.gems) drops.push({ kind: 'gems', id: 'gems', n: r.gems });
  if (r.resources) {
    next = { ...next, resources: addResources(next.resources, r.resources) };
    for (const [id, n] of Object.entries(r.resources)) drops.push({ kind: 'res', id: id as ResourceId, n: n ?? 0 });
  }
  if (r.chest) {
    const o = openChest(next, r.chest, rng);
    next = o.state;
    drops.push(...o.drops);
  }
  return { state: next, drops };
}

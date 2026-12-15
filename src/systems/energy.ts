import { BALANCE, ENERGY_SHOP, gemPriceOf, houseEnergyOf, maxHpOf } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import type { GameState } from '@/core/types';
import { adsUsedToday, dayKeyOf } from './clock';

export type EnergyHow = 'ad' | 'gold' | 'gems';

/**
 * Hồi năng lượng theo ĐỒNG HỒ THẬT (kể cả khi thoát game). `energyAt` tiến theo bội số regenSec nên phần dư không mất.
 * Đồng hồ chạy lùi: không hồi thêm, chỉ kéo mốc về hiện tại. Chỉ hồi tới BALANCE.energy.max (mua mới được vượt, tới ENERGY_SHOP.cap).
 */
/** Mốc (ms) giữa 2 lần hồi: regenSec chia cho hệ số "tốc độ hồi năng lượng" của Nhà ở. */
export const regenStepMs = (s: GameState): number => Math.max(1000, Math.round((BALANCE.energy.regenSec * 1000) / (1 + houseEnergyOf(s.houseLv ?? 1))));

/** Mức "đầy" của năng lượng (tự hồi tới đây). Trần mua cao hơn: ENERGY_SHOP.cap. */
export const energyFullLevel = (): number => BALANCE.energy.max;

export function settleEnergy(s: GameState, now = Date.now()): GameState {
  const E = BALANCE.energy, step = regenStepMs(s);
  if (s.energy >= E.max) return s.energyAt === now ? s : { ...s, energyAt: now };
  if (now < s.energyAt) return { ...s, energyAt: now };
  const n = Math.floor((now - s.energyAt) / step);
  if (n <= 0) return s;
  const energy = Math.min(E.max, s.energy + n);
  return { ...s, energy, energyAt: energy >= E.max ? now : s.energyAt + n * step };
}

/** Số giây tới điểm hồi kế tiếp (null nếu đã đầy mức tự hồi). */
export function secToNextEnergy(s: GameState, now = Date.now()): number | null {
  if (s.energy >= BALANCE.energy.max) return null;
  return Math.max(0, Math.ceil((s.energyAt + regenStepMs(s) - now) / 1000));
}

const todayShop = (s: GameState, now: number): GameState['energyShop'] =>
  s.energyShop?.date === dayKeyOf(now) ? s.energyShop : { ...s.energyShop, adReadyAt: s.energyShop?.adReadyAt ?? 0, date: dayKeyOf(now), gold: 0, gems: 0, heal: 0 };

export interface EnergyShopInfo {
  atCap: boolean;
  ad: { left: number; waitMs: number; amount: number };
  gold: { left: number; price: number; amount: number };
  gems: { left: number; amount: number; price: number };
  heal: { left: number; price: number };
}
export function energyShopInfo(s: GameState, now = Date.now()): EnergyShopInfo {
  const t = todayShop(s, now), A = ENERGY_SHOP.ad, G = ENERGY_SHOP.gold, M = ENERGY_SHOP.gems, H = ENERGY_SHOP.heal, healUsed = t.heal ?? 0;
  return {
    atCap: s.energy >= ENERGY_SHOP.cap,
    // waitMs bị chặn bởi hồi chiêu để chỉnh đồng hồ lùi không làm chờ vô hạn.
    ad: { left: Math.max(0, A.dailyLimit - (adsUsedToday(s, now).energy ?? 0)), waitMs: Math.min(A.cooldownMs, Math.max(0, t.adReadyAt - now)), amount: A.amount },
    gold: { left: Math.max(0, G.dailyLimit - t.gold), price: G.base + G.step * t.gold, amount: G.amount },
    gems: { left: Math.max(0, M.dailyLimit - t.gems), amount: M.amount, price: gemPriceOf(M.price + M.step * t.gems) },
    heal: { left: Math.max(0, H.dailyLimit - healUsed), price: gemPriceOf(H.price + H.step * healUsed) },
  };
}

/** Kiểm tra trước khi chiếu quảng cáo (tránh bắt xem rồi không nhận được). */
export const energyAdError = (s: GameState, now = Date.now()): string | null => {
  const i = energyShopInfo(s, now);
  if (i.atCap) return `Năng lượng đã đạt trần ${ENERGY_SHOP.cap}.`;
  if (i.ad.left <= 0) return 'Hết lượt xem quảng cáo năng lượng hôm nay.';
  if (i.ad.waitMs > 0) return 'Quảng cáo đang hồi, hãy chờ thêm.';
  return null;
};

/** Mua/nhận năng lượng. Với 'ad': gọi SAU khi xem xong quảng cáo. Không bao giờ vượt trần. */
export function buyEnergy(s: GameState, how: EnergyHow, now = Date.now()): Result {
  const i = energyShopInfo(s, now), t = todayShop(s, now);
  if (i.atCap) return fail(`Năng lượng đã đạt trần ${ENERGY_SHOP.cap}.`);
  const add = (n: number) => Math.min(n, ENERGY_SHOP.cap - s.energy);
  if (how === 'ad') {
    const err = energyAdError(s, now);
    if (err) return fail(err);
    const used = adsUsedToday(s, now), n = add(i.ad.amount);
    return ok({ ...s, energy: s.energy + n, adsDate: dayKeyOf(now), adsToday: { ...used, energy: (used.energy ?? 0) + 1 }, energyShop: { ...t, adReadyAt: now + ENERGY_SHOP.ad.cooldownMs } }, `+${n} ⚡`);
  }
  if (how === 'gold') {
    if (i.gold.left <= 0) return fail('Hết lượt mua năng lượng bằng vàng hôm nay.');
    if (s.gold < i.gold.price) return fail('Không đủ vàng.');
    const n = add(i.gold.amount);
    return ok({ ...s, gold: s.gold - i.gold.price, energy: s.energy + n, energyShop: { ...t, gold: t.gold + 1 } }, `+${n} ⚡ (−${i.gold.price} 🪙)`);
  }
  if (i.gems.left <= 0) return fail('Hết lượt mua năng lượng bằng kim cương hôm nay.');
  const price = i.gems.price;
  if (s.gems < price) return fail('Không đủ Kim cương.');
  const n = add(i.gems.amount);
  return ok({ ...s, gems: s.gems - price, energy: s.energy + n, energyShop: { ...t, gems: t.gems + 1 } }, `+${n} ⚡ (−${price} 💎)`);
}

/**
 * "Hồi đầy năng lượng" / "Hồi đầy máu" bằng kim cương (cửa hàng Kim cương). CÙNG đường mua với buyEnergy('gems'):
 * giới hạn lượt/ngày (reset 00:00 giờ VN) + giá tăng dần, định nghĩa trong ENERGY_SHOP.
 */
export function buyGemRestore(s: GameState, kind: 'energy' | 'heal', now = Date.now()): Result {
  const i = energyShopInfo(s, now), t = todayShop(s, now);
  if (kind === 'energy') {
    const full = energyFullLevel();
    if (s.energy >= full) return fail('Năng lượng đã đầy.');
    if (i.gems.left <= 0) return fail('Hết lượt mua năng lượng bằng kim cương hôm nay.');
    if (s.gems < i.gems.price) return fail('Không đủ Kim cương.');
    return ok({ ...s, gems: s.gems - i.gems.price, energy: full, energyShop: { ...t, gems: t.gems + 1 } }, `Hồi đầy năng lượng (−${i.gems.price} 💎)`);
  }
  if (s.hp >= maxHpOf(s.day)) return fail('Máu đã đầy.');
  if (i.heal.left <= 0) return fail('Hết lượt hồi máu bằng kim cương hôm nay.');
  if (s.gems < i.heal.price) return fail('Không đủ Kim cương.');
  return ok({ ...s, gems: s.gems - i.heal.price, hp: maxHpOf(s.day), energyShop: { ...t, heal: (t.heal ?? 0) + 1 } }, `Hồi đầy máu (−${i.heal.price} 💎)`);
}

/** Giá kim cương hiện tại của một món cửa hàng (món hồi năng lượng/máu tăng dần theo lượt đã mua hôm nay). */
export function gemOfferPrice(s: GameState, offer: { price: number; reward: { kind: string } }, now = Date.now()): number {
  const i = energyShopInfo(s, now);
  return offer.reward.kind === 'energy' ? i.gems.price : offer.reward.kind === 'fullHeal' ? i.heal.price : offer.price;
}

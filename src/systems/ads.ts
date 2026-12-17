import { AD_GEM_REWARD, FRAGMENT_DROP, FRAGMENTS, TIERS, rewardScale } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { weightedPick, type Rng } from '@/core/rng';
import { addResources, addWeapon } from '@/core/stateUtils';
import type { AdPlacement, GameState } from '@/core/types';
import { maxHpOf } from '@/core/balance';
import { AD_DEFS, CHEST_TIER_WEIGHTS, CRITICAL_HP_PCT, FREE_CHEST, FREE_CHEST_KEYS } from '@/data/shop';
import { DEFAULT_FREE_CHEST } from '@/core/stateUtils';
import { WEAPONS } from '@/data/weapons';

import { adsUsedToday, dayKeyOf } from './clock';

const todayKey = (now?: number): string => dayKeyOf(now); // lazy: tránh TDZ do import vòng clock ↔ ads

export const CHEST_AD_DURATION_SEC = 5;

/** Trạng thái Rương sinh tồn: lượt còn lại hôm nay và thời gian chờ (ms). */
export function chestStatus(s: GameState, now = Date.now()): { left: number; waitMs: number } {
  const c = s.freeChest ?? DEFAULT_FREE_CHEST;
  const count = c.date === todayKey(now) ? c.count : 0;
  return { left: Math.max(0, FREE_CHEST.dailyLimit - count), waitMs: Math.max(0, c.readyAt - now) };
}

export const isCritical = (s: GameState): boolean => s.hp <= maxHpOf(s.day) * CRITICAL_HP_PCT;

export const adGoldReward = (day: number): number => Math.round((100 * rewardScale(day)) / 10) * 10;

export function adsLeft(s: GameState, placement: AdPlacement): number {
  const limit = AD_DEFS[placement].dailyLimit;
  return limit === undefined ? Infinity : Math.max(0, limit - (adsUsedToday(s)[placement] ?? 0));
}

/** Ghi 1 lượt quảng cáo vào bộ đếm ngày (cho các thưởng áp dụng ngoài applyAdReward: doubleLoot, doubleRest). */
export function countAd(s: GameState, placement: AdPlacement, now = Date.now()): GameState {
  const used = adsUsedToday(s, now);
  return { ...s, adsToday: { ...used, [placement]: (used[placement] ?? 0) + 1 }, adsDate: todayKey(now) };
}

/** Nhận thưởng sau khi người chơi xem xong quảng cáo (không gồm doubleLoot – xem expedition.doubleReward). */
export function applyAdReward(s: GameState, placement: Exclude<AdPlacement, 'doubleLoot' | 'doubleRest' | 'speedUp' | 'energy' | 'idleDouble' | 'crateDouble' | 'expDouble'>, rng: Rng = Math.random, now = Date.now()): Result {
  if (adsLeft(s, placement) <= 0) return fail('Hết lượt xem hôm nay. Quay lại vào ngày mai!');
  if (placement === 'heal' && !isCritical(s)) return fail('Chỉ dùng được khi máu nguy kịch.');
  if (placement === 'chest') {
    const { left, waitMs } = chestStatus(s, now);
    if (left <= 0) return fail('Hết lượt mở rương hôm nay.');
    if (waitMs > 0) return fail('Rương đang hồi, hãy chờ thêm.');
  }
  const prevAds = adsUsedToday(s, now);
  const used = { ...prevAds, [placement]: (prevAds[placement] ?? 0) + 1 };
  const base: GameState = { ...s, adsToday: used, adsDate: todayKey(now) };

  switch (placement) {
    case 'gold': {
      const g = adGoldReward(s.day);
      return ok({ ...base, gold: base.gold + g }, `+${g} 🪙`);
    }
    case 'gems':
      return ok({ ...base, gems: base.gems + AD_GEM_REWARD }, `+${AD_GEM_REWARD} 💎`);
    case 'heal':
      // Đang trong chuyến đi: hồi 50%; ở căn cứ: hồi đầy.
      return s.run
        ? ok({ ...base, hp: Math.min(maxHpOf(base.day), base.hp + Math.round(maxHpOf(base.day) * 0.5)) }, '❤️ Hồi 50% máu')
        : ok({ ...base, hp: maxHpOf(base.day) }, '❤️ Hồi đầy máu');
    case 'chest': {
      const tier = weightedPick(rng, Object.keys(CHEST_TIER_WEIGHTS) as (keyof typeof CHEST_TIER_WEIGHTS)[], (t) => CHEST_TIER_WEIGHTS[t]);
      const pool = WEAPONS.filter((w) => w.tier === tier);
      const w = pool[Math.floor(rng() * pool.length)];
      const prev = s.freeChest ?? DEFAULT_FREE_CHEST;
      const date = todayKey(now);
      const freeChest = { date, count: (prev.date === date ? prev.count : 0) + 1, readyAt: now + FREE_CHEST.cooldownMs };
      return ok(
        { ...base, freeChest, shop: { ...base.shop, keys: base.shop.keys + FREE_CHEST_KEYS }, weapons: addWeapon(base.weapons, w.id), resources: addResources(base.resources, { ammo: 5, medicine: 1, [FRAGMENTS.advanced!.resource]: FRAGMENT_DROP.chestEpic }) },
        `🎁 ${w.name} (${TIERS[tier].label}) + 5 đạn + 1 thuốc + 🟣${FRAGMENT_DROP.chestEpic} + 🗝️${FREE_CHEST_KEYS}`,
      );
    }
  }
}

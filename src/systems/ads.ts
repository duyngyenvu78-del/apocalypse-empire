import { rewardScale } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { weightedPick, type Rng } from '@/core/rng';
import { addResources, addWeapon } from '@/core/stateUtils';
import type { AdPlacement, GameState } from '@/core/types';
import { maxHpOf } from '@/core/balance';
import { AD_DEFS, CHEST_TIER_WEIGHTS } from '@/data/shop';
import { WEAPONS } from '@/data/weapons';

export const adGoldReward = (day: number): number => Math.round((100 * rewardScale(day)) / 10) * 10;

export function adsLeft(s: GameState, placement: AdPlacement): number {
  const limit = AD_DEFS[placement].dailyLimit;
  return limit === undefined ? Infinity : Math.max(0, limit - (s.adsToday[placement] ?? 0));
}

/** Nhận thưởng sau khi người chơi xem xong quảng cáo (không gồm doubleLoot – xem expedition.doubleReward). */
export function applyAdReward(s: GameState, placement: Exclude<AdPlacement, 'doubleLoot'>, rng: Rng = Math.random): Result {
  if (adsLeft(s, placement) <= 0) return fail('Hết lượt xem hôm nay. Quay lại vào ngày mai!');
  const used = { ...s.adsToday, [placement]: (s.adsToday[placement] ?? 0) + 1 };
  const base: GameState = { ...s, adsToday: used };

  switch (placement) {
    case 'gold': {
      const g = adGoldReward(s.day);
      return ok({ ...base, gold: base.gold + g }, `+${g} 🪙`);
    }
    case 'gems':
      return ok({ ...base, gems: base.gems + 3 }, '+3 💎');
    case 'energy':
      return ok({ ...base, energy: base.energy + 1 }, '+1 ⚡');
    case 'heal':
      return ok({ ...base, hp: maxHpOf(base.day) }, '❤️ Hồi đầy máu');
    case 'chest': {
      const tier = weightedPick(rng, Object.keys(CHEST_TIER_WEIGHTS) as (keyof typeof CHEST_TIER_WEIGHTS)[], (t) => CHEST_TIER_WEIGHTS[t]);
      const pool = WEAPONS.filter((w) => w.tier === tier);
      const w = pool[Math.floor(rng() * pool.length)];
      return ok(
        { ...base, weapons: addWeapon(base.weapons, w.id), resources: addResources(base.resources, { ammo: 5, medicine: 1 }) },
        `🎁 ${w.name} (${tier === 'rare' ? 'Hiếm' : tier}) + 5 đạn + 1 thuốc`,
      );
    }
  }
}

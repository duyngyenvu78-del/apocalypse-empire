import { BALANCE, FRAGMENTS, TIER_ORDER, TIERS, gemPriceOf, ENERGY_SHOP, IDLE } from '@/core/balance';
import type { AdPlacement, Resources, WeaponTier } from '@/core/types';
import { RESOURCES } from './resources';
import { WEAPONS, gearBrief } from './weapons';

export type ShopReward =
  | { kind: 'resources'; items: Partial<Resources> }
  | { kind: 'weapon'; weaponId: string }
  | { kind: 'gold'; amount: number }
  | { kind: 'energy'; amount: number }
  | { kind: 'fullHeal' };

export interface ShopOffer {
  id: string;
  name: string;
  icon: string;
  desc: string;
  currency: 'gold' | 'gems';
  price: number;
  reward: ShopReward;
}

const bundle = (id: keyof Resources, amount: number): ShopOffer => ({
  id: `buy_${id}_${amount}`,
  name: `${RESOURCES[id].name} ×${amount}`,
  icon: RESOURCES[id].icon,
  desc: 'Mua nhu yếu phẩm',
  currency: 'gold',
  price: Math.round(RESOURCES[id].value * BALANCE.buyMult * amount),
  reward: { kind: 'resources', items: { [id]: amount } },
});

/** Hàng bán bằng Vàng: nhu yếu phẩm + trang bị bậc Thường/Hiếm (bậc cao hơn: cày hoặc Kim cương). */
export const GOLD_OFFERS: ShopOffer[] = [
  bundle('food', 5),
  bundle('medicine', 2),
  bundle('ammo', 10),
  bundle('scrap', 10),
  ...WEAPONS.filter((w) => w.tier === 'basic' || w.tier === 'intermediate').map<ShopOffer>((w) => ({
    id: `buy_${w.id}`,
    name: w.name,
    icon: w.icon,
    desc: gearBrief(w),
    currency: 'gold',
    price: w.goldPrice,
    reward: { kind: 'weapon', weaponId: w.id },
  })),
];

/** Hàng bán bằng Kim cương: trang bị Sử thi/Huyền thoại (đường tắt) + tiện ích. Thần thoại không bán. */
export const GEM_OFFERS: ShopOffer[] = [
  { id: 'gem_energy', name: 'Hồi đầy thể lực', icon: '⚡', desc: 'Về đủ thể lực của ngày', currency: 'gems', price: gemPriceOf(4), reward: { kind: 'energy', amount: 99 } },
  { id: 'gem_heal', name: 'Hồi đầy máu', icon: '❤️', desc: 'Hồi 100% HP', currency: 'gems', price: gemPriceOf(2), reward: { kind: 'fullHeal' } },
  { id: 'gem_gold', name: 'Túi vàng', icon: '🪙', desc: '+450 Vàng', currency: 'gems', price: gemPriceOf(10), reward: { kind: 'gold', amount: 450 } },
  {
    id: 'gem_crate', name: 'Thùng tiếp tế', icon: '📦', desc: '10 thực phẩm, 3 thuốc, 20 đạn',
    currency: 'gems', price: gemPriceOf(8), reward: { kind: 'resources', items: { food: 10, medicine: 3, ammo: 20 } },
  },
  // Đường tắt cho người ngại cày: mảnh ghép (cũng nhận miễn phí từ bản đồ/nhiệm vụ/rương).
  ...(Object.values(FRAGMENTS) as NonNullable<(typeof FRAGMENTS)[WeaponTier]>[]).map<ShopOffer>((f) => ({
    id: `gem_${f.resource}`, name: `${RESOURCES[f.resource].name} ×${f.gemBundle}`, icon: RESOURCES[f.resource].icon,
    desc: 'Đường tắt – mảnh này cũng nhận miễn phí khi chơi',
    currency: 'gems' as const, price: gemPriceOf(f.gemPrice), reward: { kind: 'resources' as const, items: { [f.resource]: f.gemBundle } },
  })),
  ...WEAPONS.filter((w) => w.tier === 'advanced' || w.tier === 'rare').map<ShopOffer>((w) => ({
    id: `gem_${w.id}`,
    name: w.name,
    icon: w.icon,
    desc: gearBrief(w),
    currency: 'gems',
    price: w.gemPrice,
    reward: { kind: 'weapon', weaponId: w.id },
  })),
];

/** Quảng cáo xem để nhận thưởng (mô phỏng). */
export interface AdDef {
  id: AdPlacement;
  title: string;
  desc: string;
  icon: string;
  /** Giới hạn mỗi ngày sinh tồn; undefined = không giới hạn. */
  dailyLimit?: number;
}

export const AD_DEFS: Record<AdPlacement, AdDef> = {
  gold: { id: 'gold', title: 'Nhận Vàng', desc: 'Xem quảng cáo nhận Vàng (tăng theo ngày)', icon: '🪙', dailyLimit: 5 },
  gems: { id: 'gems', title: 'Nhận Kim cương', desc: '+3 💎', icon: '💎', dailyLimit: 3 },
  energy: { id: 'energy', title: 'Thêm thể lực', desc: `+${ENERGY_SHOP.ad.amount} ⚡ thể lực`, icon: '⚡', dailyLimit: ENERGY_SHOP.ad.dailyLimit },
  idleDouble: { id: 'idleDouble', title: 'Nhân đôi thu hoạch treo', desc: 'Nhân đôi thưởng khi vắng mặt', icon: '✨', dailyLimit: IDLE.doubleAdsPerDay },
  chest: { id: 'chest', title: 'Rương sinh tồn', desc: 'Ngẫu nhiên vũ khí hoặc vật phẩm', icon: '🎁' },
  heal: { id: 'heal', title: 'Băng bó khẩn cấp', desc: 'Hồi máu khi nguy kịch', icon: '❤️', dailyLimit: 3 },
  doubleLoot: { id: 'doubleLoot', title: 'Nhân đôi chiến lợi phẩm', desc: 'Nhân đôi thưởng chuyến đi', icon: '✨' },
  speedUp: { id: 'speedUp', title: 'Rút ngắn nâng cấp', desc: 'Giảm thời gian nâng cấp máy/công trình', icon: '⏩', dailyLimit: 6 },
  doubleRest: { id: 'doubleRest', title: 'Nhân đôi hồi phục', desc: 'Nhân đôi lượng máu hồi khi nghỉ đêm', icon: '✨' },
};

/** Rương sinh tồn miễn phí: thời gian hồi + giới hạn lượt/ngày (theo ngày thực). */
export const FREE_CHEST = { cooldownMs: 3 * 60 * 1000, dailyLimit: 5 } as const;
/** Máu dưới ngưỡng này (tỉ lệ) là nguy kịch, được xem quảng cáo hồi máu. */
export const CRITICAL_HP_PCT = 0.3;

/** Tỉ lệ rớt tier của Rương may mắn. */
export const CHEST_TIER_WEIGHTS = Object.fromEntries(TIER_ORDER.map((t) => [t, TIERS[t].chestWeight])) as Record<WeaponTier, number>;

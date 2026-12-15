import { AD_GEM_REWARD, AD_LIMITS, QUESTS, COSMETIC_PRICE, BALANCE, FRAGMENTS, TIER_ORDER, TIERS, GEAR, gemPriceOf, ENERGY_SHOP, IDLE } from '@/core/balance';
import type { AdPlacement, GearSlot, Resources, WeaponTier } from '@/core/types';
import { RESOURCES } from './resources';
import { WEAPONS, freeSourcesOf, gearBrief } from './weapons';
import { COSMETICS } from './cosmetics';
import { OUTFITS, outfitCost } from './characters';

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
  /** Chỉ với trang bị: bậc, ô và cấp người chơi tối thiểu để mua (dùng cho bộ lọc & khóa cấp). */
  gear?: { tier: WeaponTier; slot: GearSlot; minLevel: number };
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

/** Hàng bán bằng Vàng: nhu yếu phẩm (trang bị: xem GEAR_OFFERS). */
export const GOLD_OFFERS: ShopOffer[] = [
  bundle('food', 5),
  bundle('medicine', 2),
  bundle('ammo', 10),
  bundle('scrap', 10),
];

/** Hàng bán bằng Kim cương: tiện ích + mảnh ghép (trang bị: xem GEAR_OFFERS). */
export const GEM_OFFERS: ShopOffer[] = [
  // Hai món dưới đi chung đường mua với systems/energy.ts (giới hạn lượt/ngày + giá tăng dần); `price` chỉ là giá lượt đầu.
  { id: 'gem_energy', name: 'Hồi đầy năng lượng', icon: '⚡', desc: `Hồi tới mức đầy (${ENERGY_SHOP.cap}) · không giới hạn lượt, giá tăng dần mỗi lần mua trong ngày`, currency: 'gems', price: gemPriceOf(ENERGY_SHOP.gems.price), reward: { kind: 'energy', amount: ENERGY_SHOP.cap } },
  { id: 'gem_heal', name: 'Hồi đầy máu', icon: '❤️', desc: `Hồi 100% HP · giới hạn ${ENERGY_SHOP.heal.dailyLimit} lượt/ngày, giá tăng dần`, currency: 'gems', price: gemPriceOf(ENERGY_SHOP.heal.price), reward: { kind: 'fullHeal' } },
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
];

/**
 * Cửa hàng trang bị: MỌI món × 5 bậc. Bậc Thường/Hiếm bán bằng Vàng, bậc cao bán bằng Kim cương (đường tắt, món nào cũng cày miễn phí được).
 * Giá bậc k = giá mẫu × GEAR.shopPriceMult^k; có khóa cấp người chơi theo bậc (GEAR.shopMinLevel).
 */
export const GEAR_OFFERS: ShopOffer[] = WEAPONS.map<ShopOffer>((w) => {
  const gold = GEAR.shopGoldTiers.includes(w.tier);
  return {
    id: `${gold ? 'buy' : 'gem'}_${w.id}`, name: w.name, icon: w.icon, desc: gearBrief(w),
    currency: gold ? 'gold' : 'gems', price: gold ? w.shopGold : w.shopGems, reward: { kind: 'weapon', weaponId: w.id },
    gear: { tier: w.tier, slot: w.slot, minLevel: w.minLevel },
  };
});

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
  gems: { id: 'gems', title: 'Nhận Kim cương', desc: `+${AD_GEM_REWARD} 💎`, icon: '💎', dailyLimit: 3 },
  energy: { id: 'energy', title: 'Thêm năng lượng', desc: `+${ENERGY_SHOP.ad.amount} ⚡ năng lượng`, icon: '⚡', dailyLimit: ENERGY_SHOP.ad.dailyLimit },
  idleDouble: { id: 'idleDouble', title: 'Nhân đôi thu hoạch treo', desc: 'Nhân đôi thưởng khi vắng mặt', icon: '✨', dailyLimit: IDLE.doubleAdsPerDay },
  chest: { id: 'chest', title: 'Rương sinh tồn', desc: 'Ngẫu nhiên vũ khí hoặc vật phẩm', icon: '🎁', dailyLimit: AD_LIMITS.chest },
  heal: { id: 'heal', title: 'Băng bó khẩn cấp', desc: 'Hồi máu khi nguy kịch', icon: '❤️', dailyLimit: 3 },
  doubleLoot: { id: 'doubleLoot', title: 'Nhân đôi chiến lợi phẩm', desc: 'Nhân đôi thưởng chuyến đi', icon: '✨', dailyLimit: AD_LIMITS.doubleLoot },
  speedUp: { id: 'speedUp', title: 'Rút ngắn nâng cấp', desc: 'Giảm thời gian nâng cấp máy/công trình', icon: '⏩', dailyLimit: 6 },
  doubleRest: { id: 'doubleRest', title: 'Nhân đôi hồi phục', desc: 'Nhân đôi lượng máu hồi khi nghỉ đêm', icon: '✨', dailyLimit: AD_LIMITS.doubleRest },
};

/** Rương sinh tồn miễn phí: thời gian hồi + giới hạn lượt/ngày (theo ngày thực). */
export const FREE_CHEST = { cooldownMs: 3 * 60 * 1000, dailyLimit: AD_LIMITS.chest } as const;
/** Máu dưới ngưỡng này (tỉ lệ) là nguy kịch, được xem quảng cáo hồi máu. */
export const CRITICAL_HP_PCT = 0.3;

/** Tỉ lệ rớt tier của Rương may mắn. */
export const CHEST_TIER_WEIGHTS = Object.fromEntries(TIER_ORDER.map((t) => [t, TIERS[t].chestWeight])) as Record<WeaponTier, number>;

export interface GemAuditRow { id: string; name: string; gems: number; freeSources: string[]; /** Số ngày cày kim cương miễn phí cần để mua (null = không có nguồn). */ days: number | null; /** Đồ thẩm mỹ thuần túy: không cần nguồn miễn phí. */ cosmetic?: boolean }

/** Kim cương miễn phí kiếm được mỗi ngày: quảng cáo "Nhận Kim cương" + thưởng nhiệm vụ (tính theo cấu hình thật trong balance.ts). */
export const freeGemsPerDay = (): number =>
  (AD_DEFS.gems.dailyLimit ?? 0) * AD_GEM_REWARD + QUESTS.reduce((n, q) => n + (q.reward.gems ?? 0), 0);

/**
 * Kiểm tra lúc dev: liệt kê MỌI món bán bằng kim cương, nguồn miễn phí tương ứng và số ngày cày kim cương miễn phí để mua.
 * `warnings` = món không có nguồn miễn phí (vi phạm nguyên tắc "không có vật phẩm độc quyền").
 */
export function auditGemShop(): { rows: GemAuditRow[]; warnings: string[] } {
  const perDay = freeGemsPerDay();
  const fragTier = (rid: string) => TIER_ORDER.find((t) => FRAGMENTS[t]?.resource === rid);
  const rows: GemAuditRow[] = [];
  const add = (id: string, name: string, gems: number, freeSources: string[], cosmetic = false) =>
    rows.push({ id, name, gems, freeSources, cosmetic, days: freeSources.length && perDay > 0 ? Math.ceil(gems / perDay) : null });
  for (const o of [...GEM_OFFERS, ...GEAR_OFFERS.filter((x) => x.currency === 'gems')]) {
    const r = o.reward;
    let src: string[];
    if (r.kind === 'weapon') src = freeSourcesOf(WEAPONS.find((w) => w.id === r.weaponId)!.tier);
    else if (r.kind === 'energy') src = ['tự hồi theo thời gian', 'quảng cáo'];
    else if (r.kind === 'fullHeal') src = ['nghỉ đêm', 'thuốc', 'quảng cáo'];
    else if (r.kind === 'gold') src = ['quảng cáo Vàng', 'treo', 'bản đồ'];
    else {
      const t = Object.keys(r.items).map(fragTier).find(Boolean);
      src = t ? freeSourcesOf(t) : ['treo', 'bản đồ', 'mua bằng Vàng'];
    }
    add(o.id, o.name, o.price, src);
  }
  for (const o of OUTFITS) { const c = outfitCost(o.id); if (c.currency === 'gems') add(o.id, `${o.name} (thẩm mỹ)`, c.price, [], true); }
  for (const c of COSMETICS) if (c.id in COSMETIC_PRICE) add(c.id, `${c.name} (thẩm mỹ)`, gemPriceOf(COSMETIC_PRICE[c.id]), [], true);
  // Chỉ đồ CÓ CHỈ SỐ mới bị báo thiếu nguồn miễn phí (thẩm mỹ thì bán thuần túy).
  return { rows, warnings: rows.filter((r) => !r.cosmetic && r.freeSources.length === 0).map((r) => `${r.name} (${r.gems} 💎) không có nguồn miễn phí.`) };
}

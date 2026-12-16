import { CHESTS, RENAME_GEM_COST, type ChestId, AD_GEM_REWARD, AD_LIMITS, QUESTS, COSMETIC_PRICE, BALANCE, FRAGMENTS, TIER_ORDER, TIERS, GEAR, gemPriceOf, ENERGY_SHOP, IDLE, CAMP } from '@/core/balance';
import type { AdPlacement, GearSlot, Resources, WeaponTier } from '@/core/types';
import { RESOURCES } from './resources';
import { WEAPONS, freeSourcesOf, gearBrief } from './weapons';
import { COSMETICS } from './cosmetics';
import { OUTFITS, outfitCost } from './characters';

export type ShopReward =
  | { kind: 'resources'; items: Partial<Resources> }
  | { kind: 'weapon'; weaponId: string; count?: number }
  | { kind: 'gold'; amount: number }
  | { kind: 'energy'; amount: number }
  | { kind: 'fullHeal' }
  /** Mở rương ngay khi mua (có bảo hiểm). */
  | { kind: 'chest'; chest: ChestId; count?: number }
  /** Gói tổng hợp: vàng, vật phẩm, vé càn quét, giờ thẻ tăng tốc Treo, hồi đầy máu. */
  | {
      kind: 'bundle'; gold?: number; items?: Partial<Resources>; sweep?: number; boostH?: number; heal?: boolean;
      /** Sửa tường rào: tỉ lệ máu tối đa hồi lại cho mọi cạnh (0..1). */
      fence?: number;
      /** Rút ngắn công trình đang xây (phút). */
      buildCutMin?: number;
      /** Cộng năng lượng (tới trần ENERGY_SHOP.cap). */
      energy?: number;
      /** Chìa khóa mở Rương Quân Nhu. */
      keys?: number;
      /** Thẻ đổi tên: lần đổi tên kế tiếp miễn phí. */
      renameReset?: boolean;
    };

/** Nhãn nổi bật trên thẻ hàng. */
export interface ShopTag { text: string; tone: 'hot' | 'save' | 'limit' | 'new' }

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
  tag?: ShopTag;
  /** Giá gốc (gạch ngang) để hiện mức tiết kiệm. */
  was?: number;
  /** Trả bằng Chìa khóa thay vì tiền (price bỏ qua). */
  keyCost?: number;
  /** Giới hạn mua: mỗi ngày n lượt, hoặc một lần duy nhất. */
  limit?: { per: 'day' | 'once'; n: number };
}

const worth = (items: Partial<Resources>): number => Object.entries(items).reduce((a, [id, n]) => a + RESOURCES[id as keyof Resources].value * (n ?? 0), 0);
const bundle = (id: keyof Resources, amount: number): ShopOffer => ({
  id: `buy_${id}_${amount}`,
  name: `${RESOURCES[id].name} ×${amount}`,
  icon: RESOURCES[id].icon,
  desc: 'Mua nhu yếu phẩm',
  currency: 'gold',
  price: Math.round(RESOURCES[id].value * BALANCE.buyMult * amount),
  reward: { kind: 'resources', items: { [id]: amount } },
});

const pack = (id: string, name: string, icon: string, desc: string, items: Partial<Resources>, off = 1): ShopOffer => ({
  id, name, icon, desc, currency: 'gold', price: Math.round((worth(items) * BALANCE.buyMult * off) / 5) * 5, reward: { kind: 'resources', items },
});
const gearItem = (id: string, name: string, icon: string, desc: string, weaponId: string, count: number, price: number): ShopOffer => ({
  id, name, icon, desc, currency: 'gold', price, reward: { kind: 'weapon', weaponId, count },
});

/** Hàng bán bằng Vàng: nhu yếu phẩm, vật liệu xây dựng, đạn, sửa rào, vật tiêu hao (trang bị: xem GEAR_OFFERS). */
export const GOLD_OFFERS: ShopOffer[] = [
  bundle('food', 5),
  bundle('medicine', 2),
  bundle('ammo', 10),
  bundle('scrap', 10),
  pack('gold_wood', 'Gỗ Xây Dựng ×30', '🪵', 'Ván gỗ thông dùng cho nâng cấp & chế tạo', { wood: 30 }),
  pack('gold_stone', 'Đá & Bê Tông ×25', '🧱', 'Vật liệu gia cố công trình (+25 Phế liệu)', { scrap: 25 }, 0.95),
  pack('gold_steel', 'Sắt Thép ×50', '⚙️', 'Thép cuộn cho chế tạo & nâng cấp vũ khí (+50 Phế liệu)', { scrap: 50 }, 0.9),
  pack('gold_cloth', 'Vải Kỹ Thuật ×20', '🧵', 'Cuộn vải may giáp, băng gạc', { cloth: 20 }),
  pack('gold_elec', 'Linh Kiện Điện Tử ×10', '🔌', 'Mạch & pin cho máy móc (+10 Hóa chất)', { chemical: 10 }, 0.95),
  pack('gold_ammo_big', 'Hộp Đạn Cỡ Lớn ×60', '📦', 'Thùng đạn tiết kiệm 15% so với mua lẻ', { ammo: 60 }, 0.85),
  {
    id: 'gold_fence', name: 'Bộ Sửa Tường Rào', icon: '🔨', desc: 'Hàn vá hồi 50% máu tối đa cho mọi cạnh rào',
    currency: 'gold', price: 400, reward: { kind: 'bundle', fence: 0.5 },
  },
  gearItem('gold_bandage', 'Băng Gạc Chiến Thuật ×3', '🩹', 'Dùng khi đi: hồi máu ngay giữa trận', 'bandage_basic', 3, 120),
  gearItem('gold_grenade', 'Lựu Đạn Nổ ×3', '💣', 'Ném gây 26 sát thương lên một mục tiêu', 'grenade_basic', 3, 240),
  pack('gold_seed', 'Hạt Giống Cao Cấp ×1 túi', '🌱', 'Gieo là có lương thực & thảo dược (+20 Thực phẩm, +3 Thuốc)', { food: 20, medicine: 3 }, 0.9),
];

const chestOffer = (id: ChestId, count: number, base: number, tag: ShopTag, extra: Partial<ShopOffer> = {}): ShopOffer => ({
  id: `chest_${id}_${count}`, name: count > 1 ? `${CHESTS[id].name} ×${count}` : CHESTS[id].name, icon: CHESTS[id].icon,
  desc: count > 1 ? `Mở ${count} rương liền · tính cả bảo hiểm` : 'Có bảo hiểm: chắc chắn ra đồ hiếm sau số lần mở nhất định',
  currency: 'gems', price: gemPriceOf(base), reward: { kind: 'chest', chest: id, count }, tag, ...extra,
});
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
  { id: 'gem_build_30', name: 'Thẻ Tăng Tốc Xây Dựng 30 phút', icon: '⏩', desc: 'Rút ngắn 30 phút công trình đang xây', currency: 'gems', price: gemPriceOf(8), reward: { kind: 'bundle', buildCutMin: 30 } },
  { id: 'gem_build_180', name: 'Thẻ Tăng Tốc Xây Dựng 3 giờ', icon: '⏭️', desc: 'Rút ngắn 3 giờ công trình đang xây', currency: 'gems', price: gemPriceOf(20), was: gemPriceOf(48), reward: { kind: 'bundle', buildCutMin: 180 }, tag: { text: 'Tiết kiệm 58%', tone: 'save' } },
  { id: 'gem_mats_rare', name: 'Hộp Nguyên Liệu Hiếm', icon: '🎲', desc: '🧪 Hóa chất ×25 · ⛽ Nhiên liệu ×25 · 🧵 Vải ×30', currency: 'gems', price: gemPriceOf(14), reward: { kind: 'resources', items: { chemical: 25, fuel: 25, cloth: 30 } } },
  { id: 'gem_rename', name: 'Thẻ Đổi Tên', icon: '🪪', desc: 'Lần đổi tên kế tiếp miễn phí (rẻ hơn phí đổi tên thường)', currency: 'gems', price: gemPriceOf(Math.round(RENAME_GEM_COST * 0.7)), reward: { kind: 'bundle', renameReset: true } },
  { id: 'gem_keys_5', name: 'Chìa Khóa Quân Nhu ×5', icon: '🗝️', desc: 'Mở Rương Quân Nhu (mỗi rương 1 chìa)', currency: 'gems', price: gemPriceOf(10), reward: { kind: 'bundle', keys: 5 } },
  chestOffer('heavy', 1, 150, { text: '💥 Hạng nặng', tone: 'hot' }),
  { id: 'gem_base_pack', name: 'Gói Nâng Cấp Căn Cứ Nhanh', icon: '🏗️', desc: '2.000 Vàng · 🪵40 🔩40 🧵20 · rút ngắn 60 phút xây dựng', currency: 'gems', price: gemPriceOf(30), was: gemPriceOf(45), reward: { kind: 'bundle', gold: 2000, items: { wood: 40, scrap: 40, cloth: 20 }, buildCutMin: 60 }, tag: { text: 'Tiết kiệm 33%', tone: 'save' } },
  { id: 'gem_energy_pack', name: 'Gói Năng Lượng Siêu Cấp', icon: '🔋', desc: '+40 ⚡ Năng lượng · 💊 Thuốc ×5 · Hồi đầy máu', currency: 'gems', price: gemPriceOf(18), reward: { kind: 'bundle', energy: 40, heal: true, items: { medicine: 5 } }, limit: { per: 'day', n: 2 }, tag: { text: 'Giới hạn ngày', tone: 'limit' } },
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

const DAY_PACK_ITEMS: Partial<Resources> = { food: 12, medicine: 3, ammo: 25, scrap: 15, wood: 15 };
const NEWBIE_ITEMS: Partial<Resources> = { food: 20, medicine: 5, ammo: 40, fragEpic: 6 };

/**
 * Ưu đãi nổi bật (tab "Ưu đãi"): rương có bảo hiểm, gói tiếp tế, thẻ Treo, vé càn quét, mảnh nâng cấp, thuốc cao cấp.
 * Mọi món đều có nguồn miễn phí (rương/mảnh/vật tư rơi khi chơi); đây là đường tắt tiện lợi.
 */
export const FEATURED_OFFERS: ShopOffer[] = [
  chestOffer('epic', 1, 80, { text: '🔥 Hot', tone: 'hot' }),
  chestOffer('legend', 1, 220, { text: '👑 Huyền thoại', tone: 'hot' }),
  chestOffer('epic', 5, 360, { text: 'Tiết kiệm 10%', tone: 'save' }, { was: gemPriceOf(400) }),
  {
    id: 'pack_newbie', name: 'Gói Tiếp Tế Tân Thủ', icon: '🎒', desc: `3.000 Vàng · ${Object.entries(NEWBIE_ITEMS).map(([k, n]) => `${RESOURCES[k as keyof Resources].icon}${n}`).join(' ')} · 🎟️×2 · ⏱️ Thẻ Treo 2h`,
    currency: 'gems', price: gemPriceOf(25), was: gemPriceOf(50), reward: { kind: 'bundle', gold: 3000, items: NEWBIE_ITEMS, sweep: 2, boostH: 2 },
    tag: { text: 'Tiết kiệm 50%', tone: 'save' }, limit: { per: 'once', n: 1 },
  },
  {
    id: 'pack_day', name: 'Gói Sinh Tồn Ngày', icon: '🧰', desc: `Nhu yếu phẩm đủ dùng cả ngày: ${Object.entries(DAY_PACK_ITEMS).map(([k, n]) => `${RESOURCES[k as keyof Resources].icon}${n}`).join(' ')}`,
    currency: 'gold', price: Math.round(worth(DAY_PACK_ITEMS) * BALANCE.buyMult * 0.5), was: Math.round(worth(DAY_PACK_ITEMS) * BALANCE.buyMult), reward: { kind: 'bundle', items: DAY_PACK_ITEMS },
    tag: { text: 'Tiết kiệm 50% · Giới hạn ngày', tone: 'limit' }, limit: { per: 'day', n: 1 },
  },
  {
    id: 'boost_idle_4', name: 'Thẻ Tăng Tốc Treo ×2 (4 giờ)', icon: '⏱️', desc: 'Trong 4 giờ, thời gian Treo tích lũy nhân đôi',
    currency: 'gems', price: gemPriceOf(12), reward: { kind: 'bundle', boostH: 4 }, tag: { text: '🔥 Hot', tone: 'hot' },
  },
  {
    id: 'boost_idle_24', name: 'Thẻ Tăng Tốc Treo ×2 (24 giờ)', icon: '⏩', desc: 'Cả ngày Treo nhanh gấp đôi (cộng dồn với thẻ đang chạy)',
    currency: 'gems', price: gemPriceOf(48), was: gemPriceOf(72), reward: { kind: 'bundle', boostH: 24 }, tag: { text: 'Tiết kiệm 33%', tone: 'save' },
  },
  {
    id: 'sweep_3', name: 'Vé Càn Quét Công Trình ×3', icon: '🎟️', desc: 'Dọn nhanh công trình đã chinh phục: nhận vàng, vật liệu, tính vào nhiệm vụ',
    currency: 'gold', price: 900, reward: { kind: 'bundle', sweep: 3 }, tag: { text: 'Giới hạn ngày', tone: 'limit' }, limit: { per: 'day', n: 3 },
  },
  {
    id: 'sweep_10', name: 'Vé Càn Quét Công Trình ×10', icon: '🎫', desc: 'Gói vé lớn – rẻ hơn mua lẻ',
    currency: 'gems', price: gemPriceOf(30), was: gemPriceOf(45), reward: { kind: 'bundle', sweep: 10 }, tag: { text: 'Tiết kiệm 33%', tone: 'save' },
  },
  {
    id: 'shard_epic_10', name: 'Hộp Mảnh Nâng Cấp Sử Thi ×10', icon: '🟣', desc: 'Mảnh để nâng cấp / ráp vũ khí Sử thi',
    currency: 'gems', price: gemPriceOf(30), reward: { kind: 'resources', items: { fragEpic: 10 } },
  },
  {
    id: 'shard_legend_5', name: 'Hộp Mảnh Nâng Cấp Huyền Thoại ×5', icon: '🟡', desc: 'Mảnh để nâng cấp / ráp vũ khí Huyền thoại',
    currency: 'gems', price: gemPriceOf(60), reward: { kind: 'resources', items: { fragLegend: 5 } }, tag: { text: 'Mới', tone: 'new' },
  },
  {
    id: 'potion_pro', name: 'Thuốc Hồi Phục Cao Cấp', icon: '💉', desc: 'Hồi đầy máu ngay + 5 thuốc dự trữ',
    currency: 'gems', price: gemPriceOf(10), reward: { kind: 'bundle', heal: true, items: { medicine: 5 } }, limit: { per: 'day', n: 5 }, tag: { text: 'Giới hạn ngày', tone: 'limit' },
  },
];

/** Tab Rương: Rương Quân Nhu (Vàng hoặc Chìa khóa), Hạng Nặng & Thần Thoại (Kim cương, có bảo hiểm). Rương Sinh Tồn mở bằng quảng cáo (AD_DEFS.chest). */
export const CHEST_SHOP = {
  supplyGold: chestOffer('supply', 1, 0, { text: 'Vàng', tone: 'limit' }, { id: 'chest_supply_gold', currency: 'gold', price: 900, desc: 'Mở bằng Vàng · bảo hiểm Sử thi sau 6 lần' }),
  supplyKey: chestOffer('supply', 1, 0, { text: 'Chìa khóa', tone: 'new' }, { id: 'chest_supply_key', currency: 'gold', price: 0, keyCost: 1, desc: 'Mở bằng 1 Chìa khóa 🗝️' }),
  heavy: chestOffer('heavy', 1, 150, { text: '💥 Hạng nặng', tone: 'hot' }, { id: 'chest_heavy_1', desc: 'Chắc chắn là súng hạng nặng (AR · Sniper · HMG · RPG · Plasma)' }),
  heavy5: chestOffer('heavy', 5, 675, { text: 'Tiết kiệm 10%', tone: 'save' }, { id: 'chest_heavy_5', was: gemPriceOf(750) }),
  mythic: chestOffer('mythic', 1, 420, { text: '🔱 Thần thoại', tone: 'hot' }, { id: 'chest_mythic_1', desc: 'Huyền thoại trở lên · bảo hiểm Thần thoại sau 10 lần' }),
  mythic5: chestOffer('mythic', 5, 1890, { text: 'Tiết kiệm 10%', tone: 'save' }, { id: 'chest_mythic_5', was: gemPriceOf(2100) }),
} as const;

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
  crateDouble: { id: 'crateDouble', title: 'Nhân đôi hộp tiếp tế', desc: 'Nhân đôi thưởng hộp tiếp tế', icon: '📦', dailyLimit: CAMP.crate.doubleAdsPerDay },
  expDouble: { id: 'expDouble', title: 'Nhân đôi rương thám hiểm', desc: 'Nhân đôi chiến lợi phẩm thám hiểm', icon: '🧭', dailyLimit: CAMP.exp.doubleAdsPerDay },
  chest: { id: 'chest', title: 'Rương sinh tồn', desc: 'Ngẫu nhiên vũ khí hoặc vật phẩm', icon: '🎁', dailyLimit: AD_LIMITS.chest },
  heal: { id: 'heal', title: 'Băng bó khẩn cấp', desc: 'Hồi máu khi nguy kịch', icon: '❤️', dailyLimit: 3 },
  doubleLoot: { id: 'doubleLoot', title: 'Nhân đôi chiến lợi phẩm', desc: 'Nhân đôi thưởng chuyến đi', icon: '✨', dailyLimit: AD_LIMITS.doubleLoot },
  speedUp: { id: 'speedUp', title: 'Rút ngắn nâng cấp', desc: 'Giảm thời gian nâng cấp máy/công trình', icon: '⏩', dailyLimit: 6 },
  doubleRest: { id: 'doubleRest', title: 'Nhân đôi hồi phục', desc: 'Nhân đôi lượng máu hồi khi nghỉ đêm', icon: '✨', dailyLimit: AD_LIMITS.doubleRest },
};

/** Rương sinh tồn miễn phí: thời gian hồi + giới hạn lượt/ngày (theo ngày thực). */
export const FREE_CHEST = { cooldownMs: 3 * 60 * 1000, dailyLimit: AD_LIMITS.chest } as const;
/** Mỗi lượt mở Rương Sinh Tồn (quảng cáo) tặng thêm chìa khóa. */
export const FREE_CHEST_KEYS = 1;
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
    else if (r.kind === 'chest' || r.kind === 'bundle') src = ['nhiệm vụ', 'treo', 'bản đồ'];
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

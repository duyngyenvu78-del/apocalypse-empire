import { BALANCE, FRAGMENTS, QUESTS, TIERS, TIER_ORDER } from '@/core/balance';
import type { WeaponDef, WeaponTier, WeaponType } from '@/core/types';

/**
 * Vũ khí được SINH TỰ ĐỘNG từ (loại × cấp) để đảm bảo cân bằng:
 *   atk  = atkGốc(loại) × hệSốCấp
 *   giá  = atk × goldPerAtk × hệSốLoại × phụPhíCấp
 * Muốn chỉnh cân bằng: sửa các bảng bên dưới, không cần sửa từng món.
 */

export const WEAPON_TYPES: WeaponType[] = ['knife', 'club', 'sword', 'gun'];
export const WEAPON_TIERS: WeaponTier[] = TIER_ORDER;

export const TIER_INFO: Record<WeaponTier, { label: string; color: string }> = TIERS;

export const TYPE_INFO: Record<WeaponType, { label: string; icon: string; trait: string }> = {
  knife: { label: 'Dao', icon: '🔪', trait: 'Chí mạng cao' },
  club: { label: 'Gậy', icon: '🏏', trait: 'Có thể choáng quái' },
  sword: { label: 'Kiếm', icon: '🗡️', trait: 'Sát thương cao, xuyên giáp nhẹ' },
  gun: { label: 'Súng', icon: '🔫', trait: 'Xuyên giáp mạnh, tốn đạn' },
};

const TYPE_BASE: Record<WeaponType, { atk: number; crit: number; stun: number; pierce: number; priceMult: number }> = {
  knife: { atk: 8, crit: 0.25, stun: 0, pierce: 0, priceMult: 1.0 },
  club: { atk: 10, crit: 0.08, stun: 0.15, pierce: 0, priceMult: 1.0 },
  sword: { atk: 13, crit: 0.12, stun: 0, pierce: 0.1, priceMult: 1.15 },
  gun: { atk: 18, crit: 0.1, stun: 0, pierce: 0.4, priceMult: 1.1 },
};

// Thứ tự: Thường, Hiếm, Sử thi, Huyền thoại
const NAMES: Record<WeaponType, [string, string, string, string]> = {
  knife: ['Dao Gỉ', 'Dao Quân Dụng', 'Dao Chiến Thuật', 'Huyết Nguyệt Đao'],
  club: ['Gậy Gỗ', 'Gậy Bóng Chày Đinh', 'Gậy Sắt Gia Cố', 'Lôi Chùy'],
  sword: ['Kiếm Sắt Cũ', 'Kiếm Thép', 'Katana Chiến Đấu', 'Thiên Hỏa Kiếm'],
  gun: ['Súng Ngắn Cũ', 'Súng Lục', 'Súng Trường', 'Kẻ Hủy Diệt'],
};

const roundTo5 = (n: number): number => Math.round(n / 5) * 5;

function build(type: WeaponType, tier: WeaponTier, i: number): WeaponDef {
  const b = TYPE_BASE[type];
  const t = TIERS[tier];
  const atk = Math.round(b.atk * t.atkMult);
  const goldPrice = roundTo5(atk * BALANCE.goldPerAtk * b.priceMult * t.pricePremium);
  return {
    id: `${type}_${tier}`,
    type,
    tier,
    name: NAMES[type][i],
    icon: TYPE_INFO[type].icon,
    atk,
    critRate: +(b.crit + t.critBonus).toFixed(2),
    stunRate: b.stun > 0 ? +(b.stun + i * 0.04).toFixed(2) : 0,
    armorPierce: b.pierce > 0 ? Math.min(0.8, +(b.pierce + i * 0.05).toFixed(2)) : 0,
    usesAmmo: type === 'gun',
    goldPrice,
    gemPrice: Math.ceil(goldPrice / BALANCE.goldPerGem),
    sellPrice: Math.floor(goldPrice * BALANCE.sellRatio),
  };
}

export const WEAPONS: WeaponDef[] = WEAPON_TYPES.flatMap((type) =>
  WEAPON_TIERS.map((tier, i) => build(type, tier, i)),
);

const BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export function getWeapon(id: string): WeaponDef {
  const w = BY_ID[id];
  if (!w) throw new Error(`Unknown weapon: ${id}`);
  return w;
}

export const STARTER_WEAPON_ID = 'knife_basic';

/** Các nguồn MIỄN PHÍ để có được trang bị cấp `tier` (tính từ cấu hình thật trong balance.ts). */
export function freeSourcesOf(tier: WeaponTier): string[] {
  const out: string[] = [];
  const t = TIERS[tier];
  if (t.drop.weight > 0) out.push(`bản đồ (từ ngày ${t.drop.minDay})`);
  if (t.chestWeight > 0) out.push('rương miễn phí');
  const frag = FRAGMENTS[tier];
  if (frag) {
    out.push('ghép mảnh');
    if (QUESTS.some((q) => (q.reward.resources?.[frag.resource] ?? 0) > 0)) out.push('nhiệm vụ (mảnh)');
  }
  return out;
}

/**
 * Kiểm tra lúc dev: trả về danh sách lỗi (rỗng = ổn).
 *  - mọi món Hiếm trở lên phải có ≥ 1 nguồn miễn phí;
 *  - giá vàng phải tăng dần theo cấp trong cùng loại vũ khí.
 */
export function validateFreeAccess(): string[] {
  const errors: string[] = [];
  for (const w of WEAPONS) {
    if (w.tier !== 'basic' && freeSourcesOf(w.tier).length === 0) {
      errors.push(`${w.id} (${TIERS[w.tier].label}) không có nguồn miễn phí – vi phạm nguyên tắc không pay-to-win.`);
    }
  }
  for (const type of WEAPON_TYPES) {
    const prices = WEAPON_TIERS.map((tier) => getWeapon(`${type}_${tier}`).goldPrice);
    if (!prices.every((p, i) => i === 0 || p > prices[i - 1])) errors.push(`Giá ${type} không tăng dần theo cấp: ${prices.join(' < ')}`);
  }
  return errors;
}

import { BALANCE } from '@/core/balance';
import type { WeaponDef, WeaponTier, WeaponType } from '@/core/types';

/**
 * Vũ khí được SINH TỰ ĐỘNG từ (loại × cấp) để đảm bảo cân bằng:
 *   atk  = atkGốc(loại) × hệSốCấp
 *   giá  = atk × goldPerAtk × hệSốLoại × phụPhíCấp
 * Muốn chỉnh cân bằng: sửa các bảng bên dưới, không cần sửa từng món.
 */

export const WEAPON_TYPES: WeaponType[] = ['knife', 'club', 'sword', 'gun'];
export const WEAPON_TIERS: WeaponTier[] = ['basic', 'intermediate', 'advanced', 'rare'];

export const TIER_INFO: Record<WeaponTier, { label: string; color: string }> = {
  basic: { label: 'Sơ cấp', color: '#9aa39a' },
  intermediate: { label: 'Trung cấp', color: '#5fa55a' },
  advanced: { label: 'Cao cấp', color: '#4d8fd6' },
  rare: { label: 'Hiếm', color: '#e0a526' },
};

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

//                              Sơ    Trung  Cao   Hiếm
const TIER_ATK = [1, 1.9, 3.2, 5.2];
const TIER_CRIT = [0, 0.03, 0.06, 0.1];
const TIER_PREMIUM = [1, 1.25, 1.6, 2.2];

const NAMES: Record<WeaponType, [string, string, string, string]> = {
  knife: ['Dao Gỉ', 'Dao Quân Dụng', 'Dao Chiến Thuật', 'Huyết Nguyệt Đao'],
  club: ['Gậy Gỗ', 'Gậy Bóng Chày Đinh', 'Gậy Sắt Gia Cố', 'Lôi Chùy'],
  sword: ['Kiếm Sắt Cũ', 'Kiếm Thép', 'Katana Chiến Đấu', 'Thiên Hỏa Kiếm'],
  gun: ['Súng Ngắn Cũ', 'Súng Lục', 'Súng Trường', 'Kẻ Hủy Diệt'],
};

const roundTo5 = (n: number): number => Math.round(n / 5) * 5;

function build(type: WeaponType, tier: WeaponTier, i: number): WeaponDef {
  const b = TYPE_BASE[type];
  const atk = Math.round(b.atk * TIER_ATK[i]);
  const goldPrice = roundTo5(atk * BALANCE.goldPerAtk * b.priceMult * TIER_PREMIUM[i]);
  return {
    id: `${type}_${tier}`,
    type,
    tier,
    name: NAMES[type][i],
    icon: TYPE_INFO[type].icon,
    atk,
    critRate: +(b.crit + TIER_CRIT[i]).toFixed(2),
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

import { TIERS, TIER_ORDER } from '@/core/balance';
import type { GameState, Gender, WeaponTier } from '@/core/types';
import type { CharacterPalette } from '@/data/cosmetics';
import { lookOf } from '@/data/characters';
import { getWeapon } from '@/data/weapons';
import { outfitOf, type Outfit } from './gear';

/**
 * NGUỒN DUY NHẤT về ngoại hình nhân vật. Mọi màn (Hồ sơ, Túi đồ, Chọn nhân vật, Căn cứ, Bản đồ, Công trình, Raid)
 * đọc từ đây: profile.gender/hairStyle + equippedCharacter + equippedOutfit + trang bị đang mặc.
 */
export interface Appearance {
  gender: Gender; hairStyle: number; charId: string; outfitId: string;
  /** Bảng màu (nhân vật + bộ thời trang đang mặc). */
  pal: CharacterPalette;
  /** Màu bậc của từng món đang mặc + dạng vũ khí chính/phụ (null = chưa mặc). */
  gear: Outfit;
  /** Màu viền/hào quang = bậc cao nhất đang mặc. */
  rim: string;
}

export const HAIR_STYLES: Record<Gender, string[]> = {
  male: ['Cắt ngắn', 'Dựng gai', 'Rẽ lệch'],
  female: ['Đuôi ngựa', 'Dài thẳng', 'Tóc bob'],
};

const rank = (t: WeaponTier) => TIER_ORDER.indexOf(t);

export function appearanceOf(g: GameState, over: { charId?: string; gender?: Gender; hairStyle?: number } = {}): Appearance {
  const charId = over.charId ?? g.equippedCharacter, gender = over.gender ?? g.profile.gender ?? 'male';
  const gear = outfitOf(g);
  let top: WeaponTier | null = null;
  for (const id of [g.equipped, ...Object.values(g.gear.slots)]) {
    if (!id || !(g.weapons[id] > 0)) continue;
    const t = getWeapon(id).tier;
    if (top === null || rank(t) > rank(top)) top = t;
  }
  return {
    gender, hairStyle: Math.min(2, Math.max(0, over.hairStyle ?? g.profile.hairStyle ?? 0)), charId, outfitId: g.equippedOutfit,
    pal: lookOf(charId, g.equippedOutfit), gear, rim: top ? TIERS[top].color : '#ff7a3a',
  };
}

/** Khóa ngắn để so sánh ngoại hình (dùng cho React/Canvas biết khi nào cần cập nhật). */
export const appearanceKey = (a: Appearance): string =>
  [a.gender, a.hairStyle, a.charId, a.outfitId, a.gear.helmet, a.gear.armor, a.gear.boots, a.gear.accessory, a.gear.main?.type, a.gear.main?.color, a.gear.side?.type, a.gear.side?.color].join('|');

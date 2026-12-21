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
  male: ['Cắt ngắn', 'Dựng gai', 'Rẽ lệch', 'Húi cua', 'Dài buộc'],
  female: ['Đuôi ngựa', 'Dài thẳng', 'Tóc bob', 'Tóc bím', 'Búi cao'],
};

const rank = (t: WeaponTier) => TIER_ORDER.indexOf(t);

export function appearanceOf(g: GameState, over: { charId?: string; gender?: Gender; hairStyle?: number; outfitId?: string } = {}): Appearance {
  const charId = over.charId ?? g.equippedCharacter, gender = over.gender ?? g.profile.gender ?? 'male';
  const gear = outfitOf(g), outfitId = over.outfitId ?? g.equippedOutfit;
  let top: WeaponTier | null = null;
  for (const id of [g.equipped, ...Object.values(g.gear.slots)]) {
    if (!id || !(g.weapons[id] > 0)) continue;
    const t = getWeapon(id).tier;
    if (top === null || rank(t) > rank(top)) top = t;
  }
  return {
    gender, hairStyle: Math.min(4, Math.max(0, over.hairStyle ?? g.profile.hairStyle ?? 0)), charId, outfitId,
    pal: lookOf(charId, outfitId), gear, rim: top ? TIERS[top].color : '#ff7a3a',
  };
}

/** Khóa ngắn để so sánh ngoại hình (dùng cho React/Canvas biết khi nào cần cập nhật). */
export const appearanceKey = (a: Appearance): string =>
  [a.gender, a.hairStyle, a.charId, a.outfitId, a.gear.helmet, a.gear.armor, a.gear.boots, a.gear.accessory, a.gear.main?.type, a.gear.main?.color, a.gear.side?.type, a.gear.side?.color].join('|');

const NO_GEAR: Outfit = { helmet: null, armor: null, boots: null, accessory: null, main: null, side: null };
/** Ngoại hình không trang bị (người chơi khác, bot BXH, NPC, xem thử): tóc suy ra từ id để mỗi người một kiểu. */
export function plainAppearance(pal: CharacterPalette, id: string, gender: Gender = 'male', rim = '#ff7a3a', gear: Outfit = NO_GEAR, outfitId = '', cls?: string): Appearance {
  const h = [...id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return { gender, hairStyle: h % 5, charId: cls ?? id, outfitId, pal, gear, rim };
}

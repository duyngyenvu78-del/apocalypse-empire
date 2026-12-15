import { CHARACTER_UNLOCK, DEFAULT_CHARACTER, OUTFIT_PRICE, OUTFIT_TIERS, TIERS, TIER_ORDER, gemPriceOf, type CharPerk } from '@/core/balance';
import type { WeaponTier } from '@/core/types';
import type { CharacterPalette } from './cosmetics';

/** Nhân vật miễn phí mở theo cấp. Số liệu (cấp mở, kỹ năng) nằm ở balance.ts → CHARACTER_UNLOCK. */
export interface CharacterDef {
  id: string; name: string; icon: string;
  /** Kiểu chơi (một dòng) + mô tả kỹ năng hiển thị. */
  style: string; skill: string; lore: string;
  palette: CharacterPalette;
}

export const CHARACTERS: CharacterDef[] = [
  { id: 'survivor', name: 'Người sống sót', icon: '🧍', style: 'Học nhanh, cân bằng', skill: 'Ý chí sống: +10% KN nhận được, +1% giảm sát thương.', lore: 'Không giỏi thứ gì, nhưng chưa bao giờ bỏ cuộc.',
    palette: { body: '#5b7f3a', legs: '#2a2f3a', skin: '#e6c29a', hair: '#3a2a1c', accent: '#c9ced6' } },
  { id: 'soldier', name: 'Lính', icon: '🪖', style: 'Tấn công chính diện', skill: 'Kỷ luật thép: +6% sát thương vũ khí, +2% giảm sát thương.', lore: 'Cựu binh giữ vững chiến tuyến cuối cùng.',
    palette: { body: '#4a5a3a', legs: '#2c3326', skin: '#d9a97a', hair: '#1c1c1c', accent: '#8a9a5a' } },
  { id: 'medic', name: 'Bác sĩ', icon: '⚕️', style: 'Bền bỉ, hồi phục', skill: 'Sơ cứu: hồi 1.5% máu mỗi lần hạ quái, +2% né đòn.', lore: 'Mỗi vết thương đều có cách chữa.',
    palette: { body: '#e8ece6', legs: '#3c5a6b', skin: '#e6c29a', hair: '#4a3020', accent: '#d4483b' } },
  { id: 'engineer', name: 'Kỹ sư', icon: '🔧', style: 'Phòng thủ bằng máy móc', skill: 'Tiết kiệm: máy móc tốn ít đạn/nhiên liệu hơn 12%, +1% giảm sát thương.', lore: 'Ráp tháp súng từ đồng nát và một ít liều lĩnh.',
    palette: { body: '#c98a2a', legs: '#2f3a4a', skin: '#e6c29a', hair: '#5a3a1c', accent: '#f2d45a' } },
  { id: 'hunter', name: 'Thợ săn', icon: '🏹', style: 'Nhanh nhẹn, đòn chí mạng', skill: 'Săn mồi: +5% chí mạng, +8% tốc độ di chuyển.', lore: 'Đọc dấu vết quái từ xa nhiều dặm.',
    palette: { body: '#7a5a3a', legs: '#4a3a24', skin: '#d9a97a', hair: '#e8d9b0', accent: '#e0b23c' } },
];

const BY_ID: Record<string, CharacterDef> = Object.fromEntries(CHARACTERS.map((c) => [c.id, c]));
export const getCharacter = (id: string): CharacterDef | undefined => BY_ID[id];
export const characterLevel = (id: string): number => CHARACTER_UNLOCK[id]?.level ?? 1;
export const characterPerk = (id: string): CharPerk => (CHARACTER_UNLOCK[id] ?? CHARACTER_UNLOCK[DEFAULT_CHARACTER]!).perk;

/** Bộ đồ Sử thi: chỉ hiệu ứng thẩm mỹ, KHÔNG có chỉ số. Màu dạng 'r,g,b' để dựng rgba. */
export interface OutfitDef {
  id: string; name: string; icon: string; desc: string;
  /** Bậc thời trang (bộ Sử thi cũ = 'advanced') và nhân vật mà bộ này thiết kế riêng (bỏ trống = dùng chung). */
  tier: WeaponTier; char?: string;
  /** Hào quang quanh chân, dấu chân (shape: hình hạt), hiệu ứng hạ gục & đòn đánh. */
  fx: { aura: string; trail: string; shape: 'dot' | 'spark' | 'flake' | 'ring'; kill: string; hit: string };
  /** Màu áo hiển thị khi xem trước/mặc (ghi đè nhẹ thân & phụ kiện nhân vật). */
  tint: { body: string; accent: string };
}

const LEGACY_OUTFITS: Omit<OutfitDef, 'tier'>[] = [
  { id: 'epic_ember', name: 'Bộ Tàn Lửa', icon: '🔥', desc: 'Hào quang lửa, dấu chân than hồng, hạ gục bùng tia lửa.', fx: { aura: '255,110,40', trail: '255,150,50', shape: 'spark', kill: '255,120,30', hit: '255,200,80' }, tint: { body: '#8a2a14', accent: '#ffb23c' } },
  { id: 'epic_frost', name: 'Bộ Sương Giá', icon: '❄️', desc: 'Hào quang băng, dấu chân bông tuyết, hạ gục vỡ tinh thể.', fx: { aura: '110,200,255', trail: '200,240,255', shape: 'flake', kill: '150,225,255', hit: '210,245,255' }, tint: { body: '#2a5a7a', accent: '#d8f4ff' } },
  { id: 'epic_void', name: 'Bộ Hư Không', icon: '🌌', desc: 'Hào quang tím, dấu chân vòng năng lượng, hạ gục nổ hạt tím.', fx: { aura: '170,90,255', trail: '190,120,255', shape: 'ring', kill: '180,100,255', hit: '230,170,255' }, tint: { body: '#2a1a4a', accent: '#c07aff' } },
  { id: 'epic_aurum', name: 'Bộ Hoàng Kim', icon: '👑', desc: 'Hào quang vàng, dấu chân lấp lánh, hạ gục rải bụi vàng.', fx: { aura: '255,210,80', trail: '255,225,120', shape: 'dot', kill: '255,215,90', hit: '255,240,170' }, tint: { body: '#8a6a1a', accent: '#fff0a0' } },
];
/** Pha trộn hai màu hex (t = tỉ lệ của b). */
const mix = (a: string, b: string, t: number): string => {
  const c = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(c(a, i) * (1 - t) + c(b, i) * t).toString(16).padStart(2, '0')).join('');
};
const rgbOf = (h: string): string => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',');
const TIER_FASHION: Record<WeaponTier, { name: string; icon: string; shape: OutfitDef['fx']['shape']; tint: number }> = {
  basic: { name: 'Dã Chiến', icon: '🧵', shape: 'dot', tint: 0.15 },
  intermediate: { name: 'Quân Đội', icon: '🎖️', shape: 'spark', tint: 0.3 },
  advanced: { name: 'Tinh Anh', icon: '💠', shape: 'flake', tint: 0.45 },
  rare: { name: 'Huyền Thoại', icon: '🌟', shape: 'ring', tint: 0.6 },
  mythic: { name: 'Thần Thoại', icon: '🔱', shape: 'spark', tint: 0.75 },
};
/** Mỗi nhân vật 1 bộ thời trang cho mỗi bậc: màu áo pha màu bậc, hào quang/dấu chân/hiệu ứng mạnh dần theo bậc. Chỉ thẩm mỹ. */
const TIERED_OUTFITS: OutfitDef[] = CHARACTERS.flatMap((c) => TIER_ORDER.map<OutfitDef>((tier) => {
  const f = TIER_FASHION[tier], col = TIERS[tier].color, rgb = rgbOf(col);
  return {
    id: `fx_${c.id}_${tier}`, name: `${c.name} ${f.name}`, icon: f.icon, tier, char: c.id,
    desc: `Bộ ${TIERS[tier].label} của ${c.name}: hào quang, dấu chân & hiệu ứng ${f.shape === 'dot' ? 'bụi mờ' : f.shape === 'spark' ? 'tia sáng' : f.shape === 'flake' ? 'tinh thể' : 'vòng năng lượng'}. Không tăng chỉ số.`,
    fx: { aura: rgb, trail: rgb, shape: f.shape, kill: rgb, hit: rgbOf(mix(col, '#ffffff', 0.5)) },
    tint: { body: mix(c.palette.body, col, f.tint), accent: mix(c.palette.accent, col, Math.min(1, f.tint + 0.2)) },
  };
}));
export const OUTFITS: OutfitDef[] = [...LEGACY_OUTFITS.map((o) => ({ ...o, tier: 'advanced' as const })), ...TIERED_OUTFITS];
const OUTFIT_BY_ID: Record<string, OutfitDef> = Object.fromEntries(OUTFITS.map((o) => [o.id, o]));
export const getOutfit = (id: string): OutfitDef | undefined => OUTFIT_BY_ID[id];
/** Giá thời trang: bộ cũ theo OUTFIT_PRICE (kim cương); bộ theo bậc theo OUTFIT_TIERS (Vàng cho bậc thấp, kim cương cho bậc cao). */
export const outfitCost = (id: string): { currency: 'gold' | 'gems'; price: number } => {
  const o = OUTFIT_BY_ID[id];
  if (OUTFIT_PRICE[id]) return { currency: 'gems', price: gemPriceOf(OUTFIT_PRICE[id]) };
  const gold = o && OUTFIT_TIERS.gold[o.tier];
  if (gold) return { currency: 'gold', price: gold };
  return { currency: 'gems', price: gemPriceOf((o && OUTFIT_TIERS.gems[o.tier]) || 0) };
};
export const outfitPrice = (id: string): number => outfitCost(id).price;
export const outfitMinLevel = (id: string): number => OUTFIT_TIERS.minLevel[OUTFIT_BY_ID[id]?.tier ?? 'advanced'];

/** Bảng màu hiển thị: nhân vật + (nếu mặc) bộ đồ chỉ đổi màu áo/phụ kiện. */
export const lookOf = (characterId: string, outfitId: string): CharacterPalette => {
  const base = (BY_ID[characterId] ?? BY_ID[DEFAULT_CHARACTER]!).palette, o = OUTFIT_BY_ID[outfitId];
  return o ? { ...base, body: o.tint.body, accent: o.tint.accent } : base;
};

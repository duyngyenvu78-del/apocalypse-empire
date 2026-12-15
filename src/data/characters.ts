import { CHARACTER_UNLOCK, DEFAULT_CHARACTER, OUTFIT_PRICE, gemPriceOf, type CharPerk } from '@/core/balance';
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
  /** Hào quang quanh chân, dấu chân (shape: hình hạt), hiệu ứng hạ gục & đòn đánh. */
  fx: { aura: string; trail: string; shape: 'dot' | 'spark' | 'flake' | 'ring'; kill: string; hit: string };
  /** Màu áo hiển thị khi xem trước/mặc (ghi đè nhẹ thân & phụ kiện nhân vật). */
  tint: { body: string; accent: string };
}

export const OUTFITS: OutfitDef[] = [
  { id: 'epic_ember', name: 'Bộ Tàn Lửa', icon: '🔥', desc: 'Hào quang lửa, dấu chân than hồng, hạ gục bùng tia lửa.', fx: { aura: '255,110,40', trail: '255,150,50', shape: 'spark', kill: '255,120,30', hit: '255,200,80' }, tint: { body: '#8a2a14', accent: '#ffb23c' } },
  { id: 'epic_frost', name: 'Bộ Sương Giá', icon: '❄️', desc: 'Hào quang băng, dấu chân bông tuyết, hạ gục vỡ tinh thể.', fx: { aura: '110,200,255', trail: '200,240,255', shape: 'flake', kill: '150,225,255', hit: '210,245,255' }, tint: { body: '#2a5a7a', accent: '#d8f4ff' } },
  { id: 'epic_void', name: 'Bộ Hư Không', icon: '🌌', desc: 'Hào quang tím, dấu chân vòng năng lượng, hạ gục nổ hạt tím.', fx: { aura: '170,90,255', trail: '190,120,255', shape: 'ring', kill: '180,100,255', hit: '230,170,255' }, tint: { body: '#2a1a4a', accent: '#c07aff' } },
  { id: 'epic_aurum', name: 'Bộ Hoàng Kim', icon: '👑', desc: 'Hào quang vàng, dấu chân lấp lánh, hạ gục rải bụi vàng.', fx: { aura: '255,210,80', trail: '255,225,120', shape: 'dot', kill: '255,215,90', hit: '255,240,170' }, tint: { body: '#8a6a1a', accent: '#fff0a0' } },
];
const OUTFIT_BY_ID: Record<string, OutfitDef> = Object.fromEntries(OUTFITS.map((o) => [o.id, o]));
export const getOutfit = (id: string): OutfitDef | undefined => OUTFIT_BY_ID[id];
export const outfitPrice = (id: string): number => (OUTFIT_PRICE[id] ? gemPriceOf(OUTFIT_PRICE[id]) : 0);

/** Bảng màu hiển thị: nhân vật + (nếu mặc) bộ đồ chỉ đổi màu áo/phụ kiện. */
export const lookOf = (characterId: string, outfitId: string): CharacterPalette => {
  const base = (BY_ID[characterId] ?? BY_ID[DEFAULT_CHARACTER]!).palette, o = OUTFIT_BY_ID[outfitId];
  return o ? { ...base, body: o.tint.body, accent: o.tint.accent } : base;
};

import { COSMETIC_PRICE, gemPriceOf } from '@/core/balance';
import { getCharacter } from './characters';

/**
 * Trang trí thuần thẩm mỹ: mỗi skin chỉ là bảng màu/cấu hình, scene & Avatar tự áp dụng.
 * Thêm skin mới = thêm một dòng ở đây (+ giá trong COSMETIC_PRICE của balance.ts).
 */
export type CosmeticKind = 'character' | 'base' | 'frame';

export interface CharacterPalette { body: string; legs: string; skin: string; hair: string; accent: string }
export interface BasePalette {
  sky0: string; sky1: string; ground0: string; ground1: string; fence: string; fenceTop: string; post: string;
  tent: string; tentDoor: string; yard: string; fire: [string, string, string]; glow: string;
}
export interface FramePalette { c1: string; c2: string; glow: string; anim?: 'pulse' | 'spin' | 'none' }

interface Base<K extends CosmeticKind, P> { id: string; kind: K; name: string; icon: string; palette: P }
export type CharacterSkin = Base<'character', CharacterPalette>;
export type BaseSkin = Base<'base', BasePalette>;
export type FrameSkin = Base<'frame', FramePalette>;
export type Cosmetic = CharacterSkin | BaseSkin | FrameSkin;

export const DEFAULT_COSMETICS = { character: 'char_default', base: 'base_default', frame: 'frame_none' } as const;

const DEFAULT_BASE: BasePalette = {
  sky0: '#0e1620', sky1: '#2d3638', ground0: '#3a3a2a', ground1: '#1c2014', fence: '#6b5130', fenceTop: '#8a6a40', post: '#4e3a22',
  tent: '#5b6b4a', tentDoor: '#2a3322', yard: 'rgba(70,60,40,.35)', fire: ['#e8571c', '#f7a52a', '#ffe27a'], glow: '255,170,60',
};

export const COSMETICS: Cosmetic[] = [
  { id: 'char_default', kind: 'character', name: 'Người sống sót', icon: '🧍', palette: { body: '#5b7f3a', legs: '#2a2f3a', skin: '#e6c29a', hair: '#3a2a1c', accent: '#c9ced6' } },
  { id: 'char_hunter', kind: 'character', name: 'Thợ săn hoang mạc', icon: '🏜️', palette: { body: '#b58a4a', legs: '#6b4e2a', skin: '#d9a97a', hair: '#e8d9b0', accent: '#e0b23c' } },
  { id: 'char_cyber', kind: 'character', name: 'Chiến binh Cyber', icon: '🤖', palette: { body: '#2a3a5c', legs: '#151a2e', skin: '#9fb4c8', hair: '#26e6ff', accent: '#ff3cf0' } },
  { id: 'char_medic', kind: 'character', name: 'Bác sĩ dã chiến', icon: '⚕️', palette: { body: '#e8ece6', legs: '#3c5a6b', skin: '#e6c29a', hair: '#4a3020', accent: '#d4483b' } },

  { id: 'base_default', kind: 'base', name: 'Trại gỗ', icon: '🏕️', palette: DEFAULT_BASE },
  { id: 'base_bunker', kind: 'base', name: 'Boong-ke thép', icon: '🛡️', palette: { ...DEFAULT_BASE, sky0: '#10141a', sky1: '#303840', ground0: '#3a3d40', ground1: '#1a1c20', fence: '#5c6670', fenceTop: '#9aa6b2', post: '#3a424a', tent: '#58626c', tentDoor: '#20262c', yard: 'rgba(90,100,110,.3)' } },
  { id: 'base_forest', kind: 'base', name: 'Trại rừng xanh', icon: '🌲', palette: { ...DEFAULT_BASE, sky0: '#0c1a14', sky1: '#2c4a3a', ground0: '#2f4a28', ground1: '#142014', fence: '#5a4328', fenceTop: '#7d9a4a', post: '#3c2c18', tent: '#4f8a46', tentDoor: '#1c3a1c', yard: 'rgba(70,110,50,.3)' } },
  { id: 'base_neon', kind: 'base', name: 'Căn cứ Neon', icon: '🌃', palette: { sky0: '#0a0420', sky1: '#40156a', ground0: '#241a40', ground1: '#0e0a1e', fence: '#ff3cf0', fenceTop: '#26e6ff', post: '#2a1a4a', tent: '#7a3cff', tentDoor: '#1a0a3a', yard: 'rgba(120,60,255,.25)', fire: ['#ff3cf0', '#7a5cff', '#26e6ff'], glow: '120,80,255' } },

  { id: 'frame_none', kind: 'frame', name: 'Không khung', icon: '⚪', palette: { c1: '#3a4a3a', c2: '#2a362a', glow: 'transparent', anim: 'none' } },
  { id: 'frame_fire', kind: 'frame', name: 'Khung lửa', icon: '🔥', palette: { c1: '#ff4a1c', c2: '#ffc93c', glow: '#ff7a2a', anim: 'pulse' } },
  { id: 'frame_diamond', kind: 'frame', name: 'Khung kim cương', icon: '💎', palette: { c1: '#5ec8f2', c2: '#e8fbff', glow: '#5ec8f2', anim: 'spin' } },
  { id: 'frame_veteran', kind: 'frame', name: 'Khung sinh tồn kỳ cựu', icon: '🎖️', palette: { c1: '#c79a2a', c2: '#6b7a3a', glow: '#b8c93a', anim: 'none' } },
  { id: 'frame_ally_guard', kind: 'frame', name: 'Khung Vệ Binh Liên minh (giới hạn)', icon: '🛡️', palette: { c1: '#4ab0e0', c2: '#e8fbff', glow: '#4ab0e0', anim: 'pulse' } },
  { id: 'frame_ally_ember', kind: 'frame', name: 'Khung Tàn Lửa Liên minh (giới hạn)', icon: '🕯️', palette: { c1: '#e8893a', c2: '#6b2a14', glow: '#e8893a', anim: 'spin' } },
  { id: 'frame_conqueror', kind: 'frame', name: 'Khung Chiếm Giữ (giới hạn)', icon: '🚩', palette: { c1: '#b04ad0', c2: '#ffd25a', glow: '#b04ad0', anim: 'pulse' } },
];

const BY_ID: Record<string, Cosmetic> = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));

export const getCosmetic = (id: string): Cosmetic | undefined => BY_ID[id];
export const priceOf = (id: string): number => (COSMETIC_PRICE[id] ? gemPriceOf(COSMETIC_PRICE[id]) : 0); // 0 = mặc định, miễn phí; đã nhân gemPriceMult
export const byKind = <K extends CosmeticKind>(k: K): Extract<Cosmetic, { kind: K }>[] =>
  COSMETICS.filter((c): c is Extract<Cosmetic, { kind: K }> => c.kind === k);

export const characterOf = (id: string): CharacterPalette => getCharacter(id)?.palette ?? (BY_ID[id]?.kind === 'character' ? (BY_ID[id] as CharacterSkin) : (BY_ID.char_default as CharacterSkin)).palette;
export const baseOf = (id: string): BasePalette => (BY_ID[id]?.kind === 'base' ? (BY_ID[id] as BaseSkin) : (BY_ID.base_default as BaseSkin)).palette;
export const frameOf = (id: string): FramePalette => (BY_ID[id]?.kind === 'frame' ? (BY_ID[id] as FrameSkin) : (BY_ID.frame_none as FrameSkin)).palette;

import type { MonsterDef, MonsterSpecial } from '@/core/types';

/** Quái thường: mở khóa dần theo `minDay`, xuất hiện theo `weight`. */
export const MONSTERS: MonsterDef[] = [
  { id: 'zombie', name: 'Zombie', icon: '🧟', minDay: 1, weight: 10, hp: 32, atk: 6, gold: 4 },
  { id: 'dog', name: 'Chó dại', icon: '🐕', minDay: 2, weight: 7, hp: 24, atk: 8, gold: 5, special: 'swift' },
  { id: 'soldier', name: 'Lính nhiễm bệnh', icon: '🪖', minDay: 6, weight: 6, hp: 45, atk: 9, gold: 7, special: 'armored' },
  { id: 'spitter', name: 'Zombie độc', icon: '☣️', minDay: 10, weight: 5, hp: 38, atk: 8, gold: 8, special: 'toxic' },
  { id: 'mutant', name: 'Dị thể tái sinh', icon: '🧬', minDay: 15, weight: 4, hp: 60, atk: 10, gold: 10, special: 'regen' },
  { id: 'brute', name: 'Quái khổng lồ', icon: '👹', minDay: 20, weight: 3, hp: 85, atk: 11, gold: 16 },
];

/** Trùm: xuất hiện ở phòng cuối vào các ngày chia hết cho 10, xoay vòng. */
export const BOSSES: MonsterDef[] = [
  { id: 'boss_gnawer', name: 'Kẻ Gặm Xương', icon: '🦴', minDay: 10, weight: 0, hp: 160, atk: 12, gold: 60, boss: true, special: 'regen' },
  { id: 'boss_warden', name: 'Cai Ngục Thép', icon: '🤖', minDay: 20, weight: 0, hp: 200, atk: 13, gold: 80, boss: true, special: 'armored' },
  { id: 'boss_queen', name: 'Nữ Hoàng Bầy Đàn', icon: '🕷️', minDay: 30, weight: 0, hp: 180, atk: 14, gold: 100, boss: true, special: 'toxic' },
  { id: 'boss_reaper', name: 'Tử Thần Hoang Mạc', icon: '💀', minDay: 40, weight: 0, hp: 190, atk: 15, gold: 120, boss: true, special: 'swift' },
];

export const SPECIAL_INFO: Record<MonsterSpecial, { label: string; desc: string; defense: number; dodge: number }> = {
  swift: { label: 'Nhanh nhẹn', desc: 'Né 25% đòn đánh', defense: 0, dodge: 0.25 },
  armored: { label: 'Giáp dày', desc: 'Giảm 30% sát thương (súng xuyên giáp tốt)', defense: 0.3, dodge: 0 },
  regen: { label: 'Tái sinh', desc: 'Hồi 6% máu mỗi lượt', defense: 0, dodge: 0 },
  toxic: { label: 'Độc', desc: 'Gây độc: mất máu trong 3 lượt', defense: 0, dodge: 0 },
};

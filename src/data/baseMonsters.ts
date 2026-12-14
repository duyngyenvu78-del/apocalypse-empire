/** Cấu hình quái lảng vảng ở căn cứ. Một hàm vẽ chung, mỗi loại chỉ khác bảng màu + thông số. */
export interface BaseMonsterKind {
  id: string;
  name: string;
  /** Hệ số kích thước (1 = người thường). */
  size: number;
  /** Tốc độ (đơn vị thế giới / giây). */
  speed: number;
  hp: number;
  /** Xác suất tiến về hàng rào thay vì lảng vảng. */
  approach: number;
  /** Độ lết chân (tần số bước). */
  gait: number;
  palette: { skin: string; cloth: string; dark: string; eye: string };
  weight: number;
}

export const BASE_MONSTERS: BaseMonsterKind[] = [
  { id: 'walker', name: 'Zombie', size: 1, speed: 16, hp: 40, approach: 0.35, gait: 3, weight: 6,
    palette: { skin: '#7d9468', cloth: '#4a5a6a', dark: '#2b3524', eye: '#e8f26b' } },
  { id: 'runner', name: 'Chó dại', size: 0.8, speed: 34, hp: 26, approach: 0.5, gait: 7, weight: 3,
    palette: { skin: '#a88460', cloth: '#6b3f2a', dark: '#3a2418', eye: '#ff7b5c' } },
  { id: 'toxic', name: 'Zombie độc', size: 1.05, speed: 14, hp: 55, approach: 0.4, gait: 2.6, weight: 2,
    palette: { skin: '#8fd04c', cloth: '#3d6b2e', dark: '#23421a', eye: '#d6ff5c' } },
  { id: 'brute', name: 'Quái khổng lồ', size: 1.6, speed: 9, hp: 120, approach: 0.7, gait: 1.8, weight: 1,
    palette: { skin: '#a35a52', cloth: '#3a2a3e', dark: '#2a1a1e', eye: '#ff3b3b' } },
];

export const BASE_MONSTER_LIMIT = 6;
export const BASE_RESPAWN_SEC = 3;

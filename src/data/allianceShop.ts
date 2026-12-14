import type { ResourceId } from '@/core/types';

/**
 * Chợ Liên minh: tiêu Điểm đóng góp (dọn tổ quái) lấy tài nguyên, mảnh hiếm và khung avatar giới hạn.
 * KHÔNG pay-to-win: không bán bằng tiền thật/kim cương, không có vũ khí; mọi món đều có giới hạn mua mỗi tuần.
 * Reset lượt mua cùng checkWeeklyReset (systems/clock.ts).
 */
export type AllianceReward =
  | { kind: 'resource'; id: ResourceId; amount: number }
  | { kind: 'cosmetic'; id: string };

export interface AllianceItem {
  id: string;
  name: string;
  icon: string;
  desc: string;
  /** Điểm đóng góp cần để mua một lượt. */
  cost: number;
  /** Số lượt mua tối đa mỗi tuần. */
  weeklyLimit: number;
  reward: AllianceReward;
}

export const ALLIANCE_ITEMS: readonly AllianceItem[] = [
  { id: 'ai_ammo', name: 'Hộp đạn', icon: '🟡', desc: '+20 đạn', cost: 15, weeklyLimit: 5, reward: { kind: 'resource', id: 'ammo', amount: 20 } },
  { id: 'ai_fuel', name: 'Can nhiên liệu', icon: '⛽', desc: '+15 nhiên liệu', cost: 15, weeklyLimit: 5, reward: { kind: 'resource', id: 'fuel', amount: 15 } },
  { id: 'ai_med', name: 'Hộp thuốc', icon: '💊', desc: '+8 thuốc', cost: 20, weeklyLimit: 4, reward: { kind: 'resource', id: 'medicine', amount: 8 } },
  { id: 'ai_epic', name: 'Mảnh Sử thi', icon: '🟣', desc: '+2 mảnh Sử thi', cost: 60, weeklyLimit: 3, reward: { kind: 'resource', id: 'fragEpic', amount: 2 } },
  { id: 'ai_legend', name: 'Mảnh Huyền thoại', icon: '🔶', desc: '+1 mảnh Huyền thoại', cost: 150, weeklyLimit: 1, reward: { kind: 'resource', id: 'fragLegend', amount: 1 } },
  { id: 'ai_frame_guard', name: 'Khung Vệ Binh Liên minh', icon: '🛡️', desc: 'Khung avatar giới hạn (thuần thẩm mỹ)', cost: 200, weeklyLimit: 1, reward: { kind: 'cosmetic', id: 'frame_ally_guard' } },
  { id: 'ai_frame_ember', name: 'Khung Tàn Lửa Liên minh', icon: '🕯️', desc: 'Khung avatar giới hạn (thuần thẩm mỹ)', cost: 300, weeklyLimit: 1, reward: { kind: 'cosmetic', id: 'frame_ally_ember' } },
];

export const getAllianceItem = (id: string): AllianceItem | undefined => ALLIANCE_ITEMS.find((i) => i.id === id);

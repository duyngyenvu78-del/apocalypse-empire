import type { Resources } from '@/core/types';

/** Dữ liệu cốt truyện tách riêng. `image`: đặt đường dẫn ảnh thật (vd '/story/1.jpg') để thay tranh vẽ động. */
export type ArtKind = 'entry' | 'outbreak' | 'camp' | 'defense';

export interface StoryScene { art: ArtKind; image?: string; lines: string[] }

export const STORY_SCENES: StoryScene[] = [
  { art: 'outbreak', lines: ['Đại dịch bùng phát chỉ sau một đêm.', 'Thành phố sụp đổ trong khói lửa và tiếng gào của xác sống.'] },
  { art: 'camp', lines: ['Những người sống sót lần theo ánh lửa,', 'tìm thấy một khu đất hoang và dựng lên trại đầu tiên.'] },
  { art: 'defense', lines: ['Dựng tường rào, thay phiên canh gác, đi tìm lương thực.', 'Nương tựa vào nhau, họ giữ vững trước bầy xác sống.'] },
];

export const GAME_TAGLINE = 'Giữa tro tàn, hy vọng vẫn còn cháy.';

export interface StoryChoice {
  id: 'share' | 'fortify' | 'hold';
  label: string;
  consequence: string;
  cost: Partial<Resources>;
  reward: Partial<Resources>;
  gold: number;
  fenceRepairPct: number;
}

export interface SurvivalEvent {
  id: string;
  chapter: string;
  title: string;
  body: string;
  choices: readonly StoryChoice[];
}

export const STORY_CHOICES: readonly StoryChoice[] = [
  { id: 'share', label: 'Mở cổng, chia lương thực', consequence: '−2 thức ăn · +1 thuốc · +20 vàng', cost: { food: 2 }, reward: { medicine: 1 }, gold: 20, fenceRepairPct: 0 },
  { id: 'fortify', label: 'Giữ cổng, gia cố phòng thủ', consequence: '−2 đạn · +1 phế liệu · sửa rào 12%', cost: { ammo: 2 }, reward: { scrap: 1 }, gold: 0, fenceRepairPct: 0.12 },
  { id: 'hold', label: 'Khóa cổng, chờ trời sáng', consequence: 'Không tiêu hao vật phẩm, không nhận thêm quà', cost: {}, reward: {}, gold: 0, fenceRepairPct: 0 },
];

const DAILY_STORIES = [
  { title: 'Tiếng gọi ngoài cổng', body: 'Một người lạ gõ cửa khi trời sắp tối. Sau lưng họ, bóng xác sống đã tràn qua con đường cũ.' },
  { title: 'Ánh đèn trong đêm', body: 'Đèn ở những mái nhà quanh trại lần lượt tắt. Có người đang thiếu lương thực, cũng có người sợ mở cửa.' },
  { title: 'Một ngày bình yên', body: 'Buổi sáng yên ắng đến lạ. Cả trại tranh thủ vá rào, nhưng tiếng động xa xa nhắc mọi người đừng chủ quan.' },
];

export function survivalEvent(id: string, subject = ''): SurvivalEvent | null {
  if (id.startsWith('day:')) {
    const eventDay = Number(id.slice(4));
    if (!Number.isInteger(eventDay) || eventDay < 2) return null;
    const scene = DAILY_STORIES[(eventDay - 2) % DAILY_STORIES.length]!;
    return { id, chapter: `NHẬT KÝ ĐẠI DỊCH · NGÀY ${eventDay}`, ...scene, choices: STORY_CHOICES };
  }
  if (id.startsWith('building:')) {
    return { id, chapter: 'SỰ KIỆN TRẠI · CÔNG TRÌNH MỚI', title: `${subject || 'Công trình'} đi vào hoạt động`, body: `Tiếng máy khởi động vang qua hàng rào. ${subject || 'Công trình mới'} sẽ giúp trại đứng vững hơn, nhưng những người ngoài cổng cũng đã nhìn thấy ánh đèn.`, choices: STORY_CHOICES };
  }
  if (id.startsWith('neighbor:')) {
    return { id, chapter: 'SỰ KIỆN TRẠI · NHÀ HÀNG XÓM', title: `${subject || 'Một người hàng xóm'} lên đèn`, body: `Một tín hiệu nhỏ chớp lên từ mái nhà gần đó. ${subject || 'Người hàng xóm'} có thể đang cần giúp đỡ; một quyết định tử tế cũng có thể khiến trại thêm nguy hiểm.`, choices: STORY_CHOICES };
  }
  return null;
}

export interface SurvivorNote { who: string; icon: string; text: string }

/** Lời nhắn của người trong trại, gắn với mục tiêu đầu (id trong systems/onboarding). */
export const OBJECTIVE_NOTES: Record<string, SurvivorNote> = {
  firstMachine: { who: 'Mai – người gác đêm', icon: '🔦', text: 'Có máy trên rào, tụi mình mới dám ngủ. Bảo vệ đồng đội là việc đầu tiên.' },
  firstSeed: { who: 'Bác Tư – người làm vườn', icon: '🌱', text: 'Mỗi hạt giống là một bữa ăn cho cả trại. Hãy xây lại hy vọng từ mảnh đất này.' },
  firstTrip: { who: 'Khôi – người dò đường', icon: '🧭', text: 'Ngoài kia còn vật tư và cả người cần cứu. Mở rộng nơi trú ẩn để ai cũng có chỗ về.' },
};

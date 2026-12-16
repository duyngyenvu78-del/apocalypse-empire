/** Dữ liệu cốt truyện tách riêng. `image`: đặt đường dẫn ảnh thật (vd '/story/1.jpg') để thay tranh vẽ động. */
export type ArtKind = 'entry' | 'outbreak' | 'camp' | 'defense';

export interface StoryScene { art: ArtKind; image?: string; lines: string[] }

export const STORY_SCENES: StoryScene[] = [
  { art: 'outbreak', lines: ['Đại dịch bùng phát chỉ sau một đêm.', 'Thành phố sụp đổ trong khói lửa và tiếng gào của xác sống.'] },
  { art: 'camp', lines: ['Những người sống sót lần theo ánh lửa,', 'tìm thấy một khu đất hoang và dựng lên trại đầu tiên.'] },
  { art: 'defense', lines: ['Dựng tường rào, thay phiên canh gác, đi tìm lương thực.', 'Nương tựa vào nhau, họ giữ vững trước bầy xác sống.'] },
];

export const GAME_TAGLINE = 'Giữa tro tàn, hy vọng vẫn còn cháy.';

export interface SurvivorNote { who: string; icon: string; text: string }

/** Lời nhắn của người trong trại, gắn với mục tiêu đầu (id trong systems/onboarding). */
export const OBJECTIVE_NOTES: Record<string, SurvivorNote> = {
  firstMachine: { who: 'Mai – người gác đêm', icon: '🔦', text: 'Có máy trên rào, tụi mình mới dám ngủ. Bảo vệ đồng đội là việc đầu tiên.' },
  firstSeed: { who: 'Bác Tư – người làm vườn', icon: '🌱', text: 'Mỗi hạt giống là một bữa ăn cho cả trại. Hãy xây lại hy vọng từ mảnh đất này.' },
  firstTrip: { who: 'Khôi – người dò đường', icon: '🧭', text: 'Ngoài kia còn vật tư và cả người cần cứu. Mở rộng nơi trú ẩn để ai cũng có chỗ về.' },
};

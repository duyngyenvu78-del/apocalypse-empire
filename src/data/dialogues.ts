/**
 * TẤT CẢ câu thoại hướng dẫn của game nằm ở file này (hiển thị bằng DialogueBox).
 * Muốn sửa lời thoại / thêm người nói: chỉ cần sửa tại đây, không đụng tới giao diện.
 */
import type { TabId } from '@/store/uiStore';

/** Người nói: tên hiển thị + emoji dùng làm ảnh đại diện nhỏ. */
export interface Speaker { name: string; icon: string }

/** [SPEAKERS] Danh sách nhân vật dẫn chuyện. */
export const SPEAKERS = {
  /** Người hướng dẫn chính, xuất hiện ở hướng dẫn tân thủ và nhiệm vụ. */
  guide: { name: 'Chú Hải', icon: '🧔' },
  /** Chủ cửa hàng, chỉ xuất hiện ở tab Cửa hàng. */
  trader: { name: 'Bà Tư', icon: '👵' },
} as const satisfies Record<string, Speaker>;
export type SpeakerId = keyof typeof SPEAKERS;

export interface DialogueLine {
  speaker: SpeakerId;
  text: string;
  /** Các phần tử (thuộc tính data-tour) cần viền sáng khi nói câu này. Không tìm thấy thì bỏ qua câu đó. */
  targets?: string[];
}

/** [TUTORIAL] Hướng dẫn tân thủ: chạy một lần khi vào game lần đầu (xem lại được trong Hồ sơ). */
export const TUTORIAL_LINES: DialogueLine[] = [
  { speaker: 'guide', targets: ['topbar'], text: 'Thanh trên cùng: đồng hồ ngày-đêm, máu, năng lượng, vàng, kim cương và lương thực. Theo dõi chúng thường xuyên.' },
  { speaker: 'guide', targets: ['tab-base'], text: 'Căn cứ: đặt máy phòng thủ quanh rào, xây nông trại và xưởng. Nhớ đặt máy trước khi trời tối!' },
  { speaker: 'guide', targets: ['tab-map'], text: 'Bản đồ: khám phá sương mù, nhặt đồ ở siêu thị, bệnh viện để lấy tài nguyên.' },
  { speaker: 'guide', targets: ['tab-quests'], text: 'Nhiệm vụ: điểm danh, làm nhiệm vụ ngày/tuần. Có chấm đỏ nghĩa là có quà chưa nhận.' },
  { speaker: 'guide', targets: ['tab-inventory', 'tab-idle'], text: 'Túi đồ: mặc và nâng cấp trang bị. Tab Treo: nhận thưởng cả khi bạn vắng mặt.' },
  { speaker: 'guide', targets: ['avatar'], text: 'Avatar: mở Hồ sơ để xem lại Cốt truyện/Hướng dẫn và Đăng xuất.' },
];

/**
 * [OBJECTIVES] Lời dẫn cho từng nhiệm vụ tân thủ (khoá = id trong src/systems/onboarding.ts).
 * Hiện một lần khi nhiệm vụ đó trở thành mục tiêu hiện tại.
 */
export const OBJECTIVE_LINES: Record<string, DialogueLine[]> = {
  firstMachine: [
    { speaker: 'guide', text: 'Nhiệm vụ đầu tiên: đặt một máy phòng thủ. Vào tab Căn cứ → ⚙️ Máy móc, chạm ô ➕ miễn phí trên rào rồi chọn máy.' },
  ],
  firstSeed: [
    { speaker: 'guide', text: 'Tốt lắm! Giờ lo cái bụng: ở Nông trại, chạm ô đất ➕ rồi chọn hạt giống để gieo.' },
  ],
  firstTrip: [
    { speaker: 'guide', text: 'Đi tìm đồ thôi. Mở Bản đồ, chọn điểm gần căn cứ nhất rồi bấm xuất phát.' },
  ],
  firstNight: [
    { speaker: 'guide', text: 'Đêm sắp tới rồi. Nạp đạn cho máy, sửa rào và cố sống sót đến sáng nhé.' },
  ],
  upgrade2: [
    { speaker: 'guide', text: 'Máy mạnh hơn thì sống lâu hơn. Trong ⚙️ Máy móc, bấm ⬆️ Nâng cấp ở một máy lên cấp 2.' },
  ],
};

/** [QUESTS] Lời dẫn khi lần đầu mở tab Nhiệm vụ. */
export const QUEST_LINES: DialogueLine[] = [
  { speaker: 'guide', text: 'Đây là bảng nhiệm vụ. Điểm danh mỗi ngày và làm nhiệm vụ ngày/tuần để nhận quà; nhớ bấm Nhận khi thấy chấm đỏ.' },
];

/** [SHOP] Lời dẫn khi lần đầu mở tab Cửa hàng. */
export const SHOP_LINES: DialogueLine[] = [
  { speaker: 'trader', text: 'Chào mừng đến cửa hàng! Rương, trang bị, vàng và kim cương đều có ở đây.' },
  { speaker: 'trader', text: 'Mỗi ngày có rương miễn phí và ưu đãi xem quảng cáo. Mua gì tốn kim cương thì xem kỹ giá trước nhé.' },
];

/** Nhãn nút trên DialogueBox. */
export const DIALOGUE_UI = { skip: 'Bỏ qua', next: 'Tiếp theo', done: 'Xong' } as const;

/** Tab → lời thoại giới thiệu tab (hiện một lần). */
export const TAB_LINES: Partial<Record<TabId, { key: string; lines: DialogueLine[] }>> = {
  quests: { key: 'quests', lines: QUEST_LINES },
  shop: { key: 'shop', lines: SHOP_LINES },
};

/** Bật/tắt toàn bộ thoại hướng dẫn NPC (Chú Hải, Bà Tư…). false khi đang phát triển/test; đặt true khi phát hành cho người chơi. */
export const SHOW_NPC_TUTORIAL = false;

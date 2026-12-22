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

export interface TutorialStep extends DialogueLine {
  /** Tab được tự mở khi tới bước này (kèm tab con của Căn cứ nếu có). */
  tab: TabId;
  baseSub?: 'farm' | 'work' | 'mach' | 'bld';
}

/**
 * [TUTORIAL] Hướng dẫn tân thủ: tự chạy lần đầu vào game, xem lại ở Cài đặt → "Xem lại hướng dẫn".
 * `targets` chỉ để viền sáng; không tìm thấy phần tử thì câu thoại vẫn hiện.
 */
export const TUTORIAL_LINES: TutorialStep[] = [
  { speaker: 'guide', tab: 'base', targets: ['topbar'], text: 'Nhìn thanh trên cùng trước đã. Đồng hồ cho biết ngày thứ mấy và còn bao lâu thì đổi ngày–đêm; cạnh đó là máu (HP), vàng, kim cương, năng lượng. Lương thực 🥫 hiện khi ở Căn cứ. Đi xa thì nhớ ngó chừng liên tục.' },
  { speaker: 'guide', tab: 'base', baseSub: 'bld', targets: ['tab-base'], text: 'Đây là Căn cứ. Trong mục 🏗️ Công trình có nhà chính (Nhà ở), Tường rào, Kho và trạm Lọc nước (mở từ ngày 8). Bấm ⬆️ Nâng hoặc 🏗️ Xây ở công trình rồi chờ đếm ngược; muốn nhanh thì rút ngắn bằng quảng cáo hoặc Kim cương.' },
  { speaker: 'guide', tab: 'map', targets: ['minimap', 'map-tools'], text: 'Bản đồ: kéo 1 ngón để di chuyển, bấm ＋ － để phóng to, thu nhỏ. Nút 🏠 đứng sau ＋ － đưa camera về nhà; 🏠 đầu tiên thì mở màn Căn cứ. Khung nhỏ phía trên bên trái là minimap: nhìn toàn vùng và chạm để nhảy tới.' },
  { speaker: 'guide', tab: 'map', targets: ['tab-map'], text: 'Chạm một ô rồi bấm "Đi tới đây" để cử đội ra ngoài. Chạm địa điểm để chọn đoàn đi thu thập tài nguyên, hoặc "Tiêu diệt Zombie" nếu nơi đó có ổ xác sống. Muốn mở rộng vùng kiểm soát, mở 🏛️ Lãnh thổ liên minh. Đi là tốn năng lượng đấy.' },
  { speaker: 'guide', tab: 'quests', targets: ['tab-quests'], text: 'Nhiệm vụ: hai thanh mốc thưởng Ngày và Tuần ở trên cùng, làm mới theo giờ Việt Nam. Bấm "Đi" để nhảy tới màn cần làm; xong thì nút chuyển thành "Nhận" màu xanh, bấm để lấy quà.' },
  { speaker: 'trader', tab: 'shop', targets: ['tab-shop'], text: 'Bà là Tư, chủ tiệm đây. 🏗️ Xây dựng bán công trình phụ; 🎨 Trang trí bán đồ làm đẹp căn cứ và Thời trang (có nút 👁 Xem thử). Đồ trang trí chỉ để ngắm, mua gì bà cũng hỏi xác nhận trước. Đổi nhân vật thì vào Hồ sơ → Chọn nhân vật.' },
  { speaker: 'trader', tab: 'map', text: 'Chọn điểm treo ở nút 🕰️ trên Bản đồ để đội tự kiếm đồ. Thoát game trên 1 phút rồi quay lại là có thưởng chờ nhận; tích tối đa 8 giờ, nâng Kho thì lên tới 12 giờ. Xem quảng cáo được nhân đôi.' },
  { speaker: 'guide', tab: 'map', text: 'Xong rồi đó. Chúc cháu sinh tồn vui vẻ! Muốn nghe lại thì mở ⚙️ Cài đặt, bấm "Xem lại hướng dẫn".' },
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
export const DIALOGUE_UI = { skip: 'Bỏ qua', back: 'Quay lại', next: 'Tiếp theo', done: 'Xong', step: 'Bước' } as const;

/** Tab → lời thoại giới thiệu tab (hiện một lần). */
export const TAB_LINES: Partial<Record<TabId, { key: string; lines: DialogueLine[] }>> = {
  quests: { key: 'quests', lines: QUEST_LINES },
  shop: { key: 'shop', lines: SHOP_LINES },
};

/** Bật/tắt toàn bộ thoại hướng dẫn NPC (Chú Hải, Bà Tư…). đặt false khi cần tắt lúc phát triển/test. */
export const SHOW_NPC_TUTORIAL = true;

import { create } from 'zustand';
import { playSfx, type Sfx } from '@/audio/audio';
import type { NightReport } from '@/systems/clock';
import type { Reveal } from '@/systems/chests';
import type { ChatChannel } from '@/services/remote/types';
import { SHOW_NPC_TUTORIAL } from '@/data/dialogues';

export type TabId = 'idle' | 'base' | 'map' | 'quests' | 'inventory' | 'shop' | 'social' | 'profile';
export interface Toast {
  id: number;
  text: string;
  kind: 'ok' | 'error';
}

interface UiStore {
  tab: TabId;
  /** Đang ở màn chuẩn bị ('prep') hoặc trong trận ('play') chế độ Tiêu diệt Zombie: tab Bản đồ luôn sáng, khóa các tab khác khi đang đánh. */
  raid: 'prep' | 'play' | null;
  setRaid: (r: 'prep' | 'play' | null) => void;
  /** Tab con của màn Căn cứ (để mục tiêu dẫn thẳng tới đúng chỗ). */
  baseSub: 'farm' | 'work' | 'mach' | 'bld';
  toasts: Toast[];
  nightReport: NightReport | null;
  /** Màn "NGÀY X" (ngày sinh tồn mới). null = không chiếu. */
  daySplash: number | null;
  /** Popup "Thu hoạch khi vắng mặt". */
  idlePopup: boolean;
  setIdlePopup: (o: boolean) => void;
  /** Bảng nạp (Cửa hàng nạp) / bảng mua năng lượng. */
  topupOpen: boolean;
  setTopupOpen: (o: boolean) => void;
  energyOpen: boolean;
  setEnergyOpen: (o: boolean) => void;
  /** Khung chat nổi (nút góc màn hình). */
  chatOpen: boolean;
  /** Đang xem lại đoạn mở đầu (từ Cài đặt). */
  introOpen: boolean;
  storyOpen: boolean;
  setStoryOpen: (o: boolean) => void;
  setIntroOpen: (o: boolean) => void;
  setChatOpen: (o: boolean) => void;
  /** Kênh chat muốn mở sẵn (n tăng mỗi lần yêu cầu để ChatPanel đổi kênh dù cùng giá trị). */
  chatTarget: { channel: ChatChannel; n: number };
  openChat: (channel: ChatChannel) => void;
  /** Hướng dẫn spotlight đang chạy (tạm dừng đồng hồ & quái). */
  tutorialOpen: boolean;
  setTutorialOpen: (o: boolean) => void;
  /** Tăng mỗi lần xem lại, dùng làm key để hướng dẫn chạy lại từ Bước 1. */
  tutorialRun: number;
  restartTutorial: () => void;
  /** Tăng mỗi lần đăng xuất để EntryGate quay về màn Đăng nhập. */
  sessionEnd: number;
  endSession: () => void;
  setTab: (t: TabId) => void;
  setBaseSub: (s: 'farm' | 'work' | 'mach' | 'bld') => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  showNightReport: (r: NightReport | null) => void;
  showDaySplash: (d: number | null) => void;
  /** Hiệu ứng lên cấp (level = cấp mới nhất, n = số cấp vừa lên). */
  /** Hiệu ứng mở rương / nhận thưởng (null = đóng). */
  reveal: Reveal | null;
  showReveal: (r: Reveal | null) => void;
  levelUp: { level: number; n: number; seq: number } | null;
  showLevelUp: (level: number, n?: number) => void;
  closeLevelUp: () => void;
  charOpen: boolean;
  setCharOpen: (o: boolean) => void;
}

let toastId = 0;

/** Trạng thái giao diện tạm thời – KHÔNG lưu xuống localStorage. */
/** Chọn tiếng báo lỗi theo nội dung: thiếu kim cương / vàng / hết năng lượng. */
const errorSfx = (t: string): Sfx =>
  /không đủ kim cương/i.test(t) ? 'noGems' : /không đủ vàng/i.test(t) ? 'noCoins' : /hết năng lượng/i.test(t) ? 'energyOut' : 'error';

export const useUiStore = create<UiStore>((set, get) => ({
  tab: 'map',
  raid: null,
  setRaid: (raid) => set(raid ? { raid, tab: 'map' } : { raid }),
  baseSub: 'farm',
  toasts: [],
  nightReport: null,
  daySplash: null,
  idlePopup: false,
  setIdlePopup: (idlePopup) => set({ idlePopup }),
  topupOpen: false,
  setTopupOpen: (topupOpen) => set({ topupOpen }),
  energyOpen: false,
  setEnergyOpen: (energyOpen) => set({ energyOpen }),
  chatOpen: false,
  introOpen: false,
  storyOpen: false,
  setStoryOpen: (storyOpen) => set({ storyOpen }),
  setIntroOpen: (introOpen) => set({ introOpen }),
  setChatOpen: (chatOpen) => set({ chatOpen }),
  chatTarget: { channel: 'world', n: 0 },
  openChat: (channel) => set({ chatOpen: true, chatTarget: { channel, n: get().chatTarget.n + 1 } }),
  tutorialOpen: false,
  setTutorialOpen: (tutorialOpen) => set({ tutorialOpen: SHOW_NPC_TUTORIAL && tutorialOpen }),
  tutorialRun: 0,
  restartTutorial: () => set({ tutorialOpen: SHOW_NPC_TUTORIAL, tutorialRun: get().tutorialRun + 1 }),
  sessionEnd: 0,
  endSession: () => set({
    tab: 'map', raid: null, baseSub: 'farm', toasts: [], nightReport: null, daySplash: null, idlePopup: false, topupOpen: false,
    energyOpen: false, chatOpen: false, introOpen: false, storyOpen: false, tutorialOpen: false, reveal: null, levelUp: null, charOpen: false, sessionEnd: get().sessionEnd + 1,
  }),
  setTab: (tab) => set({ tab }),
  setBaseSub: (baseSub) => set({ baseSub }),
  toast: (text, kind = 'ok') => {
    playSfx(kind === 'error' ? errorSfx(text) : text.includes('💎') ? 'gem' : 'toast');
    const id = ++toastId;
    set({ toasts: [...get().toasts.slice(-2), { id, text, kind }] });
    setTimeout(() => get().dismissToast(id), 2200);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  showNightReport: (nightReport) => set({ nightReport }),
  showDaySplash: (daySplash) => set({ daySplash }),
  reveal: null,
  showReveal: (reveal) => set({ reveal }),
  levelUp: null,
  showLevelUp: (level, n = 1) => set({ levelUp: { level, n, seq: (get().levelUp?.seq ?? 0) + 1 } }),
  closeLevelUp: () => set({ levelUp: null }),
  charOpen: false,
  setCharOpen: (charOpen) => set({ charOpen }),
}));

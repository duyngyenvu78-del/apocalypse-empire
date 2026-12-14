import { create } from 'zustand';
import type { NightReport } from '@/systems/survival';

export type TabId = 'base' | 'map' | 'quests' | 'inventory' | 'shop' | 'social' | 'profile';
export interface Toast {
  id: number;
  text: string;
  kind: 'ok' | 'error';
}

interface UiStore {
  tab: TabId;
  toasts: Toast[];
  nightReport: NightReport | null;
  setTab: (t: TabId) => void;
  toast: (text: string, kind?: Toast['kind']) => void;
  dismissToast: (id: number) => void;
  showNightReport: (r: NightReport | null) => void;
}

let toastId = 0;

/** Trạng thái giao diện tạm thời – KHÔNG lưu xuống localStorage. */
export const useUiStore = create<UiStore>((set, get) => ({
  tab: 'base',
  toasts: [],
  nightReport: null,
  setTab: (tab) => set({ tab }),
  toast: (text, kind = 'ok') => {
    const id = ++toastId;
    set({ toasts: [...get().toasts.slice(-2), { id, text, kind }] });
    setTimeout(() => get().dismissToast(id), 2200);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  showNightReport: (nightReport) => set({ nightReport }),
}));

import type { StateStorage } from 'zustand/middleware';

/**
 * Adapter lưu trữ cho zustand `persist`. Cùng interface `StateStorage` (get/set/remove, có thể async)
 * nên sau này chỉ cần viết `SupabaseStorageAdapter` (đồng bộ save lên cloud) và đổi ở services/index.ts.
 */
export const localStorageAdapter: StateStorage = {
  getItem: (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      // Đóng dấu thời gian khi nội dung save thật sự đổi (để hợp nhất với cloud: bản mới hơn thắng).
      if (key === SAVE_KEY && localStorage.getItem(key) !== value) localStorage.setItem(SAVE_TS_KEY, String(Date.now()));
      localStorage.setItem(key, value);
    } catch {
      /* storage đầy hoặc bị chặn – bỏ qua để game vẫn chạy */
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};

export const SAVE_KEY = 'apocalypse-empire.save';
export const SAVE_TS_KEY = 'apocalypse-empire.save.ts';
export const getSaveTs = (): number => Number(localStorage.getItem(SAVE_TS_KEY)) || 0;
export const setSaveTs = (t: number): void => localStorage.setItem(SAVE_TS_KEY, String(t));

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

import type { StateStorage } from 'zustand/middleware';

/**
 * Adapter lưu trữ cho zustand `persist`. Cùng interface `StateStorage` (get/set/remove, có thể async)
 * nên sau này chỉ cần viết `SupabaseStorageAdapter` (đồng bộ save lên cloud) và đổi ở services/index.ts.
 */
export const localStorageAdapter: StateStorage = {
  getItem: (key) => {
    try {
      return localStorage.getItem(realKey(key));
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      // Đóng dấu thời gian khi nội dung save thật sự đổi (để hợp nhất với cloud: bản mới hơn thắng).
      const k = realKey(key);
      if (key === SAVE_KEY && localStorage.getItem(k) !== value) localStorage.setItem(saveTsKeyOf(), String(Date.now()));
      localStorage.setItem(k, value);
    } catch {
      /* storage đầy hoặc bị chặn – bỏ qua để game vẫn chạy */
    }
  },
  removeItem: (key) => {
    try {
      localStorage.removeItem(realKey(key));
    } catch {
      /* ignore */
    }
  },
};

export const SAVE_KEY = 'apocalypse-empire.save';
export const SAVE_TS_KEY = 'apocalypse-empire.save.ts';

/** Save theo từng tài khoản: "guest" dùng khóa gốc (save có sẵn coi là của khách), tài khoản khác dùng khóa riêng theo userId. */
let activeId = 'guest';
export const setActiveSaveId = (id: string): void => { activeId = id; };
export const saveKeyOf = (id: string = activeId): string => (id === 'guest' ? SAVE_KEY : `${SAVE_KEY}@${id}`);
export const saveTsKeyOf = (id: string = activeId): string => (id === 'guest' ? SAVE_TS_KEY : `${SAVE_TS_KEY}@${id}`);
const realKey = (key: string): string => (key === SAVE_KEY ? saveKeyOf() : key);

export const getSaveTs = (): number => Number(localStorage.getItem(saveTsKeyOf())) || 0;
export const setSaveTs = (t: number): void => localStorage.setItem(saveTsKeyOf(), String(t));

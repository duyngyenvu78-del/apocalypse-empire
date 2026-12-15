import type { PersistStorage, StorageValue } from 'zustand/middleware';
import { SAVE } from '@/core/balance';

/**
 * Adapter lưu trữ cho zustand `persist` (cùng interface nên sau này thay bằng bản Supabase ở services/index.ts).
 * - Gom ghi: tối đa 1 lần / SAVE.saveDebounceMs; sự kiện thật gọi flushSave() để ghi ngay; ẩn tab/đóng trang cũng ghi ngay.
 * - Nhịp đồng hồ (setSaveQuiet) chỉ cập nhật bản chờ ghi, không tự kích hoạt ghi.
 * - Giữ 1 bản sao lưu (`.bak`) là nội dung ngay trước lần ghi gần nhất; parse lỗi thì tự khôi phục từ đó.
 */
export const SAVE_KEY = 'apocalypse-empire.save';
export const SAVE_TS_KEY = 'apocalypse-empire.save.ts';

/** Save theo từng tài khoản: "guest" dùng khóa gốc (save có sẵn coi là của khách), tài khoản khác dùng khóa riêng theo userId. */
let activeId = 'guest';
export const setActiveSaveId = (id: string): void => { flushSave(); activeId = id; };
export const saveKeyOf = (id: string = activeId): string => (id === 'guest' ? SAVE_KEY : `${SAVE_KEY}@${id}`);
export const saveTsKeyOf = (id: string = activeId): string => (id === 'guest' ? SAVE_TS_KEY : `${SAVE_TS_KEY}@${id}`);
const realKey = (key: string): string => (key === SAVE_KEY ? saveKeyOf() : key);

export const getSaveTs = (): number => Number(localStorage.getItem(saveTsKeyOf())) || 0;
export const setSaveTs = (t: number): void => localStorage.setItem(saveTsKeyOf(), String(t));

/* ---------- thông báo cho người chơi (lỗi lưu / khôi phục) ---------- */
type Notifier = (msg: string, kind: 'error' | 'ok') => void;
let notifier: Notifier | null = null;
const queued: [string, 'error' | 'ok'][] = [];
let lastWarn = 0;
export const setSaveNotifier = (n: Notifier): void => { notifier = n; while (queued.length) { const [m, k] = queued.shift()!; n(m, k); } };
const notify = (msg: string, kind: 'error' | 'ok'): void => { if (notifier) notifier(msg, kind); else queued.push([msg, kind]); };

/* ---------- ghi gom ---------- */
let pending: { key: string; tsKey: string; value: StorageValue<unknown> } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let quiet = false;
/** Bật khi cập nhật state do nhịp đồng hồ/máy móc: không kích hoạt ghi (bản chờ vẫn được cập nhật để ghi cùng lần sau). */
export const setSaveQuiet = (on: boolean): void => { quiet = on; };

function writeNow(p: NonNullable<typeof pending>): void {
  try {
    const json = JSON.stringify({ state: p.value.state, version: p.value.version });
    const prev = localStorage.getItem(p.key);
    if (prev === json) return;
    if (prev !== null) { try { localStorage.setItem(`${p.key}.bak`, prev); } catch { /* không đủ chỗ cho bản sao lưu: vẫn thử ghi bản chính */ } }
    localStorage.setItem(p.tsKey, String(Date.now()));
    localStorage.setItem(p.key, json);
  } catch {
    const now = Date.now();
    if (now - lastWarn > SAVE.saveWarnGapMs) { lastWarn = now; notify('⚠️ Không lưu được game (bộ nhớ đầy hoặc bị chặn). Hãy giải phóng dung lượng hoặc xuất sao lưu trong Cài đặt.', 'error'); }
  }
}

/** Ghi ngay bản đang chờ (nếu có). */
export function flushSave(): void {
  clearTimeout(timer); timer = undefined;
  const p = pending; pending = null;
  if (p) writeNow(p);
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
  window.addEventListener('pagehide', flushSave);
}

const parse = (raw: string | null): StorageValue<unknown> | null => {
  if (raw === null) return null;
  const v = JSON.parse(raw) as StorageValue<unknown>;
  if (!v || typeof v !== 'object' || !v.state || typeof v.state !== 'object') throw new Error('bad save');
  return v;
};

/** Phiên bản save chỉ nằm ở `game.version` (do migrateGame ghi); phong bì của persist luôn là 0 để persist không tự migrate. */
export const saveStorage: PersistStorage<unknown> = {
  getItem: (name) => {
    const key = realKey(name);
    try {
      const v = parse(localStorage.getItem(key));
      return v && { state: v.state, version: 0 };
    } catch {
      try {
        const v = parse(localStorage.getItem(`${key}.bak`));
        if (v) {
          try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
          notify('⚠️ Save bị lỗi — đã tự khôi phục từ bản sao lưu gần nhất.', 'ok');
          return { state: v.state, version: 0 };
        }
      } catch { /* bản sao lưu cũng hỏng */ }
      notify('⚠️ Save bị lỗi và không có bản sao lưu — bắt đầu game mới.', 'error');
      return null;
    }
  },
  setItem: (name, value) => {
    const game = (value.state as { game?: { version?: number } }).game;
    pending = { key: realKey(name), tsKey: saveTsKeyOf(), value: { state: value.state, version: game?.version ?? 0 } };
    if (!quiet && !timer) timer = setTimeout(flushSave, SAVE.saveDebounceMs);
  },
  removeItem: (name) => {
    pending = null;
    try { localStorage.removeItem(realKey(name)); } catch { /* ignore */ }
  },
};

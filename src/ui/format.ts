import { PERF } from '@/core/balance';
import type { Resources } from '@/core/types';
import { RESOURCES } from '@/data/resources';

export const fmt = (n: number): string => Math.round(n).toLocaleString('vi-VN');

export const resourceLine = (items: Partial<Resources>): string =>
  (Object.entries(items) as [keyof Resources, number][])
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${RESOURCES[id].icon}${n}`)
    .join(' ');

/** ms → "3g 12p" / "12p 05s". */
export const fmtDur = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}g ${String(m).padStart(2, '0')}p` : `${m}p ${String(s % 60).padStart(2, '0')}s`;
};
export const fmtVnd = (n: number): string => `${n.toLocaleString('vi-VN')}₫`;

/** Máy yếu: ít lõi hoặc ít RAM (dùng chung cho dpr và chế độ đồ họa Tự động). */
export const isWeakDevice = (): boolean => {
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.hardwareConcurrency ?? 8) <= PERF.weakCores || (n.deviceMemory ?? 8) <= PERF.weakMemGb;
};

/** devicePixelRatio dùng chung cho mọi canvas: ≤ 2, ≤ 1.5 trên máy yếu, 1 khi đồ họa Thấp. */
export function getDpr(): number {
  const cap = document.documentElement.dataset.gfx === 'low' ? 1 : isWeakDevice() ? PERF.dprWeak : PERF.dprMax;
  return Math.min(window.devicePixelRatio || 1, cap);
}

/** Toàn màn hình: chỉ dùng khi trình duyệt hỗ trợ; luôn gọi từ thao tác người dùng, bắt lỗi cả Promise. */
export const canFullscreen = (): boolean => typeof document !== 'undefined' && !!(document.fullscreenEnabled || (document as Document & { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled);
export const isStandalone = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const isIOS = (): boolean => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Vào toàn màn hình + khóa ngang (gọi từ thao tác người dùng). Mọi lỗi/không hỗ trợ đều được bỏ qua an toàn. */
export function enterFullscreenLandscape(): void {
  const lock = () => {
    try { void (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape')?.catch(() => {}); } catch { /* không hỗ trợ khóa hướng */ }
  };
  try {
    if (isFullscreenNow() || !document.documentElement.requestFullscreen) { lock(); return; }
    document.documentElement.requestFullscreen().then(lock).catch(() => {});
  } catch { /* trình duyệt chặn: bỏ qua */ }
}
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
export const isFullscreenNow = (): boolean => typeof document !== 'undefined' && !!(document.fullscreenElement || (document as FsDoc).webkitFullscreenElement);
/** Thoát toàn màn hình + mở khóa hướng màn hình (mọi lỗi đều bỏ qua an toàn). */
export function exitFullscreen(): void {
  try { screen.orientation?.unlock?.(); } catch { /* không hỗ trợ mở khóa */ }
  try {
    const d = document as FsDoc;
    const r = d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.();
    void Promise.resolve(r).catch(() => {});
  } catch { /* bỏ qua */ }
}
export function toggleFullscreen(): void {
  if (isFullscreenNow()) { exitFullscreen(); return; }
  enterFullscreenLandscape();
}
/** Đăng ký sự kiện fullscreenchange (kèm webkit) cho useSyncExternalStore. */
export function subscribeFullscreen(cb: () => void): () => void {
  document.addEventListener('fullscreenchange', cb); document.addEventListener('webkitfullscreenchange', cb);
  return () => { document.removeEventListener('fullscreenchange', cb); document.removeEventListener('webkitfullscreenchange', cb); };
}
/** Điện thoại đang cầm dọc: cạnh ngắn < 600px và cao hơn rộng. */

/** Khung game đang bị xoay CSS 90° (điện thoại cầm dọc) — phải khớp media query của .app-landscape-root. */
export const ROT_QUERY = '(orientation: portrait) and (max-width: 900px)';
export const isRotatedStage = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.(ROT_QUERY).matches;
/** Đổi toạ độ chạm (clientX/Y) sang toạ độ cục bộ của phần tử (chưa xoay), kể cả khi khung bị xoay 90°. `rect` = getBoundingClientRect() của phần tử. */
export function mapClientPoint(clientX: number, clientY: number, rect: DOMRect): { x: number; y: number } {
  if (isRotatedStage()) return { x: clientY - rect.top, y: rect.width - (clientX - rect.left) };
  return { x: clientX - rect.left, y: clientY - rect.top };
}
/** Kích thước cục bộ (chưa xoay) của phần tử: hoán đổi rộng/cao khi khung bị xoay 90°. */
export function localSize(el: Element): { width: number; height: number } {
  const r = el.getBoundingClientRect();
  return isRotatedStage() ? { width: r.height, height: r.width } : { width: r.width, height: r.height };
}

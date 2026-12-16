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
export const canFullscreen = (): boolean => typeof document !== 'undefined' && !!document.fullscreenEnabled;
export const isStandalone = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export const isIOS = (): boolean => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
/** Vào toàn màn hình + khóa ngang (gọi từ thao tác người dùng). Mọi lỗi/không hỗ trợ đều được bỏ qua an toàn. */
export function enterFullscreenLandscape(): void {
  const lock = () => {
    try { void (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape')?.catch(() => {}); } catch { /* không hỗ trợ khóa hướng */ }
  };
  try {
    if (document.fullscreenElement || !document.documentElement.requestFullscreen) { lock(); return; }
    document.documentElement.requestFullscreen().then(lock).catch(() => {});
  } catch { /* trình duyệt chặn: bỏ qua */ }
}
export function toggleFullscreen(): void {
  if (document.fullscreenElement) { document.exitFullscreen?.().catch(() => {}); return; }
  enterFullscreenLandscape();
}
/** Điện thoại đang cầm dọc: cạnh ngắn < 600px và cao hơn rộng. */
export const isPortraitPhone = (): boolean => window.innerHeight > window.innerWidth && Math.min(window.innerWidth, window.innerHeight) < 600;

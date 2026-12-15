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

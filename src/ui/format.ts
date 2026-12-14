import type { Resources } from '@/core/types';
import { RESOURCES } from '@/data/resources';

export const fmt = (n: number): string => Math.round(n).toLocaleString('vi-VN');

export const resourceLine = (items: Partial<Resources>): string =>
  (Object.entries(items) as [keyof Resources, number][])
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${RESOURCES[id].icon}${n}`)
    .join(' ');

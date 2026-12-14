import { BALANCE } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources } from '@/core/stateUtils';
import type { CropId, GameState, Plot } from '@/core/types';
import { CROPS } from '@/data/crops';
import { RESOURCES } from '@/data/resources';

export type PlotStatus = 'empty' | 'growing' | 'ready';

/** Cây lớn theo giây ban ngày của đồng hồ game (xem stepClock), cần growDays × growSecPerDay. */
export function plotStatus(p: Plot): { status: PlotStatus; secLeft: number } {
  if (!p.cropId) return { status: 'empty', secLeft: 0 };
  const left = CROPS[p.cropId].growDays * BALANCE.cycle.growSecPerDay - p.grown;
  return left <= 0 ? { status: 'ready', secLeft: 0 } : { status: 'growing', secLeft: Math.ceil(left) };
}

const setPlot = (s: GameState, i: number, plot: Plot): Plot[] => s.plots.map((p, idx) => (idx === i ? plot : p));

export function plant(s: GameState, plotIndex: number, cropId: CropId): Result {
  const plot = s.plots[plotIndex];
  if (!plot) return fail('Ô đất không tồn tại.');
  if (plot.cropId) return fail('Ô đất đang có cây.');
  const crop = CROPS[cropId];
  if (s.gold < crop.seedCost) return fail('Không đủ Vàng mua hạt giống.');
  return ok(
    { ...s, gold: s.gold - crop.seedCost, stats: { ...s.stats, plants: s.stats.plants + 1 }, plots: setPlot(s, plotIndex, { cropId, plantedDay: s.day, grown: 0 }) },
    `${crop.icon} Đã gieo ${crop.name}.`,
  );
}

export function harvest(s: GameState, plotIndex: number): Result {
  const plot = s.plots[plotIndex];
  if (!plot?.cropId) return fail('Không có gì để thu hoạch.');
  if (plotStatus(plot).status !== 'ready') return fail('Cây chưa chín.');
  const crop = CROPS[plot.cropId];
  const gained = Object.entries(crop.yield)
    .map(([id, n]) => `${RESOURCES[id as keyof typeof RESOURCES].icon}${n}`)
    .join(' ');
  return ok(
    {
      ...s,
      resources: addResources(s.resources, crop.yield),
      plots: setPlot(s, plotIndex, { cropId: null, plantedDay: 0, grown: 0 }),
    },
    `Thu hoạch ${crop.name}: ${gained}`,
  );
}

export function nextPlotCost(s: GameState): number | null {
  if (s.plots.length >= BALANCE.plots.max) return null;
  return BALANCE.plots.unlockCost[s.plots.length - BALANCE.plots.initial] ?? null;
}

export function buyPlot(s: GameState): Result {
  const cost = nextPlotCost(s);
  if (cost === null) return fail('Đã mở khóa tối đa.');
  if (s.gold < cost) return fail('Không đủ Vàng.');
  return ok({ ...s, gold: s.gold - cost, plots: [...s.plots, { cropId: null, plantedDay: 0, grown: 0 }] }, 'Đã mở thêm ô đất!');
}

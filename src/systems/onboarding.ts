import { fail, ok, type Result } from '@/core/result';
import { addResources } from '@/core/stateUtils';
import type { GameState, Resources } from '@/core/types';
import { RESOURCES } from '@/data/resources';
import type { TabId } from '@/store/uiStore';

/** Vị trí cần chỉ dẫn: tab chính, tab con của Căn cứ, và phần tử cần nhấp nháy. */
export type GuideTarget = 'slot' | 'plot' | 'upgrade';
export type BaseSub = 'farm' | 'work' | 'mach';

export interface Objective {
  id: string;
  title: string;
  hint: string;
  reward: { gold?: number; gems?: number; resources?: Partial<Resources> };
  /** Nút dẫn nhanh: chuyển tới tab (và tab con của Căn cứ). null = chỉ cần chờ. */
  go: { tab: TabId; sub?: BaseSub; label: string } | null;
  target?: GuideTarget;
  done: (g: GameState) => boolean;
}

/** Chuỗi 5 mục tiêu đầu tiên cho người mới. Tiến độ suy ra từ state (stats/machines/plots), chỉ `claimed` được lưu. */
export const OBJECTIVES: Objective[] = [
  {
    id: 'firstMachine', title: 'Đặt máy phòng thủ đầu tiên', hint: 'Mở tab ⚙️ Máy móc, chạm ô ➕ miễn phí trên rào rồi chọn máy.',
    reward: { gold: 50, resources: { ammo: 10 } }, go: { tab: 'base', sub: 'mach', label: 'Tới Máy móc' }, target: 'slot',
    done: (g) => g.machines.list.length >= 1,
  },
  {
    id: 'firstSeed', title: 'Gieo 1 hạt giống ở Nông trại', hint: 'Chạm ô đất ➕ rồi chọn hạt giống.',
    reward: { gold: 30, resources: { medicine: 1 } }, go: { tab: 'base', sub: 'farm', label: 'Tới Nông trại' }, target: 'plot',
    done: (g) => g.stats.plants >= 1,
  },
  {
    id: 'firstTrip', title: 'Đi 1 điểm gần nhà trên Bản đồ', hint: 'Chọn điểm gần căn cứ nhất rồi bấm xuất phát.',
    reward: { gold: 60 }, go: { tab: 'map', label: 'Mở Bản đồ' },
    done: (g) => g.stats.trips >= 1,
  },
  {
    id: 'firstNight', title: 'Sống sót qua đêm đầu tiên', hint: 'Nạp đạn cho máy, sửa rào và chờ trời sáng.',
    reward: { gold: 100, gems: 10 }, go: null,
    done: (g) => g.stats.nights >= 1,
  },
  {
    id: 'upgrade2', title: 'Nâng 1 máy lên cấp 2', hint: 'Trong ⚙️ Máy móc, bấm ⬆️ Nâng cấp ở một máy.',
    reward: { resources: { fragEpic: 1 } }, go: { tab: 'base', sub: 'mach', label: 'Tới Máy móc' }, target: 'upgrade',
    done: (g) => g.machines.list.some((m) => m.level >= 2),
  },
];

export interface ObjectiveView { def: Objective; index: number; total: number; done: boolean }

/** Mục tiêu hiện tại; null khi đã nhận hết. */
export function currentObjective(g: GameState): ObjectiveView | null {
  const index = g.onboarding.claimed;
  const def = OBJECTIVES[index];
  return def ? { def, index, total: OBJECTIVES.length, done: def.done(g) } : null;
}

export const rewardText = (r: Objective['reward']): string =>
  [r.gold ? `🪙${r.gold}` : '', r.gems ? `💎${r.gems}` : '', ...Object.entries(r.resources ?? {}).map(([id, n]) => `${RESOURCES[id as keyof typeof RESOURCES].icon}${n}`)].filter(Boolean).join(' ');

export function claimObjective(s: GameState): Result {
  const cur = currentObjective(s);
  if (!cur) return fail('Đã hoàn thành mọi mục tiêu.');
  if (!cur.done) return fail('Chưa hoàn thành mục tiêu.');
  const r = cur.def.reward;
  return ok(
    {
      ...s,
      gold: s.gold + (r.gold ?? 0),
      gems: s.gems + (r.gems ?? 0),
      resources: r.resources ? addResources(s.resources, r.resources) : s.resources,
      onboarding: { ...s.onboarding, claimed: s.onboarding.claimed + 1 },
    },
    `🎯 Hoàn thành: ${cur.def.title} (${rewardText(r)})`,
  );
}

/** Phần tử cần nhấp nháy ở bước hiện tại (chỉ khi chưa xong bước). */
export function guideOf(g: GameState): { target?: GuideTarget; tab?: TabId; sub?: BaseSub } {
  const cur = currentObjective(g);
  if (!cur || cur.done) return {};
  return { target: cur.def.target, tab: cur.def.go?.tab, sub: cur.def.go?.sub };
}

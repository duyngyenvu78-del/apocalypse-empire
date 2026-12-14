import { QUESTS, type QuestDef, type QuestMetric } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources } from '@/core/stateUtils';
import type { GameState } from '@/core/types';

/** Ngày địa phương (YYYY-MM-DD): nhiệm vụ làm mới lúc 0h theo giờ máy người chơi. */
export const questDayKey = (now = Date.now()): string => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Trạng thái nhiệm vụ của hôm nay (qua ngày → trống). */
export function questsToday(s: GameState, now = Date.now()): GameState['quests'] {
  return s.quests.date === questDayKey(now) ? s.quests : { date: questDayKey(now), progress: {}, claimed: [] };
}

export interface QuestView { def: QuestDef; progress: number; done: boolean; claimed: boolean }
export const questViews = (s: GameState, now = Date.now()): QuestView[] => {
  const q = questsToday(s, now);
  return QUESTS.map((def) => {
    const progress = Math.min(def.target, q.progress[def.id] ?? 0);
    return { def, progress, done: progress >= def.target, claimed: q.claimed.includes(def.id) };
  });
};

/** Lượng tăng của từng chỉ số giữa hai trạng thái (suy ra từ state, không cần móc vào từng hệ thống). */
function deltas(a: GameState, b: GameState): Record<QuestMetric, number> {
  const harvested = b.plots.filter((p, i) => a.plots[i]?.cropId && !p.cropId).length;
  return {
    kills: Math.max(0, b.stats.kills - a.stats.kills),
    expeditions: Math.max(0, b.stats.expeditions - a.stats.expeditions),
    days: Math.max(0, b.day - a.day),
    harvest: harvested,
  };
}

/** Cập nhật tiến độ nhiệm vụ sau mỗi thay đổi state. */
export function trackQuests(before: GameState, after: GameState, now = Date.now()): GameState {
  const d = deltas(before, after);
  const q = questsToday(after, now);
  const rolled = q !== after.quests;
  if (!rolled && QUESTS.every((def) => d[def.metric] === 0)) return after;
  const progress = { ...q.progress };
  for (const def of QUESTS) progress[def.id] = Math.min(def.target, (progress[def.id] ?? 0) + d[def.metric]);
  return { ...after, quests: { ...q, progress } };
}

export function claimQuest(s: GameState, id: string, now = Date.now()): Result {
  const def = QUESTS.find((q) => q.id === id);
  if (!def) return fail('Nhiệm vụ không tồn tại.');
  const q = questsToday(s, now);
  if (q.claimed.includes(id)) return fail('Đã nhận thưởng rồi.');
  if ((q.progress[id] ?? 0) < def.target) return fail('Chưa hoàn thành nhiệm vụ.');
  const r = def.reward;
  return ok(
    {
      ...s,
      gold: s.gold + (r.gold ?? 0),
      gems: s.gems + (r.gems ?? 0),
      resources: r.resources ? addResources(s.resources, r.resources) : s.resources,
      quests: { ...q, claimed: [...q.claimed, id] },
    },
    `Nhận thưởng: ${def.title}`,
  );
}

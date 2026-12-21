import { ACHIEVEMENTS, DAILY_MILESTONES, WEEKLY_MILESTONES, QUESTS, WEEKLY_QUESTS, levelOfXp, type AchDef, type AchMetric, type QuestDef, type QuestMetric, type QuestReward } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import type { GameState } from '@/core/types';
import { dayKeyOf, weekKeyOf } from './clock';
import { grantReward, type Drop } from './chests';

/** Nhiệm vụ làm mới theo dayKey thật (ngày địa phương, 0h giờ máy người chơi). */
export const questDayKey = dayKeyOf;

/** Kết quả có kèm danh sách đồ nhận (để hiện hiệu ứng mở rương). */
export type DropResult = Result & { drops?: Drop[] };

/** Trạng thái nhiệm vụ của hôm nay (qua ngày → trống). */
export function questsToday(s: GameState, now = Date.now()): GameState['quests'] {
  return s.quests.date === questDayKey(now) ? s.quests : { date: questDayKey(now), progress: {}, claimed: [], ms: [] };
}
/** Trạng thái nhiệm vụ tuần này (qua tuần → trống). */
export function questsWeek(s: GameState, now = Date.now()): GameState['questsWeek'] {
  return s.questsWeek.week === weekKeyOf(now) ? s.questsWeek : { week: weekKeyOf(now), progress: {}, claimed: [] };
}

export interface QuestView { def: QuestDef; progress: number; done: boolean; claimed: boolean }
const viewsOf = (defs: QuestDef[], q: { progress: Record<string, number>; claimed: string[] }): QuestView[] =>
  defs.map((def) => {
    const progress = Math.min(def.target, q.progress[def.id] ?? 0);
    return { def, progress, done: progress >= def.target, claimed: q.claimed.includes(def.id) };
  });
export const questViews = (s: GameState, now = Date.now()): QuestView[] => viewsOf(QUESTS, questsToday(s, now));
export const weeklyViews = (s: GameState, now = Date.now()): QuestView[] => viewsOf(WEEKLY_QUESTS, questsWeek(s, now));

export const achValue = (s: GameState, m: AchMetric): number => {
  switch (m) {
    case 'kills': return s.stats.kills;
    case 'expeditions': return s.stats.expeditions;
    case 'raids': return Object.values(s.raidClears).reduce<number>((a, b) => a + (b ?? 0), 0);
    case 'bestDay': return Math.max(s.bestDay, s.day);
    case 'level': return levelOfXp(s.xp).level;
    case 'crafts': return s.stats.crafts;
    case 'plants': return s.stats.plants;
    case 'struct': return s.fenceLv + s.houseLv + Object.values(s.buildings.levels).reduce<number>((a, b) => a + (b ?? 0), 0);
  }
};
export interface AchView { def: AchDef; progress: number; done: boolean; claimed: boolean }
export const achViews = (s: GameState): AchView[] =>
  ACHIEVEMENTS.map((def) => {
    const progress = Math.min(def.target, achValue(s, def.metric));
    return { def, progress, done: progress >= def.target, claimed: s.achv.includes(def.id) };
  });

export interface MilestoneView { at: number; icon: string; reward: QuestReward; done: boolean; claimed: boolean }
export const milestoneViews = (s: GameState, now = Date.now()): MilestoneView[] => {
  const q = questsToday(s, now), n = questViews(s, now).filter((v) => v.done).length;
  return DAILY_MILESTONES.map((m) => ({ ...m, done: n >= m.at, claimed: (q.ms ?? []).includes(m.at) }));
};
export const weeklyMilestoneViews = (s: GameState, now = Date.now()): MilestoneView[] => {
  const q = questsWeek(s, now), n = weeklyViews(s, now).filter((v) => v.done).length;
  return WEEKLY_MILESTONES.map((m) => ({ ...m, done: n >= m.at, claimed: (q.ms ?? []).includes(m.at) }));
};

/** Tổng số mục đã xong chưa nhận (chấm đỏ trên tab). */
export const claimableCount = (s: GameState, now = Date.now()): number =>
  questViews(s, now).filter((v) => v.done && !v.claimed).length +
  weeklyViews(s, now).filter((v) => v.done && !v.claimed).length +
  achViews(s).filter((v) => v.done && !v.claimed).length +
  milestoneViews(s, now).filter((v) => v.done && !v.claimed).length +
  weeklyMilestoneViews(s, now).filter((v) => v.done && !v.claimed).length;

/** Lượng tăng của từng chỉ số giữa hai trạng thái (suy ra từ state, không cần móc vào từng hệ thống). */
function deltas(a: GameState, b: GameState): Record<QuestMetric, number> {
  const harvested = b.plots.filter((p, i) => a.plots[i]?.cropId && !p.cropId).length;
  const sum = (o: Partial<Record<string, number>>): number => Object.values(o).reduce<number>((x, y) => x + (y ?? 0), 0);
  const lv = (g: GameState) => g.fenceLv + g.houseLv + sum(g.buildings.levels);
  return {
    kills: Math.max(0, b.stats.kills - a.stats.kills),
    expeditions: Math.max(0, b.stats.expeditions - a.stats.expeditions),
    days: Math.max(0, b.day - a.day),
    harvest: harvested,
    raids: Math.max(0, sum(b.raidClears) - sum(a.raidClears)),
    upgrades: Math.max(0, lv(b) - lv(a)),
    spend: Math.max(0, a.gold - b.gold),
    crafts: Math.max(0, b.stats.crafts - a.stats.crafts),
    nights: Math.max(0, b.stats.nights - a.stats.nights),
  };
}

/** Cập nhật tiến độ nhiệm vụ ngày + tuần sau mỗi thay đổi state. */
export function trackQuests(before: GameState, after: GameState, now = Date.now()): GameState {
  const d = deltas(before, after);
  const q = questsToday(after, now), w = questsWeek(after, now);
  const rolled = q !== after.quests || w !== after.questsWeek;
  const any = Object.values(d).some((v) => v > 0);
  if (!rolled && !any) return after;
  const bump = (defs: QuestDef[], prog: Record<string, number>) => {
    const progress = { ...prog };
    for (const def of defs) progress[def.id] = Math.min(def.target, (progress[def.id] ?? 0) + d[def.metric]);
    return progress;
  };
  return { ...after, quests: { ...q, progress: bump(QUESTS, q.progress) }, questsWeek: { ...w, progress: bump(WEEKLY_QUESTS, w.progress) } };
}

function claimOne(s: GameState, id: string, now: number): { state: GameState; reward: QuestReward; title: string } | string {
  const daily = QUESTS.find((x) => x.id === id), weekly = WEEKLY_QUESTS.find((x) => x.id === id), a = ACHIEVEMENTS.find((x) => x.id === id);
  const m = /^m_(\d+)$/.exec(id) ? DAILY_MILESTONES.find((x) => `m_${x.at}` === id) : undefined;
  const wm = /^wm_(\d+)$/.exec(id) ? WEEKLY_MILESTONES.find((x) => `wm_${x.at}` === id) : undefined;
  if (wm) {
    const q = questsWeek(s, now);
    if ((q.ms ?? []).includes(wm.at)) return 'Đã nhận mốc này rồi.';
    if (weeklyViews(s, now).filter((v) => v.done).length < wm.at) return 'Chưa đủ nhiệm vụ để mở mốc.';
    return { state: { ...s, questsWeek: { ...q, ms: [...(q.ms ?? []), wm.at] } }, reward: wm.reward, title: `Rương tuần (${wm.at} nhiệm vụ)` };
  }
  if (daily) {
    const q = questsToday(s, now);
    if (q.claimed.includes(id)) return 'Đã nhận thưởng rồi.';
    if ((q.progress[id] ?? 0) < daily.target) return 'Chưa hoàn thành nhiệm vụ.';
    return { state: { ...s, quests: { ...q, claimed: [...q.claimed, id] } }, reward: daily.reward, title: daily.title };
  }
  if (weekly) {
    const q = questsWeek(s, now);
    if (q.claimed.includes(id)) return 'Đã nhận thưởng rồi.';
    if ((q.progress[id] ?? 0) < weekly.target) return 'Chưa hoàn thành nhiệm vụ.';
    return { state: { ...s, questsWeek: { ...q, claimed: [...q.claimed, id] } }, reward: weekly.reward, title: weekly.title };
  }
  if (a) {
    if (s.achv.includes(id)) return 'Đã nhận thưởng rồi.';
    if (achValue(s, a.metric) < a.target) return 'Chưa đạt thành tựu.';
    return { state: { ...s, achv: [...s.achv, id] }, reward: a.reward, title: a.title };
  }
  if (m) {
    const q = questsToday(s, now);
    if ((q.ms ?? []).includes(m.at)) return 'Đã nhận mốc này rồi.';
    if (questViews(s, now).filter((v) => v.done).length < m.at) return 'Chưa đủ nhiệm vụ để mở mốc.';
    return { state: { ...s, quests: { ...q, ms: [...(q.ms ?? []), m.at] } }, reward: m.reward, title: `Rương ngày (${m.at} nhiệm vụ)` };
  }
  return 'Nhiệm vụ không tồn tại.';
}

export function claimQuest(s: GameState, id: string, now = Date.now()): DropResult {
  const r = claimOne(s, id, now);
  if (typeof r === 'string') return fail(r);
  const g = grantReward(r.state, r.reward);
  return { ...ok(g.state, `Nhận thưởng: ${r.title}`), drops: g.drops };
}

/** Nhận mọi phần thưởng đã xong (ngày + mốc + tuần + thành tựu). */
export function claimAllQuests(s: GameState, now = Date.now()): DropResult {
  const ids = [
    ...questViews(s, now).filter((v) => v.done && !v.claimed).map((v) => v.def.id),
    ...milestoneViews(s, now).filter((v) => v.done && !v.claimed).map((v) => `m_${v.at}`),
    ...weeklyViews(s, now).filter((v) => v.done && !v.claimed).map((v) => v.def.id),
    ...weeklyMilestoneViews(s, now).filter((v) => v.done && !v.claimed).map((v) => `wm_${v.at}`),
    ...achViews(s).filter((v) => v.done && !v.claimed).map((v) => v.def.id),
  ];
  if (!ids.length) return fail('Chưa có phần thưởng nào để nhận.');
  let cur = s;
  const drops: Drop[] = [];
  for (const id of ids) {
    const r = claimOne(cur, id, now);
    if (typeof r === 'string') continue;
    const g = grantReward(r.state, r.reward);
    cur = g.state;
    drops.push(...g.drops);
  }
  return { ...ok(cur, `Đã nhận ${ids.length} phần thưởng!`), drops };
}

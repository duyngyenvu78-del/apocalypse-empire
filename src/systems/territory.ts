import { MOCK, TERRITORY as T } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { seededRng } from '@/core/rng';
import { addResources } from '@/core/stateUtils';
import type { GameState, ResourceId, TerritoryState } from '@/core/types';
import { STRATEGIC_POINTS, idx, territoryAt, type Poi } from '@/data/worldMap';
import { weekStartOf } from './clock';
import type { BotScore } from '@/services/remote/types';

export const initialTerritory = (): TerritoryState => ({ weekId: 0, allianceId: null, allianceName: '', contrib: {}, supplied: {}, last: null });

/* ---------- tuần ---------- */
export const weekIdAt = (now = Date.now()): number => Math.round((weekStartOf(now) - T.weekEpoch) / T.weekMs) + 1;
export const weekEndsAt = (weekId: number): number => T.weekEpoch + weekId * T.weekMs;

/** Điểm bot trong tuần: xác định theo (tuần, điểm, bot) nên không cần lưu; tăng tuyến tính theo giờ đã trôi qua. */
export function botBoard(weekId: number, now = Date.now()): Record<string, BotScore[]> {
  const hours = Math.max(0, Math.min(T.weekMs, now - (weekEndsAt(weekId) - T.weekMs))) / 3_600_000;
  const out: Record<string, BotScore[]> = {};
  T.points.forEach((sp, pi) => {
    out[sp.id] = T.bots.map((b, bi) => {
      const jitter = 1 + (seededRng(weekId * 1009 + pi * 31 + bi * 7 + 1)() * 2 - 1) * T.botJitter;
      return { id: b.id, name: MOCK.alliances.find((a) => a.id === b.id)?.name ?? b.id, score: Math.floor(b.rate * jitter * hours) };
    });
  });
  return out;
}

export interface Standing extends BotScore { mine: boolean }
export const myAllianceId = (t: TerritoryState): string => t.allianceId ?? 'mine';
export const myAllianceName = (t: TerritoryState): string => t.allianceName || T.mine.name;

/** Xếp hạng một điểm: bot + liên minh người chơi (cộng đóng góp của bạn). */
export function standingsOf(t: TerritoryState, bots: readonly BotScore[], pointId: string): Standing[] {
  const mid = myAllianceId(t), mine = t.contrib[pointId] ?? 0;
  const list: Standing[] = bots.map((b) => ({ ...b, mine: b.id === mid, score: b.score + (b.id === mid ? mine : 0) }));
  if (!list.some((r) => r.mine)) list.push({ id: mid, name: myAllianceName(t), score: mine, mine: true });
  return list.sort((a, b) => b.score - a.score || Number(a.mine) - Number(b.mine));
}

/** Ô (x, y) thuộc lãnh thổ liên minh của người chơi (hoặc lãnh thổ riêng) → được thưởng tốc độ. */
export function inMyTerritory(x: number, y: number, allianceId: string | null): boolean {
  const t = territoryAt(x, y);
  return !!t && (t.allianceId === 'mine' || t.allianceId === allianceId);
}

/* ---------- đóng góp ---------- */
const bump = (t: TerritoryState, pointId: string, pts: number): TerritoryState => ({ ...t, contrib: { ...t.contrib, [pointId]: (t.contrib[pointId] ?? 0) + pts } });

/** Dọn tổ quái: cộng điểm cho mọi điểm chiến lược trong bán kính. */
export function nestContribution(t: TerritoryState, nest: Poi, zoneLevel: number): { territory: TerritoryState; points: number } {
  let n = t, total = 0;
  const pts = T.nestPoints * zoneLevel;
  for (const sp of STRATEGIC_POINTS) {
    if (Math.hypot(sp.x - nest.x, sp.y - nest.y) > T.nearNest) continue;
    n = bump(n, sp.id, pts); total += pts;
  }
  return { territory: n, points: total };
}

export const supplyLeft = (t: TerritoryState, pointId: string): number => Math.max(0, T.supplyCap - (t.supplied[pointId] ?? 0));

/** Tiếp tế tài nguyên cho điểm chiến lược (phải đã khám phá). Có trần mỗi tuần. */
export function supplyPoint(s: GameState, pointId: string, res: ResourceId): Result {
  const sp = STRATEGIC_POINTS.find((p) => p.id === pointId), per = T.supplyPoints[res];
  if (!sp || !per) return fail('Không thể tiếp tế bằng thứ này.');
  if (!s.world.explored.includes(idx(sp.x, sp.y))) return fail('Điểm này còn trong sương mù.');
  const left = supplyLeft(s.territory, pointId);
  if (left <= 0) return fail('Điểm này đã nhận đủ tiếp tế tuần này.');
  const units = Math.min(T.supplyBatch, Math.ceil(left / per));
  if (s.resources[res] < units) return fail('Không đủ tài nguyên.');
  const pts = Math.min(left, units * per);
  const t = bump(s.territory, pointId, pts);
  return ok({ ...s, resources: addResources(s.resources, { [res]: units }, -1), territory: { ...t, supplied: { ...t.supplied, [pointId]: (t.supplied[pointId] ?? 0) + pts } } }, `🏛️ Tiếp tế ${sp.name}: +${pts} điểm`);
}

/* ---------- chốt tuần ---------- */
export const needsWeeklyReset = (s: GameState, now = Date.now()): boolean => s.territory.weekId !== weekIdAt(now);

/**
 * Hết tuần: chốt chủ từng điểm, phát thưởng nếu liên minh bạn thắng và bạn đóng góp đủ, rồi reset điểm tuần.
 * `finalBoard` = điểm bot cuối tuần cũ (từ TerritoryService.board). Gọi an toàn nhiều lần.
 */
export function checkWeeklyReset(s: GameState, now: number, finalBoard: Record<string, BotScore[]>): GameState {
  const cur = weekIdAt(now), t = s.territory;
  if (t.weekId === cur) return s;
  if (t.weekId === 0) return { ...s, territory: { ...t, weekId: cur } };
  const holders: Record<string, { id: string; name: string }> = {};
  const won: string[] = [];
  let resources = s.resources, gold = s.gold, owned = s.cosmetics.owned;
  const gained: string[] = [];
  for (const sp of T.points) {
    const top = standingsOf(t, finalBoard[sp.id] ?? [], sp.id)[0];
    if (!top || top.score <= 0) continue;
    holders[sp.id] = { id: top.id, name: top.name };
    if (top.mine && (t.contrib[sp.id] ?? 0) >= T.minContribToReward) {
      won.push(sp.id);
      resources = addResources(resources, sp.reward);
      gold += sp.gold;
      gained.push(sp.name);
    }
  }
  let message = 'Tuần mới bắt đầu. Liên minh bạn không chiếm được điểm nào tuần trước.';
  if (won.length) {
    const first = !owned.includes(T.frameId);
    if (first) owned = [...owned, T.frameId];
    message = `🏛️ Chốt tuần: liên minh bạn chiếm ${gained.join(', ')}. Đã nhận thưởng${first ? ' + Khung Chiếm Giữ' : ''}!`;
  }
  return {
    ...s, resources, gold, cosmetics: { ...s.cosmetics, owned },
    territory: { ...t, weekId: cur, contrib: {}, supplied: {}, last: { weekId: t.weekId, holders, won, message } },
  };
}


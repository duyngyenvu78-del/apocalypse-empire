import { BALANCE, houseCapOf } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, toLeaderboardEntry } from '@/core/stateUtils';
import type { GameState } from '@/core/types';
import { fxHousing, fxRadioJoin } from './buildings';
import { combatOf } from './gear';
import type { LeaderboardEntry } from '@/services/remote/types';
import { defensePower } from './machines';

export type SurvivorRole = 'workers' | 'guards';

/** Số dân tối đa: tăng khi mở thêm ô máy và nâng Tháp quan sát. */
export const survivorCap = (g: GameState): number => {
  const S = BALANCE.survivors, extraSlots = Math.max(0, g.machines.open.length - BALANCE.machines.slotsInitial);
  return S.capBase + Math.floor(extraSlots / S.slotsPerCap) + g.world.tower * S.capPerTower + fxHousing(g) + houseCapOf(g.houseLv);
};
export const idleSurvivors = (g: GameState): number => g.survivors.count - g.survivors.workers - g.survivors.guards;
/** Số Tháp súng đã đặt = số lính canh tối đa. */
export const towerCount = (g: GameState): number => g.machines.list.filter((m) => m.kind === 'tower').length;

export function assignSurvivor(g: GameState, role: SurvivorRole, delta: 1 | -1): Result {
  const s = g.survivors;
  if (delta > 0) {
    if (idleSurvivors(g) <= 0) return fail('Không còn người rảnh.');
    if (role === 'guards' && s.guards >= towerCount(g)) return fail('Mỗi Tháp súng chỉ cần 1 lính canh. Hãy xây thêm tháp.');
  } else if (s[role] <= 0) return fail('Không có ai để rút về.');
  return ok({ ...g, survivors: { ...s, [role]: s[role] + delta } });
}

/**
 * Cuối đêm: người đi làm mang đồ về, cả nhóm ăn (chỉ phần lương thực vượt `reserve` của người chơi).
 * Thiếu ăn → có người bỏ đi (rảnh trước, rồi người làm, rồi lính). Đủ ăn & còn chỗ → có thêm người xin vào.
 */
export function settleSurvivors(g: GameState, reserve: number, canJoin = true): { state: GameState; lines: string[] } {
  const S = BALANCE.survivors, sv = g.survivors, lines: string[] = [];
  if (sv.count <= 0 && (!canJoin || survivorCap(g) <= 0)) return { state: g, lines };
  const gotFood = sv.workers * S.workerFood, gotScrap = sv.workers * S.workerScrap;
  let res = addResources(g.resources, { food: gotFood, scrap: gotScrap });
  if (sv.workers > 0) lines.push(`🧑‍🌾 Dân đi làm mang về +${gotFood} 🥫 +${gotScrap} 🔩.`);
  const upkeep = sv.count * S.foodPerNight, paid = Math.min(upkeep, Math.max(0, res.food - reserve)), short = upkeep - paid;
  res = { ...res, food: res.food - paid };
  let { count, workers, guards } = sv;
  if (upkeep > 0) lines.push(`🍞 Dân sống sót ăn ${paid} lương thực.`);
  if (short > 0) {
    const leave = Math.min(count, Math.ceil(short / S.foodPerNight));
    count -= leave;
    workers = Math.min(workers, count);
    guards = Math.min(guards, count - workers);
    lines.push(`😢 Thiếu lương thực: ${leave} người bỏ đi.`);
  } else if (canJoin && count < survivorCap(g)) {
    const add = Math.min(S.joinPerNight + fxRadioJoin(g), survivorCap(g) - count);
    count += add;
    lines.push(`🙋 ${add} người sống sót xin gia nhập (${count}/${survivorCap(g)}).`);
  }
  return { state: { ...g, resources: res, survivors: { count, workers, guards } }, lines };
}

/** Sức mạnh người chơi (hiện cạnh tên ở BXH). */
export const powerOf = (g: GameState): number => {
  const P = BALANCE.power;
  const cb = combatOf(g);
  return Math.round(cb.weapon.atk * P.perAtk + cb.def * P.perGearDef + defensePower(g) * P.perDef + g.survivors.guards * P.perGuard + g.survivors.count * P.perSurvivor + (g.day - 1) * P.perDay);
};

export const leaderboardEntryOf = (g: GameState): LeaderboardEntry => ({ ...toLeaderboardEntry(g), power: powerOf(g) });

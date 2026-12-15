import { BALANCE, RAID, maxHpOf } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, emptyResources } from '@/core/stateUtils';
import type { GameState, Resources } from '@/core/types';
import { RAIDS, type RaidKind } from '@/data/raids';
import { POI_KIND } from '@/data/worldMap';
import { getWeapon } from '@/data/weapons';
import { wearGear } from './gear';

/** Kết quả một lượt vào công trình do RaidScene báo về. */
export interface RaidResult {
  /** leave = rút lui an toàn · dead = gục ngã · clear = hạ Trùm, chinh phục công trình. */
  outcome: 'leave' | 'dead' | 'clear';
  /** Đồ đã cất / quà vượt ải (an toàn) và đồ còn đang cầm (mất một phần nếu thua). */
  banked: Partial<Resources>;
  carried: Partial<Resources>;
  /** Vàng + kinh nghiệm từ quà vượt ải và rương Trùm (luôn được giữ). */
  gold: number;
  xp: number;
  kills: number;
  /** Số ải thường đã vượt (0..3) và đã hạ Trùm chưa. */
  stages: number;
  bossKilled: boolean;
  hp: number;
  ammoUsed: number;
  /** Số vật phẩm tiêu hao đã dùng: id → số lượng. */
  used: Record<string, number>;
  gotHit: boolean;
}

export function startRaid(s: GameState, id: RaidKind): Result {
  if (!RAIDS[id]) return fail('Công trình này chưa có chế độ Tiêu diệt Zombie.');
  if (s.run) return fail('Bạn đang trong một chuyến đi.');
  if (s.day < POI_KIND[id].minDay) return fail(`${POI_KIND[id].label} mở khóa vào Ngày ${POI_KIND[id].minDay}.`);
  if (s.energy < RAID.energy) return fail('Hết năng lượng! Năng lượng tự hồi dần theo thời gian.');
  return ok({ ...s, energy: s.energy - RAID.energy });
}

const scale = (r: Partial<Resources>, k: number): Partial<Resources> =>
  Object.fromEntries(Object.entries(r).map(([id, n]) => [id, Math.floor((n ?? 0) * k)]));

export function settleRaid(s: GameState, id: RaidKind, r: RaidResult): Result {
  if (!RAIDS[id]) return fail('Công trình không hợp lệ.');
  const dead = r.outcome === 'dead', clear = r.outcome === 'clear';
  // Thua: mất một phần đồ đang cầm; đồ đã cất và quà vượt ải được giữ nguyên.
  const loot = addResources(addResources(emptyResources(), r.banked), dead ? scale(r.carried, 1 - RAID.deathLossPct) : r.carried);
  const weapons = { ...s.weapons };
  for (const [wid, n] of Object.entries(r.used)) { weapons[wid] = Math.max(0, (weapons[wid] ?? 0) - n); if (weapons[wid] === 0) delete weapons[wid]; }
  const max = maxHpOf(s.day);
  let next: GameState = {
    ...s,
    weapons,
    gold: s.gold + Math.max(0, Math.round(r.gold)),
    xp: s.xp + Math.max(0, Math.round(r.xp)),
    resources: addResources(s.resources, loot),
    hp: dead ? Math.max(1, Math.round(max * BALANCE.deathHpPct)) : Math.max(1, Math.min(max, Math.round(r.hp))),
    raidClears: clear ? { ...s.raidClears, [id]: (s.raidClears[id] ?? 0) + 1 } : s.raidClears,
    stats: { ...s.stats, kills: s.stats.kills + r.kills, deaths: s.stats.deaths + (dead ? 1 : 0), expeditions: s.stats.expeditions + 1 },
  };
  next = { ...next, resources: { ...next.resources, ammo: Math.max(0, next.resources.ammo - r.ammoUsed) } };
  return ok(wearGear(next, r.kills > 0 || r.ammoUsed > 0, r.gotHit));
}

/** Vật tiêu hao đang có (tối đa RAID.maxItems loại được chọn ở màn chuẩn bị). */
export const raidItemsOf = (s: GameState): string[] =>
  Object.keys(s.weapons).filter((id) => s.weapons[id]! > 0 && getWeapon(id).slot === 'consumable');

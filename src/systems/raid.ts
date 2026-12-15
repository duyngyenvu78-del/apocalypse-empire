import { BALANCE, RAID, maxHpOf } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { type Rng } from '@/core/rng';
import { addResources, emptyResources } from '@/core/stateUtils';
import type { GameState, LocationId, Resources, Run } from '@/core/types';
import { LOCATIONS } from '@/data/locations';
import { RAIDS } from '@/data/raids';
import { getWeapon } from '@/data/weapons';
import { spawnEnemy } from './combat';
import { wearGear } from './gear';

/** Kết quả một lượt vào công trình do RaidScene báo về. */
export interface RaidResult {
  outcome: 'leave' | 'dead' | 'boss';
  /** Đồ đã cất ở điểm thoát (an toàn) và đồ còn đang cầm (mất một phần nếu thua). */
  banked: Partial<Resources>;
  carried: Partial<Resources>;
  kills: number;
  hp: number;
  ammoUsed: number;
  /** Số vật phẩm tiêu hao đã dùng: id → số lượng. */
  used: Record<string, number>;
  gotHit: boolean;
}

export function startRaid(s: GameState, id: LocationId): Result {
  const loc = LOCATIONS[id];
  if (!RAIDS[id]) return fail('Công trình này chưa có chế độ Tiêu diệt Zombie.');
  if (s.run) return fail('Bạn đang trong một chuyến đi.');
  if (s.day < loc.minDay) return fail(`${loc.name} mở khóa vào Ngày ${loc.minDay}.`);
  if (s.energy < RAID.energy) return fail('Hết năng lượng! Năng lượng tự hồi dần theo thời gian.');
  return ok({ ...s, energy: s.energy - RAID.energy });
}

const scale = (r: Partial<Resources>, k: number): Partial<Resources> =>
  Object.fromEntries(Object.entries(r).map(([id, n]) => [id, Math.floor((n ?? 0) * k)]));

export function settleRaid(s: GameState, id: LocationId, r: RaidResult, rng: Rng = Math.random): Result {
  const def = RAIDS[id], loc = LOCATIONS[id];
  if (!def) return fail('Công trình không hợp lệ.');
  const dead = r.outcome === 'dead';
  // Thua: mất một phần đồ đang cầm; đồ đã cất ở điểm thoát được giữ nguyên.
  const loot = addResources(addResources(emptyResources(), r.banked), dead ? scale(r.carried, 1 - RAID.deathLossPct) : r.carried);
  const weapons = { ...s.weapons };
  for (const [wid, n] of Object.entries(r.used)) { weapons[wid] = Math.max(0, (weapons[wid] ?? 0) - n); if (weapons[wid] === 0) delete weapons[wid]; }
  const max = maxHpOf(s.day);
  let next: GameState = {
    ...s,
    weapons,
    resources: addResources(s.resources, loot),
    hp: dead ? Math.max(1, Math.round(max * BALANCE.deathHpPct)) : Math.max(1, Math.min(max, Math.round(r.hp))),
    stats: { ...s.stats, kills: s.stats.kills + r.kills, deaths: s.stats.deaths + (dead ? 1 : 0), expeditions: s.stats.expeditions + (r.outcome === 'boss' ? 0 : 1) },
  };
  next = { ...next, resources: { ...next.resources, ammo: Math.max(0, next.resources.ammo - r.ammoUsed) } };
  next = wearGear(next, r.kills > 0 || r.ammoUsed > 0, r.gotHit);
  if (r.outcome !== 'boss') return ok(next);
  // Boss cuối: dùng giao tranh theo lượt hiện có, chạy tự động (ExpeditionScreen).
  const boss = spawnEnemy(s.day, loc.danger, { boss: true }, rng);
  const run: Run = {
    locationId: id, room: def.rooms.length + 1, totalRooms: def.rooms.length + 1, phase: 'combat', enemy: boss, loot: {}, gold: 0, weaponDrops: [],
    poison: { turns: 0, dmg: 0 }, kills: 0, log: [`🧟 Cửa cuối mở ra... ${boss.icon} ${boss.name} [TRÙM] xuất hiện!`], fx: { seq: 1 }, auto: true,
  };
  return ok({ ...next, run });
}

/** Vật tiêu hao đang có (tối đa RAID.maxItems loại được chọn ở màn chuẩn bị). */
export const raidItemsOf = (s: GameState): string[] =>
  Object.keys(s.weapons).filter((id) => s.weapons[id]! > 0 && getWeapon(id).slot === 'consumable');

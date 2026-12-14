import { BALANCE, TERRITORY, rewardScale } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { chance, randInt, type Rng, seededRng, weightedPick } from '@/core/rng';
import { MONSTERS } from '@/data/monsters';
import { addResources, addWeapon, maxHp } from '@/core/stateUtils';
import type { GameState, WorldReport, WorldState } from '@/core/types';
import { getWeapon } from '@/data/weapons';
import { ZONES } from '@/core/balance';
import { POI_KIND, type Poi, WORLD, idx, zoneAt, zoneIndexAt } from '@/data/worldMap';
import { rollWeaponDrop } from './expedition';
import { inMyTerritory, nestContribution } from './territory';

const W = BALANCE.world;

/** Mở sương mù hình tròn quanh (cx, cy). Trả về mảng mới (không trùng). */
export function reveal(explored: readonly number[], cx: number, cy: number, r: number): number[] {
  const set = new Set(explored);
  for (let y = Math.max(0, cy - r); y <= Math.min(WORLD.rows - 1, cy + r); y++)
    for (let x = Math.max(0, cx - r); x <= Math.min(WORLD.cols - 1, cx + r); x++)
      if (Math.hypot(x - cx, y - cy) <= r + 0.3) set.add(idx(x, y));
  return [...set];
}

export const initialWorld = (): WorldState => ({
  explored: reveal([], WORLD.home.x, WORLD.home.y, W.revealHome),
  march: null,
  report: null,
  poi: {},
  contrib: 0,
  zones: [0],
});

/** Tồn kho hiện tại của điểm (tự hồi khi hết thời gian chờ). */
export function stockOf(w: WorldState, p: Poi, now = Date.now()): { left: number; max: number; readyAt: number } {
  const max = p.kind === 'nest' ? 1 : W.stockBase + p.level;
  const st = w.poi[p.id];
  if (!st || (st.left <= 0 && now >= st.readyAt)) return { left: max, max, readyAt: 0 };
  return { left: st.left, max, readyAt: st.readyAt };
}
export const respawnSec = (p: Poi, mine = false): number => Math.round((W.respawnBase + W.respawnPerLevel * p.level) * (mine ? 1 - TERRITORY.respawnCut : 1));
export const poiInMyTerritory = (s: GameState, p: Poi): boolean => inMyTerritory(p.x, p.y, s.territory.allianceId);

export const distanceOf = (p: Poi): number => Math.hypot(p.x - WORLD.home.x, p.y - WORLD.home.y);
/** `mine`: điểm nằm trong lãnh thổ liên minh của bạn → đi nhanh hơn. */
export const tripSec = (p: Poi, mine = false): number => Math.max(W.minSec, Math.round(distanceOf(p) * W.secPerCell * (mine ? 1 - TERRITORY.tripCut : 1)));
export const tripEnergy = (p: Poi): number => W.energyCost + Math.floor(distanceOf(p) / W.farDistance);
export const dangerOf = (p: Poi, day: number): number => POI_KIND[p.kind].danger * zoneAt(p.x, p.y).danger * (1 + W.dangerPerDay * (day - 1));
export const skullsOf = (danger: number): number => Math.max(1, Math.min(5, Math.round(danger * 1.3)));
export interface Guardian { id: string; name: string; icon: string; count: number }
/** Quái canh giữ điểm: cố định theo điểm (seed theo id), chỉ gồm loại đã xuất hiện ở ngày hiện tại. Tổng số = số trận giao tranh. */
export function guardiansOf(p: Poi, day: number): Guardian[] {
  const total = fightsOf(dangerOf(p, day));
  let h = 7;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rng = seededRng(h);
  const pool = MONSTERS.filter((m) => m.minDay <= day);
  const by = new Map<string, Guardian>();
  for (let i = 0; i < total; i++) {
    const m = weightedPick(rng, pool, (x) => x.weight);
    const g = by.get(m.id);
    if (g) g.count++; else by.set(m.id, { id: m.id, name: m.name, icon: m.icon, count: 1 });
  }
  return [...by.values()];
}
export const isExplored = (w: WorldState, x: number, y: number): boolean => w.explored.includes(idx(x, y));

/** Số trận giao tranh dự kiến theo độ nguy hiểm. */
export const fightsOf = (danger: number): number => (danger >= 3 ? 3 : danger >= 1.8 ? 2 : 1);

export function startTrip(s: GameState, poi: Poi, now = Date.now(), squad: string[] = []): Result {
  const kind = POI_KIND[poi.kind];
  if (s.run) return fail('Bạn đang trong một chuyến đi.');
  if (s.world.march) return fail('Bạn đang trên đường rồi.');
  if (!kind.attackable) return fail('Không thể tấn công điểm này.');
  if (s.day < kind.minDay) return fail(`${kind.label} mở khóa vào Ngày ${kind.minDay}.`);
  if (!isExplored(s.world, poi.x, poi.y)) return fail('Khu vực này còn trong sương mù.');
  if (stockOf(s.world, poi, now).left <= 0) return fail('Điểm này đã cạn, hãy chờ hồi.');
  const cost = tripEnergy(poi);
  if (s.energy < cost) return fail(`Cần ${cost} ⚡ năng lượng.`);
  const sec = tripSec(poi, poiInMyTerritory(s, poi));
  return ok({ ...s, energy: s.energy - cost, stats: { ...s.stats, trips: s.stats.trips + 1 }, world: { ...s.world, report: null, march: { poiId: poi.id, startedAt: now, endsAt: now + sec * 1000, ...(squad.length ? { squad: squad.slice(0, 4) } : {}) } } });
}

/** Đến nơi: giao tranh + nhặt đồ + có thể mất máu (không bao giờ chết, còn tối thiểu 1 máu). */
export function finishTrip(s: GameState, poi: Poi, now = Date.now(), rng: Rng = Math.random): Result {
  const m = s.world.march;
  if (!m || m.poiId !== poi.id) return fail('Không có chuyến đi này.');
  if (now < m.endsAt) return fail('Chưa đến nơi.');
  const kind = POI_KIND[poi.kind];
  const danger = dangerOf(poi, s.day);
  const fights = fightsOf(danger);
  const threat = W.threatBase * danger;
  const winP = Math.max(0.1, Math.min(0.95, 0.5 + (getWeapon(s.equipped).atk - threat) / (2 * threat) + 0.07 * (m.squad?.length ?? 0)));

  let wins = 0, hpLost = 0;
  for (let i = 0; i < fights; i++) {
    if (chance(rng, winP)) wins++;
    else hpLost += Math.round(maxHp(s) * W.injuryPct * danger);
  }
  const hp = Math.max(1, s.hp - hpLost);
  const weak = wins * 2 < fights;
  const zone = zoneAt(poi.x, poi.y);
  const mult = rewardScale(s.day) * kind.rewardMult * zone.reward * (1 + W.levelReward * (poi.level - 1)) * (weak ? W.weakLootMult : 1);

  const loot: Record<string, number> = {};
  for (let i = 0; i < 2 + wins; i++) {
    const e = weightedPick(rng, kind.loot, (l) => l.weight);
    loot[e.resource] = (loot[e.resource] ?? 0) + Math.max(1, Math.round(randInt(rng, e.min, e.max) * mult));
  }
  let gold = 0;
  for (let i = 0; i < wins; i++) gold += Math.round(randInt(rng, kind.gold[0], kind.gold[1]) * rewardScale(s.day) * zone.reward * W.nestGold);
  const weapons = wins > 0 && chance(rng, kind.weaponDropChance) ? [rollWeaponDrop(s.day, rng)] : [];

  const cleared = poi.kind === 'nest' && !weak;
  const contrib = cleared ? W.nestContrib * zone.level : 0;
  const nc = cleared ? nestContribution(s.territory, poi, zone.level) : { territory: s.territory, points: 0 };
  const report: WorldReport = { poiName: poi.name, icon: kind.icon, fights, wins, hpLost: s.hp - hp, gold, loot, weapons, contrib, zoneName: zone.name, strategic: nc.points || undefined };
  // Trừ tồn kho (tổ quái chỉ tính khi dọn được); cạn thì bắt đầu đếm giờ hồi.
  const stock = stockOf(s.world, poi, now);
  const left = poi.kind === 'nest' && !cleared ? stock.left : stock.left - 1;
  const poiState = { ...s.world.poi, [poi.id]: { left, readyAt: left <= 0 ? now + respawnSec(poi, poiInMyTerritory(s, poi)) * 1000 : 0 } };
  // Mở sương mù dọc đường đi + quanh điểm (đi sâu thì mở rộng hơn).
  let explored = s.world.explored;
  const steps = Math.ceil(distanceOf(poi));
  for (let i = 1; i < steps; i++) explored = reveal(explored, Math.round(WORLD.home.x + ((poi.x - WORLD.home.x) * i) / steps), Math.round(WORLD.home.y + ((poi.y - WORLD.home.y) * i) / steps), W.revealPath);
  explored = reveal(explored, poi.x, poi.y, W.revealPoi + W.revealPerZone * zoneIndexAt(poi.x, poi.y));
  const zi = ZONES.indexOf(zone);
  const zones = s.world.zones.includes(zi) ? s.world.zones : [...s.world.zones, zi];
  let weaponsOwned = s.weapons;
  for (const id of weapons) weaponsOwned = addWeapon(weaponsOwned, id);
  return ok({
    ...s,
    hp,
    gold: s.gold + gold,
    resources: addResources(s.resources, loot),
    weapons: weaponsOwned,
    territory: nc.territory,
    stats: { ...s.stats, kills: s.stats.kills + wins, expeditions: s.stats.expeditions + 1 },
    world: { explored, march: null, report, poi: poiState, contrib: s.world.contrib + contrib, zones },
  });
}

export const dismissReport = (s: GameState): Result => ok({ ...s, world: { ...s.world, report: null } });

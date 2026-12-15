import { BALANCE, TERRITORY, rewardScale } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { chance, randInt, type Rng, seededRng, weightedPick } from '@/core/rng';
import { MONSTERS } from '@/data/monsters';
import { addResources, addWeapon, maxHp } from '@/core/stateUtils';
import type { GameState, WorldReport, WorldState } from '@/core/types';
import { fxRadioTrip } from './buildings';
import { zoneLockError } from './progress';
import { combatOf } from './gear';
import { ZONES } from '@/core/balance';
import { OFFLINE_POIS, POI_KIND, type Poi, WORLD, idx, routeFrom, routeTo, zoneAt, zoneIndexAt } from '@/data/worldMap';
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

/** Mở khám phá bán kính r và tín hiệu bán kính r + signalExtra + tầm tháp. */
export function revealAll(w: Pick<WorldState, 'explored' | 'seen' | 'tower'>, cx: number, cy: number, r: number): { explored: number[]; seen: number[] } {
  return { explored: reveal(w.explored, cx, cy, r), seen: reveal(w.seen, cx, cy, r + W.signalExtra + w.tower * W.towerRadius) };
}
/** Nới vùng `cells` thêm r ô (dùng khi nâng cấp save cũ chưa có lớp tín hiệu). */
export function dilate(cells: readonly number[], r: number): number[] {
  const out = new Set(cells);
  for (const c of cells) {
    const cx = c % WORLD.cols, cy = Math.floor(c / WORLD.cols);
    for (let y = Math.max(0, cy - r); y <= Math.min(WORLD.rows - 1, cy + r); y++)
      for (let x = Math.max(0, cx - r); x <= Math.min(WORLD.cols - 1, cx + r); x++)
        if (Math.hypot(x - cx, y - cy) <= r + 0.3) out.add(idx(x, y));
  }
  return [...out];
}

export const initialWorld = (): WorldState => ({
  ...revealAll({ explored: [], seen: [], tower: 0 }, WORLD.home.x, WORLD.home.y, W.revealHome),
  tower: 0,
  march: null,
  report: null,
  poi: {},
  contrib: 0,
  zones: [0],
  partyPos: { x: WORLD.home.x, y: WORLD.home.y },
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

type Pt = { x: number; y: number };
export const distanceOf = (p: Pt): number => Math.hypot(p.x - WORLD.home.x, p.y - WORLD.home.y);
/** Chi phí lộ trình A* (ô quy đổi theo địa hình); không có đường thì dùng đường chim bay ×1.5. */
export const routeCost = (p: Pt, from?: Pt): number => (from ? routeFrom(from.x, from.y, p.x, p.y) : routeTo(p.x, p.y))?.cost ?? Math.hypot(p.x - (from ?? WORLD.home).x, p.y - (from ?? WORLD.home).y) * 1.5;
export const partyOf = (w: Pick<WorldState, 'partyPos'>): Pt => w.partyPos ?? WORLD.home;
export const isAtHome = (w: Pick<WorldState, 'partyPos'>): boolean => partyOf(w).x === WORLD.home.x && partyOf(w).y === WORLD.home.y;
/** `mine`: điểm nằm trong lãnh thổ liên minh của bạn → đi nhanh hơn. */
export const tripSec = (p: Pt, mine = false, radio = 0, from?: Pt): number => Math.max(W.minSec, Math.round(routeCost(p, from) * W.secPerCell * (mine ? 1 - TERRITORY.tripCut : 1) * (1 - radio)));
export const tripEnergy = (p: Pt, from?: Pt): number => W.energyCost + Math.floor((from ? Math.hypot(p.x - from.x, p.y - from.y) : distanceOf(p)) / W.farDistance);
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
export const isSeen = (w: WorldState, x: number, y: number): boolean => w.seen.includes(idx(x, y));


/** Trinh sát: tốn năng lượng, mở khám phá một vùng ngay rìa vùng đã biết theo hướng chọn (0–7, bắt đầu từ Bắc, xoay thuận). */
export function scout(s: GameState, dir: number): Result {
  if (s.run || s.world.march) return fail('Đang bận chuyến đi.');
  if (s.energy < W.scoutEnergy) return fail(`Cần ${W.scoutEnergy} ⚡ năng lượng.`);
  const a = (dir * Math.PI) / 4, dx = Math.sin(a), dy = -Math.cos(a), set = new Set(s.world.explored);
  let t = 0;
  while (t < 200) {
    const x = Math.round(WORLD.home.x + dx * (t + 1)), y = Math.round(WORLD.home.y + dy * (t + 1));
    if (x < 0 || y < 0 || x >= WORLD.cols || y >= WORLD.rows || !set.has(idx(x, y))) break;
    t++;
  }
  const t2 = t + W.scoutStep;
  const cx = Math.max(0, Math.min(WORLD.cols - 1, Math.round(WORLD.home.x + dx * t2))), cy = Math.max(0, Math.min(WORLD.rows - 1, Math.round(WORLD.home.y + dy * t2)));
  if (set.has(idx(cx, cy))) return fail('Hướng này đã khám phá hết.');
  const r = W.scoutRadius + s.world.tower;
  return ok({ ...s, energy: s.energy - W.scoutEnergy, world: { ...s.world, ...revealAll(s.world, cx, cy, r) } }, '🔭 Trinh sát hoàn tất!');
}

/** Số trận giao tranh dự kiến theo độ nguy hiểm. */
export const fightsOf = (danger: number): number => (danger >= 3 ? 3 : danger >= 1.8 ? 2 : 1);

export function startTrip(s: GameState, poi: Poi, now = Date.now(), squad: string[] = []): Result {
  const kind = POI_KIND[poi.kind];
  if (s.run) return fail('Bạn đang trong một chuyến đi.');
  if (s.world.march) return fail('Bạn đang trên đường rồi.');
  if (!kind.attackable) return fail('Không thể tấn công điểm này.');
  const lock = zoneLockError(s, poi.x, poi.y);
  if (lock) return fail(lock);
  if (s.day < kind.minDay) return fail(`${kind.label} mở khóa vào Ngày ${kind.minDay}.`);
  if (!isSeen(s.world, poi.x, poi.y)) return fail('Chưa thấy tín hiệu từ khu vực này.');
  if (stockOf(s.world, poi, now).left <= 0) return fail('Điểm này đã cạn, hãy chờ hồi.');
  const from = partyOf(s.world);
  const cost = tripEnergy(poi, from);
  if (s.energy < cost) return fail(`Cần ${cost} ⚡ năng lượng.`);
  const sec = tripSec(poi, poiInMyTerritory(s, poi), fxRadioTrip(s), from);
  return ok({ ...s, energy: s.energy - cost, stats: { ...s.stats, trips: s.stats.trips + 1 }, world: { ...s.world, report: null, march: { poiId: poi.id, startedAt: now, endsAt: now + sec * 1000, from, ...(squad.length ? { squad: squad.slice(0, 4) } : {}) } } });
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
  const winP = Math.max(0.1, Math.min(0.95, 0.5 + (combatOf(s).weapon.atk * (1 + combatOf(s).def) - threat) / (2 * threat) + 0.07 * (m.squad?.length ?? 0)));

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
  let rv = { explored: s.world.explored, seen: s.world.seen, tower: s.world.tower };
  const org = m.from ?? WORLD.home;
  const steps = Math.ceil(Math.hypot(poi.x - org.x, poi.y - org.y));
  for (let i = 1; i < steps; i++) rv = { ...rv, ...revealAll(rv, Math.round(org.x + ((poi.x - org.x) * i) / steps), Math.round(org.y + ((poi.y - org.y) * i) / steps), W.revealPath + Math.floor(rv.tower / 2)) };
  // Dọn được điểm thì mở rộng quanh nó (cấp cao → bán kính lớn); thua thì chỉ lộ chính điểm đó.
  const rad = weak ? 1 : W.revealPoi + W.revealPerZone * zoneIndexAt(poi.x, poi.y) + W.revealPerLevel * (poi.level - 1) + rv.tower;
  rv = { ...rv, ...revealAll(rv, poi.x, poi.y, rad) };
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
    world: { explored: rv.explored, seen: rv.seen, tower: rv.tower, march: null, report, poi: poiState, contrib: s.world.contrib + contrib, zones, partyPos: { x: poi.x, y: poi.y } },
  });
}

export const dismissReport = (s: GameState): Result => ok({ ...s, world: { ...s.world, report: null } });

export const cellId = (x: number, y: number): string => `cell:${x},${y}`;
export const parseCell = (id: string): Pt | null => { const m = /^cell:(\d+),(\d+)$/.exec(id); return m ? { x: +m[1], y: +m[2] } : null; };

/** Đi tới một ô đã khám phá (không giao tranh), xuất phát từ vị trí hiện tại của đội. Đến nơi thì mở sương mù quanh đó. */
/** Tới công trình có Raid: chốt vị trí đội tại công trình, bỏ chuyến đi (không giao tranh kiểu cũ) và mở sương mù quanh đó. */
export function arrivePoi(s: GameState, poi: Poi, now = Date.now()): Result {
  const m = s.world.march;
  if (!m || m.poiId !== poi.id) return fail('Không có chuyến đi này.');
  if (now < m.endsAt) return fail('Chưa đến nơi.');
  return ok({ ...s, world: { ...s.world, march: null, partyPos: { x: poi.x, y: poi.y }, ...revealAll(s.world, poi.x, poi.y, W.revealPath + 1 + s.world.tower) } }, `📍 Đã tới ${poi.name}.`);
}

export function startWalk(s: GameState, x: number, y: number, now = Date.now()): Result {
  if (s.run) return fail('Bạn đang trong một chuyến đi.');
  if (s.world.march) return fail('Bạn đang trên đường rồi.');
  if (!isExplored(s.world, x, y)) return fail('Chỉ đi được tới ô đã khám phá.');
  const lock = zoneLockError(s, x, y);
  if (lock) return fail(lock);
  const from = partyOf(s.world);
  if (from.x === x && from.y === y) return fail('Đội đang đứng ở ô này.');
  if (!routeFrom(from.x, from.y, x, y)) return fail('Không có đường tới đó.');
  const cost = tripEnergy({ x, y }, from);
  if (s.energy < cost) return fail(`Cần ${cost} ⚡ năng lượng.`);
  const sec = tripSec({ x, y }, inMyTerritory(x, y, s.territory.allianceId), fxRadioTrip(s), from);
  return ok({ ...s, energy: s.energy - cost, world: { ...s.world, report: null, march: { poiId: cellId(x, y), startedAt: now, endsAt: now + sec * 1000, from } } });
}

export const HOME_ID = 'home';
/** Gọi đội về Căn cứ: đi theo A* từ vị trí hiện tại, miễn năng lượng. Về tới nơi mới kết thúc chuyến ngoài bản đồ. */
export function startReturn(s: GameState, now = Date.now()): Result {
  if (s.run) return fail('Bạn đang trong một chuyến đi.');
  if (s.world.march) return fail('Bạn đang trên đường rồi.');
  const from = partyOf(s.world);
  if (isAtHome(s.world)) return fail('Đội đã ở Căn cứ.');
  const sec = tripSec(WORLD.home, false, fxRadioTrip(s), from);
  return ok({ ...s, world: { ...s.world, report: null, march: { poiId: HOME_ID, startedAt: now, endsAt: now + sec * 1000, from } } }, '🏠 Đội đang quay về Căn cứ.');
}

/** Vị trí đội trên lộ trình tại thời điểm now (dùng khi hủy giữa đường). */
function marchPosAt(w: WorldState, now: number): Pt {
  const m = w.march!, from = m.from ?? WORLD.home;
  const c = m.poiId === HOME_ID ? WORLD.home : parseCell(m.poiId) ?? OFFLINE_POIS.find((p) => p.id === m.poiId);
  if (!c) return from;
  const r = routeFrom(from.x, from.y, c.x, c.y);
  if (!r) return from;
  const f = Math.max(0, Math.min(1, (now - m.startedAt) / Math.max(1, m.endsAt - m.startedAt))), t = r.cost * f;
  let i = 0;
  while (i < r.cum.length - 1 && r.cum[i + 1] <= t) i++;
  return { x: r.path[i][0], y: r.path[i][1] };
}

/** Hủy chuyến đang đi (không hoàn năng lượng; đội dừng tại ô đã tới) hoặc kết thúc chuyến đi bộ/về nhà khi đã tới nơi. */
export function endWalk(s: GameState, now = Date.now()): Result {
  const m = s.world.march;
  if (!m) return fail('Không có chuyến đi.');
  if (m.poiId === HOME_ID) {
    if (now >= m.endsAt) return ok({ ...s, world: { ...s.world, march: null, partyPos: { x: WORLD.home.x, y: WORLD.home.y } } }, '🏠 Đội đã về tới Căn cứ.');
    return ok({ ...s, world: { ...s.world, march: null, partyPos: marchPosAt(s.world, now) } }, 'Đã hủy chuyến về.');
  }
  const c = parseCell(m.poiId);
  if (c && now >= m.endsAt) return ok({ ...s, world: { ...s.world, march: null, partyPos: { x: c.x, y: c.y }, ...revealAll(s.world, c.x, c.y, W.revealPath + 1 + s.world.tower) } }, '📍 Đội đã tới nơi.');
  if (now >= m.endsAt) return fail('Đã tới nơi, hãy vào trong.');
  return ok({ ...s, world: { ...s.world, march: null, partyPos: marchPosAt(s.world, now) } }, 'Đã hủy chuyến đi.');
}

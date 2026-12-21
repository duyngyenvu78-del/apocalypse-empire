import { BALANCE, FRAGMENT_DROP, IDLE, IDLE_BOOST, TIERS, bLv, levelOfXp, rewardScale } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources } from '@/core/stateUtils';
import type { GameState, ResourceId, Resources } from '@/core/types';
import { OFFLINE_POIS, POI_KIND, idx, zoneAt, type Poi } from '@/data/worldMap';
import { RESOURCES } from '@/data/resources';
import { adsUsedToday, dayKeyOf } from './clock';
import { combatOf } from './gear';
import { dangerOf } from './worldmap';
import { featureLockError } from './progress';

/** Thưởng treo: vàng, kinh nghiệm, vật liệu (gồm lương thực & mảnh trang bị). KHÔNG có kim cương. */
export interface IdleReward { gold: number; xp: number; res: Partial<Resources> }

export const idleCapMs = (s: GameState): number => Math.min(IDLE.maxCapHours, IDLE.baseCapHours + IDLE.capPerStorageLv * bLv(s, 'storage')) * 3600_000;
export const idlePoiOf = (id: string): Poi | undefined => OFFLINE_POIS.find((p) => p.id === id);

/** Điểm có thể treo: loại thường (không tổ quái/chiến lược/liên minh), đã khám phá và đã mở khóa theo ngày. */
export function idlePois(s: GameState): Poi[] {
  return OFFLINE_POIS.filter((p) => (IDLE.kinds as readonly string[]).includes(p.kind) && s.day >= POI_KIND[p.kind].minDay && s.world.explored.includes(idx(p.x, p.y)));
}

/**
 * Hiệu suất 0.35…1 theo trang bị đang mặc (loadout = vũ khí + đồ phòng thủ hiện tại), cùng công thức tỉ lệ thắng của chuyến đi bản đồ.
 */
export function efficiencyOf(s: GameState, poi: Poi): number {
  const threat = BALANCE.world.threatBase * dangerOf(poi, s.day), c = combatOf(s);
  const winP = Math.max(0.1, Math.min(0.95, 0.5 + (c.weapon.atk * (1 + c.def) - threat) / (2 * threat)));
  return Math.min(1, IDLE.effMin + ((1 - IDLE.effMin) * winP) / 0.95);
}

/** Kỳ vọng mỗi giờ (số thực). Công thức duy nhất cho cả hiển thị lẫn trao thưởng; không mô phỏng trận. */
export function idleRatePerHour(s: GameState, poi: Poi, eff: number): IdleReward {
  const kind = POI_KIND[poi.kind], zone = zoneAt(poi.x, poi.y);
  const mult = rewardScale(s.day) * kind.rewardMult * zone.reward * (1 + BALANCE.world.levelReward * (poi.level - 1)) * eff
    * (1 + IDLE.houseBonusPerLv * ((s.houseLv ?? 1) - 1) + Math.min(IDLE.survivorBonusMax, IDLE.survivorBonus * s.survivors.count));
  const res: Partial<Record<ResourceId, number>> = {};
  const total = kind.loot.reduce((a, l) => a + l.weight, 0);
  for (const l of kind.loot) res[l.resource] = (res[l.resource] ?? 0) + (IDLE.rollsPerHour * (l.weight / total) * ((l.min + l.max) / 2) * mult);
  res.food = (res.food ?? 0) + IDLE.foodPerHour * mult;
  if (s.day >= TIERS.advanced.drop.minDay) res.fragEpic = (res.fragEpic ?? 0) + IDLE.fragPerHour * eff;
  if (s.day >= TIERS.rare.drop.minDay) res.fragLegend = (res.fragLegend ?? 0) + IDLE.fragPerHour * FRAGMENT_DROP.legendMult * eff;
  return { gold: IDLE.goldPerHour * mult, xp: IDLE.xpPerHour * (1 + 0.1 * zone.level) * eff, res };
}

/** Thưởng cho `ms` mili-giây treo (làm tròn xuống từng khoản). */
export function idleReward(s: GameState, poi: Poi, ms: number, eff: number, mult = 1): IdleReward {
  const h = Math.max(0, ms) / 3600_000, r = idleRatePerHour(s, poi, eff), res: Partial<Resources> = {};
  for (const [k, v] of Object.entries(r.res)) { const n = Math.floor((v ?? 0) * h * mult); if (n > 0) res[k as ResourceId] = n; }
  return { gold: Math.floor(r.gold * h * mult), xp: Math.floor(r.xp * h * mult), res };
}

export const isRewardEmpty = (r: IdleReward): boolean => r.gold <= 0 && r.xp <= 0 && Object.keys(r.res).length === 0;
export const rewardParts = (r: IdleReward): string[] => [
  r.gold ? `🪙 ${r.gold}` : '',
  ...Object.entries(r.res).map(([id, n]) => `${RESOURCES[id as ResourceId].icon} ${n}`),
  r.xp ? `⭐ ${r.xp} KN` : '',
].filter(Boolean);

/** Cập nhật mốc thời gian: cộng thời gian đã trôi (≤ trần). Đồng hồ chạy lùi → coi là 0 và kéo mốc về hiện tại. */
export function idleSync(s: GameState, now = Date.now()): { state: GameState; gapMs: number } {
  const i = s.idle;
  if (!i) return { state: s, gapMs: 0 };
  // Vắng mặt tối đa 12 giờ; đồng hồ chạy lùi → 0.
  const gap = Math.min(IDLE.maxCapHours * 3600_000, Math.max(0, now - i.lastSeen));
  // Thẻ tăng tốc: phần thời gian trùng với hiệu lực thẻ được nhân hệ số.
  const boosted = Math.min(gap, Math.max(0, Math.min(now, s.shop.idleBoostUntil) - i.lastSeen));
  const banked = Math.min(idleCapMs(s), i.banked + gap + boosted * (IDLE_BOOST.mult - 1));
  // Vắng đủ lâu: ghi "phần thưởng chờ nhận" vào save (cộng dồn nếu lần trước chưa nhận). Chỉ claimIdle mới xóa.
  const welcome = gap >= IDLE.popupGapSec * 1000 && banked >= IDLE.claimMinSec * 1000
    ? { awayMs: Math.min(IDLE.maxCapHours * 3600_000, (i.welcome?.awayMs ?? 0) + gap) }
    : i.welcome;
  return { state: { ...s, idle: { ...i, banked, lastSeen: now, ...(welcome ? { welcome } : {}) } }, gapMs: gap };
}

/** Thời gian còn lại (ms) của thẻ tăng tốc Treo. */
export const idleBoostLeft = (s: GameState, now = Date.now()): number => Math.max(0, s.shop.idleBoostUntil - now);
export const idleBanked = (s: GameState): number => s.idle?.banked ?? 0;
export const idleFull = (s: GameState): boolean => !!s.idle && s.idle.banked >= idleCapMs(s) - 1000;
export const idlePending = (s: GameState): IdleReward | null => {
  const p = s.idle && idlePoiOf(s.idle.poiId);
  return p && s.idle ? idleReward(s, p, s.idle.banked, s.idle.eff) : null;
};
export const idleDoubleLeft = (s: GameState, now = Date.now()): number => Math.max(0, IDLE.doubleAdsPerDay - (adsUsedToday(s, now).idleDouble ?? 0));

export function startIdle(s: GameState, poiId: string, now = Date.now()): Result {
  const poi = idlePois(s).find((p) => p.id === poiId);
  if (!poi) return fail('Địa điểm này chưa mở để treo.');
  const lock = s.idle ? null : featureLockError(s, 'idle');
  if (lock) return fail(lock);
  const same = s.idle?.poiId === poiId;
  if (s.idle && !same && s.idle.banked >= IDLE.claimMinSec * 1000) return fail('Hãy nhận thưởng trước khi đổi địa điểm treo.');
  return ok({ ...s, idle: { poiId, banked: same ? s.idle!.banked : 0, lastSeen: now, eff: efficiencyOf(s, poi) } }, `🕰️ Bắt đầu treo ở ${poi.name}.`);
}

export function stopIdle(s: GameState): Result {
  if (!s.idle) return fail('Bạn chưa treo.');
  if (s.idle.banked >= IDLE.claimMinSec * 1000) return fail('Hãy nhận thưởng trước khi dừng treo.');
  return ok({ ...s, idle: null }, 'Đã dừng treo.');
}

/** Nhận thưởng. `double`: gọi SAU khi đã xem quảng cáo; tốn 1 lượt/ngày. */
export function claimIdle(s: GameState, double: boolean, now = Date.now()): Result {
  const synced = idleSync(s, now).state, i = synced.idle, poi = i && idlePoiOf(i.poiId);
  if (!i || !poi) return fail('Bạn chưa treo.');
  if (i.banked < IDLE.claimMinSec * 1000) return fail('Chưa tích lũy được gì.');
  if (double && idleDoubleLeft(s, now) <= 0) return fail('Hết lượt nhân đôi hôm nay.');
  const r = idleReward(synced, poi, i.banked, i.eff, double ? IDLE.doubleMult : 1);
  const used = adsUsedToday(synced, now);
  const next: GameState = {
    ...synced, gold: synced.gold + r.gold, xp: synced.xp + r.xp, resources: addResources(synced.resources, r.res),
    ...(double ? { adsDate: dayKeyOf(now), adsToday: { ...used, idleDouble: (used.idleDouble ?? 0) + 1 } } : {}),
    // Sau khi nhận: làm lại hiệu suất theo trang bị hiện tại.
    idle: { poiId: i.poiId, banked: 0, lastSeen: now, eff: efficiencyOf(synced, poi) }, // bỏ welcome = đã nhận
  };
  const lv0 = levelOfXp(synced.xp).level, lv1 = levelOfXp(next.xp).level;
  return ok(next, `🕰️ Thu hoạch${double ? ' ×2' : ''}: ${rewardParts(r).join(' · ')}${lv1 > lv0 ? ` · 🎉 Cấp ${lv1}!` : ''}`);
}


import { CAMP, FRAGMENTS, TIERS, levelOfXp, rewardScale } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources } from '@/core/stateUtils';
import type { CampExp, GameState, ResourceId } from '@/core/types';
import { adsUsedToday, dayKeyOf } from './clock';
import { efficiencyOf, idlePoiOf, idlePois, idleReward, rewardParts, type IdleReward } from './idle';
import { idleSurvivors } from './survivors';
import { featureLockError } from './progress';
import { spendEnergy } from './clock';

/* ===== Hộp tiếp tế: tích theo mốc `crateSince` (mỗi 2 giờ 1 hộp, tối đa 3). Đồng hồ chạy lùi → coi là 0 hộp, kéo mốc về hiện tại. ===== */
const C = CAMP.crate;
export const crateCount = (s: GameState, now = Date.now()): number => Math.max(0, Math.min(C.max, Math.floor((now - s.camp.crateSince) / C.intervalMs)));
/** ms tới hộp kế tiếp (null nếu đã đầy). */
export const crateWaitMs = (s: GameState, now = Date.now()): number | null =>
  crateCount(s, now) >= C.max ? null : Math.min(C.intervalMs, Math.max(0, s.camp.crateSince + (crateCount(s, now) + 1) * C.intervalMs - now));
export const crateDoubleLeft = (s: GameState, now = Date.now()): number => Math.max(0, C.doubleAdsPerDay - (adsUsedToday(s, now).crateDouble ?? 0));
export function crateReward(s: GameState): IdleReward {
  const k = rewardScale(s.day), res: Partial<Record<ResourceId, number>> = {};
  for (const [id, n] of Object.entries(C.res)) res[id as ResourceId] = Math.max(1, Math.round(n * k));
  if (s.day >= TIERS.advanced.drop.minDay) res[FRAGMENTS.advanced!.resource] = C.fragEpic;
  return { gold: Math.round(C.gold * k), xp: 0, res };
}
const double = (r: IdleReward, m: number): IdleReward => ({ gold: r.gold * m, xp: r.xp * m, res: Object.fromEntries(Object.entries(r.res).map(([k, v]) => [k, (v ?? 0) * m])) });
const withAd = (s: GameState, p: 'crateDouble' | 'expDouble', now: number): Partial<GameState> => {
  const used = adsUsedToday(s, now);
  return { adsDate: dayKeyOf(now), adsToday: { ...used, [p]: (used[p] ?? 0) + 1 } };
};

/** Nhận 1 hộp. `dbl`: gọi SAU khi đã xem quảng cáo (tốn 1 lượt/ngày). */
export function claimCrate(s: GameState, dbl: boolean, now = Date.now()): Result {
  const n = crateCount(s, now);
  if (n <= 0) return fail('Chưa có hộp tiếp tế.');
  if (dbl && crateDoubleLeft(s, now) <= 0) return fail('Hết lượt nhân đôi hôm nay.');
  const r = double(crateReward(s), dbl ? 2 : 1);
  // Đang đầy: mốc nhảy về "còn 2 hộp" để hộp mới bắt đầu tích từ lúc nhận; chưa đầy: tiến 1 mốc.
  const since = n >= C.max ? now - (C.max - 1) * C.intervalMs : s.camp.crateSince + C.intervalMs;
  return ok({ ...s, ...(dbl ? withAd(s, 'crateDouble', now) : {}), gold: s.gold + r.gold, resources: addResources(s.resources, r.res), camp: { ...s.camp, crateSince: since } }, `📦 Hộp tiếp tế${dbl ? ' ×2' : ''}: ${rewardParts(r).join(' · ')}`);
}

/** Đồng hồ lùi → kéo mốc hộp về hiện tại (gọi từ syncTime). */
export const settleCamp = (s: GameState, now = Date.now()): GameState => (now < s.camp.crateSince ? { ...s, camp: { ...s.camp, crateSince: now } } : s);

/* ===== Thám hiểm hẹn giờ ===== */
const E = CAMP.exp;
/** Còn lại (ms); chặn bởi thời lượng chuyến để chỉnh giờ lùi không kéo dài chuyến. */
export const expLeftMs = (e: CampExp, now = Date.now()): number => Math.max(0, Math.min(e.endsAt - now, e.endsAt - e.startedAt));
export const expReady = (e: CampExp, now = Date.now()): boolean => expLeftMs(e, now) <= 0;
export const expReadyCount = (s: GameState, now = Date.now()): number => s.camp.exps.filter((e) => expReady(e, now)).length;
export const crewFree = (s: GameState): number => Math.max(0, Math.min(E.crewMax, idleSurvivors(s) - s.camp.exps.reduce((a, e) => a + e.crew, 0)));
export const expDoubleLeft = (s: GameState, now = Date.now()): number => Math.max(0, E.doubleAdsPerDay - (adsUsedToday(s, now).expDouble ?? 0));
export const expGemsLeft = (s: GameState, now = Date.now()): number => Math.max(0, E.gemDailyCap - (s.camp.gemDate === dayKeyOf(now) ? s.camp.gemToday : 0));
/** Các điểm đã mở có thể thám hiểm (cùng danh sách với Treo). */
export const expPois = idlePois;

export function startExp(s: GameState, poiId: string, tier: number, crew: number, now = Date.now()): Result {
  const T = E.tiers[tier], poi = idlePois(s).find((p) => p.id === poiId);
  if (!T) return fail('Chuyến không hợp lệ.');
  if (!poi) return fail('Địa điểm này chưa mở.');
  const lock = featureLockError(s, 'idle');
  if (lock) return fail(lock);
  if (s.camp.exps.length >= E.maxConcurrent) return fail(`Tối đa ${E.maxConcurrent} chuyến cùng lúc (kể cả rương chưa nhận).`);
  const n = Math.max(0, Math.min(Math.floor(crew), crewFree(s)));
  const sp = spendEnergy(s, T.energy);
  if (!sp.ok) return sp;
  const reward = idleReward(s, poi, T.ms, efficiencyOf(s, poi), T.mult * (1 + E.crewBonus * n));
  const exp: CampExp = { id: `x${now.toString(36)}${s.camp.exps.length}`, poiId, tier, crew: n, startedAt: now, endsAt: now + T.ms, reward };
  return ok({ ...sp.state, camp: { ...s.camp, exps: [...s.camp.exps, exp] } }, `🧭 Thám hiểm ${poi.name} (${T.label}).`);
}

/** Mở rương thám hiểm đã xong. `dbl`: gọi SAU khi xem quảng cáo. Kim cương chỉ ở chuyến dài, có trần theo ngày. */
export function claimExp(s: GameState, id: string, dbl: boolean, now = Date.now()): Result {
  const e = s.camp.exps.find((x) => x.id === id), poi = e && idlePoiOf(e.poiId);
  if (!e) return fail('Không có chuyến này.');
  if (!expReady(e, now)) return fail('Chuyến chưa kết thúc.');
  if (dbl && expDoubleLeft(s, now) <= 0) return fail('Hết lượt nhân đôi hôm nay.');
  const r = double(e.reward, dbl ? 2 : 1), day = dayKeyOf(now);
  const used = s.camp.gemDate === day ? s.camp.gemToday : 0;
  const gems = Math.min(E.tiers[e.tier].gems, Math.max(0, E.gemDailyCap - used));
  const next: GameState = {
    ...s, ...(dbl ? withAd(s, 'expDouble', now) : {}), gold: s.gold + r.gold, xp: s.xp + r.xp, gems: s.gems + gems, resources: addResources(s.resources, r.res),
    camp: { ...s.camp, exps: s.camp.exps.filter((x) => x.id !== id), gemDate: day, gemToday: used + gems },
  };
  const lv0 = levelOfXp(s.xp).level, lv1 = levelOfXp(next.xp).level;
  return ok(next, `🧭 Rương ${poi?.name ?? 'thám hiểm'}${dbl ? ' ×2' : ''}: ${[...rewardParts(r), gems ? `💎 ${gems}` : ''].filter(Boolean).join(' · ')}${lv1 > lv0 ? ` · 🎉 Cấp ${lv1}!` : ''}`);
}

/** Số mục chưa nhận ở Trại (chấm đỏ). */
export const campPending = (s: GameState, now = Date.now()): number => crateCount(s, now) + expReadyCount(s, now);

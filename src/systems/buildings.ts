import { BALANCE, BUILDING, BUILDINGS, STRUCT, STRUCT_SKIN, UPGRADE_SPEEDUP, bLv, buildingCost, gemPriceOf, structCost, upgradeGemPrice } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, hasResources } from '@/core/stateUtils';
import type { BuildingId, GameState, StructKind } from '@/core/types';
import { AD_DEFS } from '@/data/shop';
import { adsUsedToday, dayKeyOf, upgradeLeftMs, upgradeNow } from './clock';
import { WORLD } from '@/data/worldMap';
import { revealAll } from './worldmap';

export const isUnlocked = (g: GameState, id: BuildingId): boolean => g.day >= BUILDING[id].unlockDay || bLv(g, id) > 0;
export const nextCost = (g: GameState, id: BuildingId) => buildingCost(BUILDING[id], bLv(g, id) + 1);

export function startBuilding(g: GameState, id: BuildingId, now = upgradeNow()): Result {
  const b = BUILDING[id], lv = bLv(g, id);
  if (!isUnlocked(g, id)) return fail(`${b.name} mở khóa vào Ngày ${b.unlockDay}.`);
  if (g.buildings.queue) return fail('Đang có công trình thi công (hàng đợi 1).');
  if (lv >= b.maxLevel) return fail('Đã đạt cấp tối đa.');
  const c = buildingCost(b, lv + 1);
  if (g.gold < c.gold || !hasResources(g.resources, c.res)) return fail('Không đủ vàng hoặc vật liệu.');
  return ok({
    ...g, gold: g.gold - c.gold, resources: addResources(g.resources, c.res, -1),
    buildings: { ...g.buildings, queue: { id, to: lv + 1, startedAt: now, upgradeEndTime: now + c.sec * 1000 } },
  }, `🏗️ Bắt đầu ${lv ? 'nâng cấp' : 'xây'} ${b.name}.`);
}

/** Hoàn tất mọi nâng cấp đã đủ giờ (công trình + rào + nhà). Trả về chính state cũ nếu chưa có gì xong. */
export function settleBuildings(g: GameState, now = upgradeNow()): GameState {
  let next = g;
  const q = g.buildings.queue;
  if (q && upgradeLeftMs(q, now) <= 0) {
    next = { ...next, buildings: { ...next.buildings, levels: { ...next.buildings.levels, [q.id]: q.to }, queue: null } };
    if (q.id === 'watchtower') {
      // Tháp quan sát mở sương mù quanh căn cứ (bán kính theo cấp).
      const w = { ...next.world, tower: q.to };
      next = { ...next, world: { ...w, ...revealAll(w, WORLD.home.x, WORLD.home.y, BALANCE.world.revealHome + q.to * BALANCE.world.towerRadius) } };
    }
  }
  for (const k of STRUCT_KINDS) {
    const j = next.buildings.struct[k];
    if (!j || upgradeLeftMs(j, now) > 0) continue;
    const { [k]: _done, ...rest } = next.buildings.struct;
    next = { ...next, [k === 'fence' ? 'fenceLv' : 'houseLv']: j.to, buildings: { ...next.buildings, struct: rest } };
  }
  return next;
}

/* ---- Rút ngắn: quảng cáo (giới hạn/ngày) hoặc Kim cương. target = id công trình đang xây hoặc 'fence' | 'house'. ---- */
export type UpgradeTarget = BuildingId | StructKind;
const jobOf = (g: GameState, t: UpgradeTarget): { startedAt: number; upgradeEndTime: number } | null =>
  t === 'fence' || t === 'house' ? g.buildings.struct[t] ?? null : g.buildings.queue?.id === t ? g.buildings.queue : null;
export const upgradeLeftOf = (g: GameState, t: UpgradeTarget, now = upgradeNow()): number => { const j = jobOf(g, t); return j ? upgradeLeftMs(j, now) : 0; };
const withJob = (g: GameState, t: UpgradeTarget, endTime: number): GameState =>
  t === 'fence' || t === 'house'
    ? { ...g, buildings: { ...g.buildings, struct: { ...g.buildings.struct, [t]: { ...g.buildings.struct[t]!, upgradeEndTime: endTime } } } }
    : { ...g, buildings: { ...g.buildings, queue: { ...g.buildings.queue!, upgradeEndTime: endTime } } };

export function canSpeedUpBuilding(g: GameState, t: UpgradeTarget = g.buildings.queue?.id ?? 'fence'): string | null {
  if (!jobOf(g, t)) return 'Không có việc nâng cấp đang chạy.';
  if ((adsUsedToday(g).speedUp ?? 0) >= (AD_DEFS.speedUp.dailyLimit ?? 0)) return 'Hết lượt rút ngắn hôm nay.';
  return null;
}

export function speedUpBuilding(g: GameState, t: UpgradeTarget = g.buildings.queue?.id ?? 'fence', now = upgradeNow()): Result {
  const err = canSpeedUpBuilding(g, t);
  if (err) return fail(err);
  const left = upgradeLeftOf(g, t, now);
  const cut = Math.max(UPGRADE_SPEEDUP.adCutMinSec * 1000, left * UPGRADE_SPEEDUP.adCutPct);
  const used = adsUsedToday(g, now);
  const next = withJob({ ...g, adsDate: dayKeyOf(now), adsToday: { ...used, speedUp: (used.speedUp ?? 0) + 1 } }, t, now + Math.max(0, left - cut));
  return ok(settleBuildings(next, now), `⏩ Giảm ${Math.round(Math.min(cut, left) / 1000)} giây.`);
}

/** Hoàn tất ngay bằng Kim cương (giá theo thời gian còn lại, qua gemPriceOf). */
export function finishUpgradeWithGems(g: GameState, t: UpgradeTarget, now = upgradeNow()): Result {
  const left = upgradeLeftOf(g, t, now);
  if (!jobOf(g, t)) return fail('Không có việc nâng cấp đang chạy.');
  const price = upgradeGemPrice(left);
  if (g.gems < price) return fail('Không đủ kim cương.');
  return ok(settleBuildings({ ...withJob(g, t, now), gems: g.gems - price }, now), `💎 Hoàn tất ngay (−${price} 💎).`);
}

/* ---------------- Tường rào & Nhà ở (cấp 1-10, tốn thời gian) + skin thẩm mỹ ---------------- */
export const STRUCT_KINDS: readonly StructKind[] = ['fence', 'house'];
export function upgradeStruct(g: GameState, k: StructKind, now = upgradeNow()): Result {
  const lv = k === 'fence' ? g.fenceLv : g.houseLv;
  if (g.buildings.struct[k]) return fail('Đang nâng cấp.');
  if (lv >= STRUCT[k].maxLevel) return fail('Đã đạt cấp tối đa.');
  const c = structCost(k, lv + 1), name = k === 'fence' ? 'Tường rào' : 'Nhà ở';
  if (g.gold < c.gold || !hasResources(g.resources, c.res)) return fail('Không đủ vàng hoặc vật liệu.');
  return ok({
    ...g, gold: g.gold - c.gold, resources: addResources(g.resources, c.res, -1),
    buildings: { ...g.buildings, struct: { ...g.buildings.struct, [k]: { to: lv + 1, startedAt: now, upgradeEndTime: now + c.sec * 1000 } } },
  }, `🏗️ Bắt đầu nâng ${name} lên cấp ${lv + 1}.`);
}
export const skinGemPrice = (id: string): number => gemPriceOf(STRUCT_SKIN[id]?.gems ?? 0);

export function buySkin(g: GameState, id: string, how: 'gold' | 'gems'): Result {
  const s = STRUCT_SKIN[id];
  if (!s) return fail('Skin không tồn tại.');
  if (g.ownedSkins.includes(id)) return fail('Bạn đã sở hữu skin này.');
  const price = how === 'gold' ? s.gold : skinGemPrice(id);
  if ((how === 'gold' ? g.gold : g.gems) < price) return fail(how === 'gold' ? 'Không đủ vàng.' : 'Không đủ Kim cương.');
  return ok({ ...g, [how]: g[how] - price, ownedSkins: [...g.ownedSkins, id] }, `Đã mua ${s.name}`);
}
export function equipSkin(g: GameState, id: string): Result {
  const s = STRUCT_SKIN[id];
  if (!s) return fail('Skin không tồn tại.');
  if (!g.ownedSkins.includes(id)) return fail('Bạn chưa sở hữu skin này.');
  return ok({ ...g, [s.kind === 'fence' ? 'equippedFenceSkin' : 'equippedHouseSkin']: id }, `Đã dùng ${s.name}`);
}

/* ---------------- Hiệu ứng (dùng ở các hệ thống khác) ---------------- */
const per = (g: GameState, id: BuildingId): number => BUILDING[id].per * bLv(g, id);
export const fxStorage = (g: GameState): number => Math.min(0.9, per(g, 'storage')); // giảm mất đồ khi bị phá rào
export const fxHousing = (g: GameState): number => per(g, 'housing'); // + sức chứa dân
export const fxKitchen = (g: GameState): number => per(g, 'kitchen'); // + lương thực mỗi đêm
export const fxClinicHeal = (g: GameState): number => per(g, 'clinic'); // + tỉ lệ hồi nghỉ đêm
export const fxClinicMeds = (g: GameState): number => Math.ceil(bLv(g, 'clinic') / 3); // + thuốc mỗi đêm
export const fxGenerator = (g: GameState): number => per(g, 'generator'); // + máy được cấp điện
export const fxPurifier = (g: GameState): number => Math.min(1, per(g, 'purifier')); // giảm mất máu khi đói
export const fxGreenhouse = (g: GameState): number => per(g, 'greenhouse'); // + tốc độ cây lớn
export const fxRadioTrip = (g: GameState): number => per(g, 'radio'); // giảm thời gian đi bản đồ
export const fxRadioJoin = (g: GameState): number => Math.floor(bLv(g, 'radio') / 3); // + dân xin vào mỗi đêm
export const buildingList = BUILDINGS;

import { BALANCE, BUILDING, BUILDINGS, bLv, buildingCost } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, hasResources } from '@/core/stateUtils';
import type { BuildingId, GameState } from '@/core/types';
import { AD_DEFS } from '@/data/shop';
import { adsUsedToday, dayKeyOf } from './clock';
import { WORLD } from '@/data/worldMap';
import { revealAll } from './worldmap';

export const isUnlocked = (g: GameState, id: BuildingId): boolean => g.day >= BUILDING[id].unlockDay || bLv(g, id) > 0;
export const nextCost = (g: GameState, id: BuildingId) => buildingCost(BUILDING[id], bLv(g, id) + 1);

export function startBuilding(g: GameState, id: BuildingId, now = Date.now()): Result {
  const b = BUILDING[id], lv = bLv(g, id);
  if (!isUnlocked(g, id)) return fail(`${b.name} mở khóa vào Ngày ${b.unlockDay}.`);
  if (g.buildings.queue) return fail('Đang có công trình thi công (hàng đợi 1).');
  if (lv >= b.maxLevel) return fail('Đã đạt cấp tối đa.');
  const c = buildingCost(b, lv + 1);
  if (g.gold < c.gold || !hasResources(g.resources, c.res)) return fail('Không đủ xu hoặc vật liệu.');
  return ok({
    ...g, gold: g.gold - c.gold, resources: addResources(g.resources, c.res, -1),
    buildings: { ...g.buildings, queue: { id, to: lv + 1, startedAt: now, endsAt: now + c.sec * 1000 } },
  }, `🏗️ Bắt đầu ${lv ? 'nâng cấp' : 'xây'} ${b.name}.`);
}

/** Hoàn tất công trình đã đủ giờ. Trả về chính state cũ nếu chưa có gì xong. */
export function settleBuildings(g: GameState, now = Date.now()): GameState {
  const q = g.buildings.queue;
  if (!q || q.endsAt > now) return g;
  let next: GameState = { ...g, buildings: { levels: { ...g.buildings.levels, [q.id]: q.to }, queue: null } };
  if (q.id === 'watchtower') {
    // Tháp quan sát mở sương mù quanh căn cứ (bán kính theo cấp).
    const w = { ...next.world, tower: q.to };
    next = { ...next, world: { ...w, ...revealAll(w, WORLD.home.x, WORLD.home.y, BALANCE.world.revealHome + q.to * BALANCE.world.towerRadius) } };
  }
  return next;
}

export function canSpeedUpBuilding(g: GameState): string | null {
  if (!g.buildings.queue) return 'Không có công trình đang xây.';
  if ((adsUsedToday(g).speedUp ?? 0) >= (AD_DEFS.speedUp.dailyLimit ?? 0)) return 'Hết lượt rút ngắn hôm nay.';
  return null;
}

export function speedUpBuilding(g: GameState, now = Date.now()): Result {
  const err = canSpeedUpBuilding(g);
  if (err) return fail(err);
  const q = g.buildings.queue!, left = q.endsAt - now;
  const cut = Math.max(BALANCE.machines.adCutMinSec * 1000, left * BALANCE.machines.adCutPct);
  const used = adsUsedToday(g, now);
  return ok({
    ...g, adsDate: dayKeyOf(now), adsToday: { ...used, speedUp: (used.speedUp ?? 0) + 1 },
    buildings: { ...g.buildings, queue: { ...q, endsAt: q.endsAt - cut } },
  }, `⏩ Giảm ${Math.round(Math.min(cut, left) / 1000)} giây.`);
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

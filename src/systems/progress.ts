import { CHARACTER_UNLOCK, FEATURE_UNLOCKS, PLAYER_XP, ZONES, ZONE_MIN_LEVEL, featureLevel, levelOfXp } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources } from '@/core/stateUtils';
import type { GameState } from '@/core/types';
import { CHARACTERS, characterLevel, characterPerk, getCharacter, getOutfit, outfitCost, outfitMinLevel } from '@/data/characters';
import { zoneIndexAt } from '@/data/worldMap';

export const playerLevel = (g: GameState): number => levelOfXp(g.xp).level;

/**
 * KN từ hành động: suy ra từ chênh lệch giữa hai trạng thái (giống trackQuests), nên không phải móc vào từng hệ thống.
 * Lên cấp → thưởng vàng + gỗ/phế liệu. KN từ Treo đã cộng sẵn vào `after.xp`; ở đây chỉ cộng phần còn lại và trả thưởng cho cấp mới.
 * `levels` = các cấp vừa đạt (UI hiện hiệu ứng).
 */
export function gainXp(before: GameState, after: GameState): { state: GameState; levels: number[] } {
  const X = PLAYER_XP;
  const cells = Math.max(0, after.world.explored.length - before.world.explored.length);
  const raw =
    Math.max(0, after.stats.kills - before.stats.kills) * X.kill +
    Math.max(0, after.stats.expeditions - before.stats.expeditions) * X.expedition +
    Math.max(0, after.stats.trips - before.stats.trips) * X.trip +
    Math.max(0, after.stats.nights - before.stats.nights) * X.night +
    (after.quests.date === before.quests.date ? Math.max(0, after.quests.claimed.length - before.quests.claimed.length) * X.quest : 0) +
    Math.min(X.exploreCap, cells * X.exploreCell);
  const gain = Math.round(raw * (1 + characterPerk(after.equippedCharacter).xpPct));
  const from = levelOfXp(before.xp).level;
  let s = gain ? { ...after, xp: after.xp + gain } : after;
  const to = levelOfXp(s.xp).level;
  if (to <= from) return { state: s, levels: [] };
  const levels: number[] = [];
  for (let l = from + 1; l <= to; l++) {
    levels.push(l);
    const mat = X.levelMat + X.levelMatPerLv * l;
    s = { ...s, gold: s.gold + X.levelGold + X.levelGoldPerLv * l, resources: addResources(s.resources, { wood: mat, scrap: mat }) };
  }
  return { state: s, levels };
}

/** Những gì mở ở đúng cấp `level` (nhân vật, khu bản đồ, tính năng) để báo khi lên cấp. */
export function unlocksAt(level: number): string[] {
  return [
    ...CHARACTERS.filter((c) => characterLevel(c.id) === level).map((c) => `${c.icon} Nhân vật ${c.name}`),
    ...ZONES.filter((_, i) => ZONE_MIN_LEVEL[i] === level && level > 1).map((z) => `🗺️ Khu ${z.name}`),
    ...FEATURE_UNLOCKS.filter((f) => f.level === level).map((f) => f.label),
  ];
}

export const rewardOfLevel = (l: number) => ({ gold: PLAYER_XP.levelGold + PLAYER_XP.levelGoldPerLv * l, mat: PLAYER_XP.levelMat + PLAYER_XP.levelMatPerLv * l });

/** Lỗi nếu chưa đủ cấp để tới ô (x,y); khu đã từng đặt chân vẫn đi được (bảo vệ save cũ). */
export function zoneLockError(g: GameState, x: number, y: number): string | null {
  const zi = zoneIndexAt(x, y), need = ZONE_MIN_LEVEL[zi] ?? 1;
  return playerLevel(g) >= need || g.world.zones.includes(zi) ? null : `🔒 ${ZONES[zi]!.name} mở ở Cấp ${need}.`;
}

export const featureLockError = (g: GameState, id: 'idle' | 'outfits'): string | null =>
  playerLevel(g) >= featureLevel(id) ? null : `🔒 Mở ở Cấp ${featureLevel(id)}.`;

export function selectCharacter(s: GameState, id: string): Result {
  const c = getCharacter(id);
  if (!c || !(id in CHARACTER_UNLOCK)) return fail('Nhân vật không tồn tại.');
  if (playerLevel(s) < characterLevel(id)) return fail(`🔒 ${c.name} mở ở Cấp ${characterLevel(id)}.`);
  return ok({ ...s, equippedCharacter: id }, `Đã chọn ${c.name}`);
}

export function buyOutfit(s: GameState, id: string): Result {
  const o = getOutfit(id);
  if (!o) return fail('Bộ đồ không tồn tại.');
  const lock = featureLockError(s, 'outfits');
  if (lock) return fail(lock);
  if (s.ownedOutfits.includes(id)) return fail('Bạn đã sở hữu rồi.');
  if (playerLevel(s) < outfitMinLevel(id)) return fail(`🔒 Bộ này mở mua ở Cấp ${outfitMinLevel(id)}.`);
  const { currency, price } = outfitCost(id);
  if (currency === 'gold' ? s.gold < price : s.gems < price) return fail(currency === 'gold' ? 'Không đủ Vàng.' : 'Không đủ Kim cương.');
  return ok({ ...s, [currency]: s[currency] - price, ownedOutfits: [...s.ownedOutfits, id], equippedOutfit: id }, `Đã mua & mặc ${o.name}`);
}

/** id '' = cởi bộ đồ. */
export function equipOutfit(s: GameState, id: string): Result {
  if (id === '') return ok({ ...s, equippedOutfit: '' }, 'Đã cởi bộ đồ');
  const o = getOutfit(id);
  if (!o) return fail('Bộ đồ không tồn tại.');
  if (!s.ownedOutfits.includes(id)) return fail('Bạn chưa sở hữu bộ đồ này.');
  return ok({ ...s, equippedOutfit: id }, `Đã mặc ${o.name}`);
}

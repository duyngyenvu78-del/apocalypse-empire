import { FRAGMENTS, GEAR, TIERS, TIER_ORDER, WEAR_SLOTS, bLv, type SetBonus } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, hasResources } from '@/core/stateUtils';
import type { GameState, Resources, WeaponDef } from '@/core/types';
import { RESOURCES } from '@/data/resources';
import { getWeapon, isWeaponSlot } from '@/data/weapons';
import { characterPerk } from '@/data/characters';

export const gearLevel = (g: GameState, id: string): number => g.gear.lv[id] ?? 0;
export const gearDur = (g: GameState, id: string): number => {
  const max = getWeapon(id).durability;
  return Math.min(max, g.gear.dur[id] ?? max);
};
export const isBroken = (g: GameState, id: string): boolean => getWeapon(id).durability > 0 && gearDur(g, id) <= 0;
const lvMult = (g: GameState, id: string): number => 1 + gearLevel(g, id) * GEAR.upgrade.perLevel;

/** Các món đang mặc (đã sở hữu): vũ khí + 4 ô. */
export const wornIds = (g: GameState): string[] =>
  [g.equipped, ...WEAR_SLOTS.map((s) => g.gear.slots[s])].filter((id) => id && g.weapons[id] > 0);

export interface ActiveSet { key: string; name: string; count: number; total: number; bonus: SetBonus }
/** Bộ đang kích hoạt (mặc ≥ 2 món cùng bộ). */
export function activeSets(g: GameState): ActiveSet[] {
  const have = new Set(wornIds(g).map((id) => getWeapon(id).tpl));
  const out: ActiveSet[] = [];
  for (const [key, s] of Object.entries(GEAR.sets)) {
    const count = s.pieces.filter((p) => have.has(p)).length;
    if (count >= 2) out.push({ key, name: s.name, count, total: s.pieces.length, bonus: count >= 3 ? { ...s.two, ...s.three } : s.two });
  }
  return out;
}

export interface Combat { weapon: WeaponDef; def: number; dodge: number; regen: number; rangeSkip: number; move: number }
/** Chỉ số chiến đấu thực của người chơi: vũ khí (cấp nâng, độ bền, bộ) + đồ mặc. */
export function combatOf(g: GameState): Combat {
  const w0 = getWeapon(g.equipped), broken = isBroken(g, w0.id);
  const sets = activeSets(g), sum = (k: keyof SetBonus) => sets.reduce((a, s) => a + (s.bonus[k] ?? 0), 0);
  const pk = characterPerk(g.equippedCharacter);
  let def = sum('def') + pk.def, dodge = sum('dodge') + pk.dodge, regen = sum('regen') + pk.regen, crit = w0.critRate + sum('crit') + pk.crit, move = pk.move, sideAtk = 0;
  for (const slot of WEAR_SLOTS) {
    const id = g.gear.slots[slot];
    if (!id || !g.weapons[id] || isBroken(g, id)) continue;
    const w = getWeapon(id), m = lvMult(g, id);
    def += w.def * m; dodge += w.dodge * m; regen += w.regen * m; crit += w.critRate; move += w.move * m;
    if (slot === 'sidearm') sideAtk += w.atk * m * GEAR.sidearmAtk;
  }
  const on = !broken;
  const weapon: WeaponDef = {
    ...w0,
    atk: Math.max(1, Math.round((w0.atk * lvMult(g, w0.id) * (broken ? GEAR.brokenMult : 1) + sideAtk) * (1 + sum('atkPct') + pk.atkPct))),
    critRate: Math.min(GEAR.critCap, crit),
    stunRate: on ? Math.min(0.9, w0.stunRate + sum('stun')) : 0,
    fire: on ? Math.min(0.9, w0.fire + sum('fire')) : 0,
    bleed: on ? Math.min(0.9, w0.bleed + sum('bleed')) : 0,
  };
  return {
    weapon, def: Math.min(GEAR.defCap, def), dodge: Math.min(GEAR.dodgeCap, dodge), regen, move: Math.min(GEAR.moveCap, move),
    rangeSkip: on && w0.slot === 'ranged' ? Math.min(GEAR.rangeSkipCap, Math.max(0, w0.range - 1) * GEAR.rangeSkip) : 0,
  };
}

/** Hao mòn độ bền sau một lượt: vũ khí khi đánh, đồ mặc khi bị đánh trúng. */
export function wearGear(g: GameState, weaponUsed: boolean, gotHit: boolean): GameState {
  const dur = { ...g.gear.dur };
  const dec = (id: string, n: number) => { if (id && g.weapons[id] > 0 && getWeapon(id).durability > 0) dur[id] = Math.max(0, gearDur(g, id) - n); };
  if (weaponUsed) dec(g.equipped, GEAR.wear.weapon);
  if (weaponUsed) dec(g.gear.slots.sidearm, GEAR.wear.weapon);
  if (gotHit) for (const s of WEAR_SLOTS) if (s !== 'sidearm') dec(g.gear.slots[s], GEAR.wear.armorPerHit);
  return { ...g, gear: { ...g.gear, dur } };
}

/* ---------------- Nâng cấp & sửa chữa (làm ở Xưởng) ---------------- */

export const upgradeCap = (g: GameState): number => Math.min(GEAR.upgrade.max, GEAR.upgrade.baseCap + bLv(g, 'armory'));
export function upgradeCost(g: GameState, id: string): Partial<Resources> {
  const w = getWeapon(id), L = gearLevel(g, id), U = GEAR.upgrade, ti = TIER_ORDER.indexOf(w.tier) + 1;
  const cost: Partial<Resources> = { scrap: Math.ceil(U.scrap * ti * (L + 1)) };
  if (L + 1 >= U.chemFrom) cost.chemical = U.chemical * (L + 2 - U.chemFrom);
  const f = FRAGMENTS[w.tier], n = U.fragPerLevel[w.tier] * (L + 1);
  if (f && n > 0) cost[f.resource] = n;
  return cost;
}
export function upgradeGear(g: GameState, id: string): Result {
  const w = getWeapon(id);
  if (!g.weapons[id]) return fail('Bạn không sở hữu món này.');
  if (w.durability <= 0) return fail('Vật tiêu hao không nâng cấp được.');
  const L = gearLevel(g, id);
  if (L >= GEAR.upgrade.max) return fail('Đã đạt cấp nâng tối đa.');
  if (L >= upgradeCap(g)) return fail('Cần nâng Xưởng vũ khí để nâng món này cao hơn.');
  const cost = upgradeCost(g, id);
  if (!hasResources(g.resources, cost)) return fail('Không đủ vật liệu.');
  const dur = { ...g.gear.dur }; delete dur[id]; // nâng cấp: sửa đầy độ bền
  return ok({ ...g, resources: addResources(g.resources, cost, -1), gear: { ...g.gear, lv: { ...g.gear.lv, [id]: L + 1 }, dur } }, `⬆️ ${w.name} +${L + 1}`);
}
export function repairCost(g: GameState, id: string): Partial<Resources> {
  const w = getWeapon(id), missing = w.durability - gearDur(g, id);
  return missing > 0 ? { scrap: Math.max(1, Math.ceil(missing * GEAR.repair.scrapPerDur * (TIER_ORDER.indexOf(w.tier) + 1))) } : {};
}
export function repairGear(g: GameState, id: string): Result {
  const cost = repairCost(g, id);
  if (!g.weapons[id]) return fail('Bạn không sở hữu món này.');
  if (!cost.scrap) return fail('Món này còn nguyên.');
  if (!hasResources(g.resources, cost)) return fail(`Thiếu ${RESOURCES.scrap.name}.`);
  const dur = { ...g.gear.dur }; delete dur[id];
  return ok({ ...g, resources: addResources(g.resources, cost, -1), gear: { ...g.gear, dur } }, `🔧 Đã sửa ${getWeapon(id).name}.`);
}

export const isWearable = (w: WeaponDef): boolean => w.slot !== 'consumable' && !isWeaponSlot(w.slot);

/** Ngoại hình theo đồ đang mặc: màu bậc + dạng món (dùng cho Canvas Căn cứ và cảnh chiến đấu). */
export interface Outfit {
  helmet: string | null; armor: string | null; boots: string | null; accessory: string | null;
  main: { type: WeaponDef['type']; color: string } | null;
  side: { type: WeaponDef['type']; color: string } | null;
}
export function outfitOf(g: GameState): Outfit {
  const col = (id: string) => (id && g.weapons[id] > 0 ? TIERS[getWeapon(id).tier].color : null);
  const mk = (id: string) => (id && g.weapons[id] > 0 ? { type: getWeapon(id).type, color: TIERS[getWeapon(id).tier].color } : null);
  const s = g.gear.slots;
  return { helmet: col(s.helmet), armor: col(s.armor), boots: col(s.boots), accessory: col(s.accessory), main: mk(g.equipped), side: mk(s.sidearm) };
}

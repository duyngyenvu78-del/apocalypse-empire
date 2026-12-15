import { BALANCE, FRAGMENTS, GEAR, QUESTS, gemPriceOf, TIERS, TIER_ORDER, type GearTemplate } from '@/core/balance';
import type { GearSlot, WeaponDef, WeaponTier } from '@/core/types';

/**
 * Trang bị được SINH TỰ ĐỘNG từ bảng GEAR.templates (core/balance.ts) × 5 bậc = 75 món.
 * Muốn chỉnh cân bằng/thêm mẫu: sửa bảng đó, không cần sửa từng món. (File giữ tên cũ để không đổi import.)
 */
export const WEAPON_TIERS: WeaponTier[] = TIER_ORDER;
export const TIER_INFO: Record<WeaponTier, { label: string; color: string }> = TIERS;

/** Thông tin hiển thị theo mẫu (tên, icon, ô). */
export const GEAR_INFO: Record<string, GearTemplate> = Object.fromEntries(GEAR.templates.map((t) => [t.id, t]));
export const SLOT_ORDER: GearSlot[] = ['melee', 'ranged', 'sidearm', 'helmet', 'armor', 'boots', 'accessory', 'consumable'];

/** Bộ trang bị của một mẫu (nếu có). */
export const setOf = (tpl: string): string | undefined => Object.entries(GEAR.sets).find(([, s]) => (s.pieces as readonly string[]).includes(tpl))?.[0];

const roundTo5 = (n: number): number => Math.max(5, Math.round(n / 5) * 5);
const r2 = (n: number): number => +n.toFixed(2);

function build(t: GearTemplate, tier: WeaponTier, i: number): WeaponDef {
  const T = TIERS[tier];
  const eff = (base = 0) => (base > 0 ? r2(Math.min(0.9, base + i * GEAR.effectPerTier)) : 0);
  const atk = t.atk ? Math.round(t.atk * T.atkMult) : 0;
  const goldPrice = roundTo5(t.price * T.atkMult * T.pricePremium);
  const shopGold = roundTo5(t.price * GEAR.shopPriceMult ** i);
  return {
    id: `${t.id}_${tier}`,
    shopGold,
    shopGems: gemPriceOf(Math.ceil(shopGold / BALANCE.goldPerGem)),
    minLevel: GEAR.shopMinLevel[tier] + (t.heavy ? 3 : 0),
    tpl: t.id,
    slot: t.slot,
    type: t.look,
    tier,
    name: `${t.name} ${GEAR.tierSuffix[tier]}`,
    icon: t.icon,
    atk,
    critRate: t.crit ? r2(t.crit * (t.slot === 'accessory' ? T.gearMult : 1) + (t.slot === 'melee' || t.slot === 'ranged' ? T.critBonus : 0)) : 0,
    stunRate: eff(t.stun),
    armorPierce: t.pierce ? Math.min(0.8, r2(t.pierce + i * 0.05)) : 0,
    usesAmmo: !!t.ammo,
    speed: t.speed ?? 1,
    range: t.range ?? 0,
    durability: t.dur ? Math.round(t.dur * T.durMult) : 0,
    def: r2((t.def ?? 0) * T.gearMult),
    dodge: r2((t.dodge ?? 0) * T.gearMult),
    regen: r2((t.regen ?? 0) * T.gearMult),
    move: r2((t.move ?? 0) * T.gearMult),
    fire: t.slot === 'consumable' ? (t.fire ?? 0) : eff(t.fire),
    bleed: eff(t.bleed),
    heal: r2(Math.min(0.95, (t.heal ?? 0) * T.gearMult)),
    set: setOf(t.id),
    goldPrice,
    gemPrice: gemPriceOf(Math.ceil(goldPrice / BALANCE.goldPerGem)),
    sellPrice: Math.floor(goldPrice * BALANCE.sellRatio),
  };
}

export const WEAPONS: WeaponDef[] = GEAR.templates.flatMap((t) => WEAPON_TIERS.map((tier, i) => build(t, tier, i)));

const BY_ID: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

/** Tay không: dùng khi tháo vũ khí chính (equipped === ''). Không sở hữu, không bán được. */
export const FIST: WeaponDef = {
  ...BY_ID['knife_basic']!, id: 'fist', tpl: 'fist', name: 'Tay không', icon: '✊', atk: 1, critRate: 0, stunRate: 0, armorPierce: 0, usesAmmo: false, speed: 1, range: 0,
  durability: 0, shopGold: 0, shopGems: 0, minLevel: 1, goldPrice: 0, gemPrice: 0, sellPrice: 0, set: undefined,
};

export function getWeapon(id: string): WeaponDef {
  if (id === '' || id === 'fist') return FIST;
  const w = BY_ID[id];
  if (!w) throw new Error(`Unknown weapon: ${id}`);
  return w;
}

export const STARTER_WEAPON_ID = 'knife_basic';
export const isWeaponSlot = (s: GearSlot): boolean => s === 'melee' || s === 'ranged';

/** Các nguồn MIỄN PHÍ để có được trang bị cấp `tier` (tính từ cấu hình thật trong balance.ts). */
export function freeSourcesOf(tier: WeaponTier): string[] {
  const out: string[] = [];
  const t = TIERS[tier];
  if (t.drop.weight > 0) out.push(`công trình/bản đồ (từ ngày ${t.drop.minDay})`);
  if (t.bossDrop.weight > 0) out.push(`trùm (từ ngày ${t.bossDrop.minDay})`);
  if (t.chestWeight > 0) out.push('rương miễn phí');
  const frag = FRAGMENTS[tier];
  if (frag) {
    out.push('ghép mảnh');
    if (QUESTS.some((q) => (q.reward.resources?.[frag.resource] ?? 0) > 0)) out.push('nhiệm vụ (mảnh)');
  }
  return out;
}

/**
 * Kiểm tra lúc dev: trả về danh sách lỗi (rỗng = ổn).
 *  - mọi món Hiếm trở lên phải có ≥ 1 nguồn miễn phí;
 *  - giá vàng phải tăng dần theo bậc trong cùng mẫu.
 */
export function validateFreeAccess(): string[] {
  const errors: string[] = [];
  for (const w of WEAPONS) {
    if (w.tier !== 'basic' && freeSourcesOf(w.tier).length === 0) {
      errors.push(`${w.id} (${TIERS[w.tier].label}) không có nguồn miễn phí – vi phạm nguyên tắc không pay-to-win.`);
    }
  }
  for (const t of GEAR.templates) {
    const prices = WEAPON_TIERS.map((tier) => getWeapon(`${t.id}_${tier}`).goldPrice);
    if (!prices.every((p, i) => i === 0 || p > prices[i - 1])) errors.push(`Giá ${t.id} không tăng dần theo bậc: ${prices.join(' < ')}`);
  }
  return errors;
}

/** Mô tả ngắn các chỉ số của món (dùng cho cửa hàng/xưởng/kho). */
export function gearStatParts(w: WeaponDef): string[] {
  const p: string[] = [];
  const pc = (x: number) => `${Math.round(x * 100)}%`;
  if (w.atk) p.push(w.slot === 'consumable' ? `Sát thương ${w.atk}` : `ATK ${w.atk}`);
  if (w.heal) p.push(`Hồi ${pc(w.heal)} máu`);
  if (w.def) p.push(`Giáp ${pc(w.def)}`);
  if (w.dodge) p.push(`Né ${pc(w.dodge)}`);
  if (w.regen) p.push(`Hồi ${pc(w.regen)}/kill`);
  if (w.move) p.push(`Chạy +${pc(w.move)}`);
  if (w.critRate) p.push(`Chí mạng ${pc(w.critRate)}`);
  if (w.slot === 'melee' || w.slot === 'ranged') p.push(`Tốc ${w.speed}`, `Tầm ${w.range}`);
  if (w.stunRate) p.push(`Choáng ${pc(w.stunRate)}`);
  if (w.fire) p.push(`🔥 ${pc(w.fire)}`);
  if (w.bleed) p.push(`🩸 ${pc(w.bleed)}`);
  if (w.armorPierce) p.push(`Xuyên giáp ${pc(w.armorPierce)}`);
  if (w.durability) p.push(`Bền ${w.durability}`);
  if (w.usesAmmo) p.push('Tốn 1 đạn/phát');
  if (w.set) p.push(`Bộ ${GEAR.sets[w.set].name}`);
  return p;
}
/** Dòng súng hạng nặng (AR, Sniper, HMG, RPG, Plasma). */
export const isHeavy = (w: WeaponDef): boolean => !!GEAR_INFO[w.tpl]?.heavy;
export const HEAVY_WEAPONS: WeaponDef[] = WEAPONS.filter(isHeavy);
/** Nhãn đặc trưng của súng hạng nặng (xuyên giáp / diện rộng / tầm xa / chí mạng). */
export const HEAVY_TRAIT: Record<string, string> = { ar: 'Tốc bắn cao', sniper: 'Tầm xa · Chí mạng', hmg: 'Xuyên giáp · Bắn liên thanh', rpg: 'Nổ diện rộng · Choáng', plasma: 'Xuyên giáp · Cháy' };
export const gearBrief = (w: WeaponDef): string => `${TIER_INFO[w.tier].label} · ${gearStatParts(w).slice(0, 4).join(' · ')}`;

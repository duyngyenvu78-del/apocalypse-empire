import { characterPerk } from '@/data/characters';
import { BALANCE, machineMult, slotSide, upgradeSec } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, hasResources } from '@/core/stateUtils';
import type { GameState, Machine, MachineKind } from '@/core/types';
import { MACHINES, machineUpgradeCost, machineUpgradeGold } from '@/data/machines';
import { AD_DEFS } from '@/data/shop';
import { RESOURCES } from '@/data/resources';
import { adsUsedToday, dayKeyOf } from './clock';
import { fxGenerator } from './buildings';

export type MachineStatus = 'ok' | 'empty' | 'nopower' | 'upgrading';
export const STATUS_LABEL: Record<MachineStatus, string> = { ok: 'Hoạt động', empty: 'Hết nhiên liệu/đạn', nopower: 'Mất điện', upgrading: 'Đang nâng cấp' };

export interface MachineView { m: Machine; status: MachineStatus; powered: boolean }

/** Trạng thái từng máy: máy phát điện còn nhiên liệu cấp điện cho các máy cần điện (theo thứ tự đặt). */
export function machineViews(s: GameState): MachineView[] {
  const list = s.machines.list;
  let cap = fxGenerator(s);
  for (const m of list)
    if (m.kind === 'generator' && !m.upgrade && m.supply > 0) cap += (MACHINES.generator.powerSlots ?? 2) + Math.floor(m.level / 3);
  return list.map((m) => {
    const d = MACHINES[m.kind];
    let status: MachineStatus = 'ok';
    let powered = false;
    if (m.upgrade) status = 'upgrading';
    else if (d.supply && m.supply <= 0) status = 'empty';
    else if (d.needsPower) {
      if (cap > 0) { cap--; powered = true; } else status = 'nopower';
    }
    return { m, status, powered };
  });
}

/** Giá mở ô kế tiếp: 3 ô đầu miễn phí (0), sau đó tăng dần; null = đã mở hết. */
export const nextSlotCost = (s: GameState): number | null => {
  const n = s.machines.open.length;
  if (n >= BALANCE.machines.slotsMax) return null;
  return n < BALANCE.machines.slotsInitial ? 0 : BALANCE.machines.slotCost[n - BALANCE.machines.slotsInitial] ?? null;
};
export const isSlotOpen = (s: GameState, slot: number): boolean => s.machines.open.includes(slot);

const setList = (s: GameState, list: Machine[]): GameState => ({ ...s, machines: { ...s.machines, list } });
const patch = (s: GameState, id: string, p: Partial<Machine>): GameState => setList(s, s.machines.list.map((m) => (m.id === id ? { ...m, ...p } : m)));

export function openSlot(s: GameState, slot: number): Result {
  if (slot < 0 || slot >= BALANCE.machines.slotsMax) return fail('Ô không tồn tại.');
  if (isSlotOpen(s, slot)) return fail('Ô đã mở.');
  const c = nextSlotCost(s);
  if (c === null) return fail('Đã mở tối đa số ô.');
  if (s.gold < c) return fail('Không đủ vàng.');
  const open = [...s.machines.open, slot].sort((a, b) => a - b);
  return ok({ ...s, gold: s.gold - c, machines: { ...s.machines, open, slots: open.length } }, 'Đã mở ô đặt máy!');
}

export function buildMachine(s: GameState, kind: MachineKind, slot: number): Result {
  const d = MACHINES[kind];
  if (!isSlotOpen(s, slot)) return fail('Ô chưa mở.');
  if (s.machines.list.some((m) => m.slot === slot)) return fail('Ô đã có máy.');
  if (s.gold < d.buildGold || !hasResources(s.resources, d.buildCost)) return fail('Không đủ vàng hoặc vật liệu.');
  const m: Machine = { id: `${kind}-${Date.now().toString(36)}-${slot}`, kind, slot, level: 1, supply: d.supply ? d.supply.cap : 0, upgrade: null };
  return ok({ ...setList(s, [...s.machines.list, m]), gold: s.gold - d.buildGold, resources: addResources(s.resources, d.buildCost, -1) }, `${d.icon} Đã đặt ${d.name}.`);
}

/** Tháo máy khỏi ô, thu hồi 100% về kho (giữ cấp & nhiên liệu). Máy đang nâng cấp thì không tháo được. */
export function dismantleMachine(s: GameState, id: string): Result {
  const m = s.machines.list.find((x) => x.id === id);
  if (!m) return fail('Không tìm thấy máy.');
  if (m.upgrade) return fail('Máy đang nâng cấp, chưa tháo được.');
  const list = s.machines.list.filter((x) => x.id !== id);
  return ok({ ...s, machines: { ...s.machines, list, stock: [...s.machines.stock, m] } }, `🧰 Đã tháo ${MACHINES[m.kind].name} về kho.`);
}

/** Gắn một máy trong kho vào ô trống (miễn phí). */
export function placeStock(s: GameState, id: string, slot: number): Result {
  const m = s.machines.stock.find((x) => x.id === id);
  if (!m) return fail('Máy không còn trong kho.');
  if (!isSlotOpen(s, slot)) return fail('Ô chưa mở.');
  if (s.machines.list.some((x) => x.slot === slot)) return fail('Ô đã có máy.');
  return ok({ ...s, machines: { ...s.machines, list: [...s.machines.list, { ...m, slot }], stock: s.machines.stock.filter((x) => x.id !== id) } }, `${MACHINES[m.kind].icon} Đã gắn ${MACHINES[m.kind].name} (Cấp ${m.level}).`);
}

export function startUpgrade(s: GameState, id: string, now = Date.now()): Result {
  const m = s.machines.list.find((x) => x.id === id);
  if (!m) return fail('Không tìm thấy máy.');
  if (m.upgrade) return fail('Đang nâng cấp.');
  if (m.level >= BALANCE.machines.maxLevel) return fail('Đã đạt cấp tối đa.');
  const d = MACHINES[m.kind];
  const gold = machineUpgradeGold(d, m.level), cost = machineUpgradeCost(d, m.level);
  if (s.gold < gold || !hasResources(s.resources, cost)) return fail('Không đủ vàng hoặc vật liệu.');
  const ms = upgradeSec(m.level) * 1000;
  return ok({ ...patch(s, id, { upgrade: { startedAt: now, endsAt: now + ms } }), gold: s.gold - gold, resources: addResources(s.resources, cost, -1) }, `⏳ Bắt đầu nâng cấp ${d.name}.`);
}

/** Kiểm tra trước khi chiếu quảng cáo rút ngắn. */
export function canSpeedUp(s: GameState, id: string): string | null {
  const m = s.machines.list.find((x) => x.id === id);
  if (!m?.upgrade) return 'Máy không đang nâng cấp.';
  if ((adsUsedToday(s).speedUp ?? 0) >= (AD_DEFS.speedUp.dailyLimit ?? 0)) return 'Hết lượt rút ngắn hôm nay.';
  return null;
}

export function speedUp(s: GameState, id: string, now = Date.now()): Result {
  const err = canSpeedUp(s, id);
  if (err) return fail(err);
  const m = s.machines.list.find((x) => x.id === id)!;
  const left = m.upgrade!.endsAt - now;
  const cut = Math.max(BALANCE.machines.adCutMinSec * 1000, left * BALANCE.machines.adCutPct);
  const used = adsUsedToday(s, now);
  const base = { ...s, adsDate: dayKeyOf(now), adsToday: { ...used, speedUp: (used.speedUp ?? 0) + 1 } };
  return ok(patch(base, id, { upgrade: { ...m.upgrade!, endsAt: m.upgrade!.endsAt - cut } }), `⏩ Giảm ${Math.round(Math.min(cut, left) / 1000)} giây.`);
}

/** Hoàn tất các nâng cấp đã đủ thời gian. Trả về chính state cũ nếu không có gì đổi. */
export function settleMachines(s: GameState, now = Date.now()): GameState {
  if (!s.machines.list.some((m) => m.upgrade && m.upgrade.endsAt <= now)) return s;
  return setList(s, s.machines.list.map((m) => (m.upgrade && m.upgrade.endsAt <= now ? { ...m, level: m.level + 1, upgrade: null } : m)));
}

export function refill(s: GameState, id: string): Result {
  const m = s.machines.list.find((x) => x.id === id);
  const sup = m && MACHINES[m.kind].supply;
  if (!m || !sup) return fail('Máy này không cần tiếp tế.');
  const gap = sup.cap - m.supply;
  if (gap <= 0) return fail('Máy đã đầy.');
  const have = s.resources[sup.resource];
  if (have < 1) return fail(`Hết ${RESOURCES[sup.resource].name}. Hãy đi bản đồ nhặt thêm!`);
  const items = Math.min(have, Math.ceil(gap / sup.unitsPerItem));
  return ok({ ...patch(s, id, { supply: Math.min(sup.cap, m.supply + items * sup.unitsPerItem) }), resources: addResources(s.resources, { [sup.resource]: items }, -1) }, `${RESOURCES[sup.resource].icon} Nạp ${items}.`);
}

/** Cảnh canvas báo lượng tiêu hao theo thời gian thực. */
export function consumeSupply(s: GameState, usage: Record<string, number>): GameState {
  const keep = 1 - characterPerk(s.equippedCharacter).machineSave; // Kỹ sư: tiết kiệm đạn/nhiên liệu
  return setList(s, s.machines.list.map((m) => (usage[m.id] ? { ...m, supply: Math.max(0, m.supply - usage[m.id] * keep) } : m)));
}

/** Tháp súng đang hoạt động có lính canh (mỗi tháp 1 lính, theo thứ tự đặt). */
export function guardedTowers(s: GameState, views: MachineView[] = machineViews(s)): Set<string> {
  let left = s.survivors.guards;
  const out = new Set<string>();
  for (const v of views) if (left > 0 && v.m.kind === 'tower' && v.status === 'ok') { out.add(v.m.id); left--; }
  return out;
}
export const guardMult = (): number => 1 + BALANCE.survivors.guardBonus;

/** Sức mạnh phòng thủ hiện tại (chỉ máy đang hoạt động). */
export const defensePower = (s: GameState): number => sidePower(s).reduce((a, b) => a + b, 0);
/** Sức máy theo từng hướng [trên, phải, dưới, trái]. */
export const sidePower = (s: GameState): number[] => {
  const out = [0, 0, 0, 0], views = machineViews(s), guarded = guardedTowers(s, views);
  for (const v of views) if (v.status === 'ok') out[slotSide(v.m.slot)] += MACHINES[v.m.kind].nightPower * machineMult(v.m.level) * (guarded.has(v.m.id) ? guardMult() : 1);
  return out;
};

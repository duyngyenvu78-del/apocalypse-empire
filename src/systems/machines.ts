import { BALANCE, machineMult, nightWave, upgradeSec } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { addResources, hasResources } from '@/core/stateUtils';
import type { GameState, Machine, MachineKind } from '@/core/types';
import { MACHINES, machineUpgradeCost, machineUpgradeGold } from '@/data/machines';
import { AD_DEFS } from '@/data/shop';
import { RESOURCES } from '@/data/resources';

export type MachineStatus = 'ok' | 'empty' | 'nopower' | 'upgrading';
export const STATUS_LABEL: Record<MachineStatus, string> = { ok: 'Hoạt động', empty: 'Hết nhiên liệu/đạn', nopower: 'Mất điện', upgrading: 'Đang nâng cấp' };

export interface MachineView { m: Machine; status: MachineStatus; powered: boolean }

/** Trạng thái từng máy: máy phát điện còn nhiên liệu cấp điện cho các máy cần điện (theo thứ tự đặt). */
export function machineViews(s: GameState): MachineView[] {
  const list = s.machines.list;
  let cap = 0;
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

const slotCost = (s: GameState): number | null => BALANCE.machines.slotCost[s.machines.slots - BALANCE.machines.slotsInitial] ?? null;
export const nextSlotCost = (s: GameState): number | null => (s.machines.slots >= BALANCE.machines.slotsMax ? null : slotCost(s));

const setList = (s: GameState, list: Machine[]): GameState => ({ ...s, machines: { ...s.machines, list } });
const patch = (s: GameState, id: string, p: Partial<Machine>): GameState => setList(s, s.machines.list.map((m) => (m.id === id ? { ...m, ...p } : m)));

export function buySlot(s: GameState): Result {
  const c = nextSlotCost(s);
  if (c === null) return fail('Đã mở tối đa số ô.');
  if (s.gold < c) return fail('Không đủ Xu.');
  return ok({ ...s, gold: s.gold - c, machines: { ...s.machines, slots: s.machines.slots + 1 } }, 'Đã mở thêm ô đặt máy!');
}

export function buildMachine(s: GameState, kind: MachineKind, slot: number): Result {
  const d = MACHINES[kind];
  if (slot < 0 || slot >= s.machines.slots) return fail('Ô chưa mở.');
  if (s.machines.list.some((m) => m.slot === slot)) return fail('Ô đã có máy.');
  if (s.gold < d.buildGold || !hasResources(s.resources, d.buildCost)) return fail('Không đủ xu hoặc vật liệu.');
  const m: Machine = { id: `${kind}-${Date.now().toString(36)}-${slot}`, kind, slot, level: 1, supply: d.supply ? Math.round(d.supply.cap / 2) : 0, upgrade: null };
  return ok({ ...setList(s, [...s.machines.list, m]), gold: s.gold - d.buildGold, resources: addResources(s.resources, d.buildCost, -1) }, `${d.icon} Đã đặt ${d.name}.`);
}

export function startUpgrade(s: GameState, id: string, now = Date.now()): Result {
  const m = s.machines.list.find((x) => x.id === id);
  if (!m) return fail('Không tìm thấy máy.');
  if (m.upgrade) return fail('Đang nâng cấp.');
  if (m.level >= BALANCE.machines.maxLevel) return fail('Đã đạt cấp tối đa.');
  const d = MACHINES[m.kind];
  const gold = machineUpgradeGold(d, m.level), cost = machineUpgradeCost(d, m.level);
  if (s.gold < gold || !hasResources(s.resources, cost)) return fail('Không đủ xu hoặc vật liệu.');
  const ms = upgradeSec(m.level) * 1000;
  return ok({ ...patch(s, id, { upgrade: { startedAt: now, endsAt: now + ms } }), gold: s.gold - gold, resources: addResources(s.resources, cost, -1) }, `⏳ Bắt đầu nâng cấp ${d.name}.`);
}

/** Kiểm tra trước khi chiếu quảng cáo rút ngắn. */
export function canSpeedUp(s: GameState, id: string): string | null {
  const m = s.machines.list.find((x) => x.id === id);
  if (!m?.upgrade) return 'Máy không đang nâng cấp.';
  if ((s.adsToday.speedUp ?? 0) >= (AD_DEFS.speedUp.dailyLimit ?? 0)) return 'Hết lượt rút ngắn hôm nay.';
  return null;
}

export function speedUp(s: GameState, id: string, now = Date.now()): Result {
  const err = canSpeedUp(s, id);
  if (err) return fail(err);
  const m = s.machines.list.find((x) => x.id === id)!;
  const left = m.upgrade!.endsAt - now;
  const cut = Math.max(BALANCE.machines.adCutMinSec * 1000, left * BALANCE.machines.adCutPct);
  const base = { ...s, adsToday: { ...s.adsToday, speedUp: (s.adsToday.speedUp ?? 0) + 1 } };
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
  return setList(s, s.machines.list.map((m) => (usage[m.id] ? { ...m, supply: Math.max(0, m.supply - usage[m.id]) } : m)));
}

/** Sức mạnh phòng thủ hiện tại (chỉ máy đang hoạt động). */
export const defensePower = (s: GameState): number =>
  machineViews(s).reduce((a, v) => a + (v.status === 'ok' ? MACHINES[v.m.kind].nightPower * machineMult(v.m.level) : 0), 0);

/** Đêm quái tấn công: phòng thủ thiếu thì mất máu + xu; máy hoạt động tiêu hao tiếp tế. */
export function resolveNight(s: GameState, maxHp: number): { state: GameState; lines: string[] } {
  const wave = nightWave(s.day);
  if (wave <= 0) return { state: s, lines: ['🌙 Đêm yên tĩnh.'] };
  const def = defensePower(s);
  const views = machineViews(s);
  const list = s.machines.list.map((m) => {
    const sup = MACHINES[m.kind].supply;
    const v = views.find((x) => x.m.id === m.id)!;
    return sup && v.status === 'ok' ? { ...m, supply: Math.max(0, m.supply - Math.ceil(sup.cap * BALANCE.machines.nightSupplyUsePct)) } : m;
  });
  let out = setList(s, list);
  const deficit = Math.max(0, 1 - def / wave);
  if (deficit <= 0) return { state: out, lines: [`🛡️ Máy móc chặn đứng đợt tấn công (phòng thủ ${Math.round(def)}/${Math.round(wave)}).`] };
  const hpLoss = Math.round(maxHp * BALANCE.machines.deficitHpPct * deficit);
  const goldLoss = Math.round(s.gold * BALANCE.machines.deficitGoldPct * deficit);
  out = { ...out, hp: Math.max(1, out.hp - hpLoss), gold: out.gold - goldLoss };
  return { state: out, lines: [`💥 Phòng thủ yếu (${Math.round(def)}/${Math.round(wave)})! Quái tràn vào: -${hpLoss} ❤️, -${goldLoss} 🪙. Hãy nâng cấp/tiếp tế máy.`] };
}

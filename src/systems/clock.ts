import { BALANCE, atkScale, fenceArmorOf, fenceMaxOf, fenceSideMaxOf, houseHealOf, foodNeedOf, hpScale, maxHpOf, nightCount, nightPlan, rewardScale, slotSide } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { clampHp } from '@/core/stateUtils';
import type { CycleState, GameState, NightState } from '@/core/types';
import { MACHINES, machineDamage } from '@/data/machines';
import { guardMult, guardedTowers, machineViews } from './machines';
import { settleSurvivors } from './survivors';
import { fxClinicHeal, fxClinicMeds, fxGreenhouse, fxKitchen, fxPurifier, fxStorage } from './buildings';

/* ============================ NGÀY SINH TỒN = NGÀY THẬT ============================
 * Chỉ +1 khi mở game vào một ngày thật LỚN HƠN ngày đã lưu (đổi giờ lùi / múi giờ không gây +1 hay lặp thưởng).
 * Nghỉ nhiều ngày vẫn chỉ +1. Mọi thứ "hằng ngày/tuần" (nhiệm vụ, rương, lượt quảng cáo) reset theo dayKey/weekKey.
 */
/** Múi giờ tính "ngày game". Đổi hằng số này để chuyển sang giờ quốc tế / theo người chơi (vd. Intl.DateTimeFormat().resolvedOptions().timeZone). */
export const GAME_TIMEZONE = 'Asia/Ho_Chi_Minh';

const pad = (n: number): string => String(n).padStart(2, '0');
const dtf = new Intl.DateTimeFormat('en-US', { timeZone: GAME_TIMEZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });

export interface ZonedParts { y: number; mo: number; d: number; h: number; mi: number; s: number; /** 0 = Chủ nhật … 6 = Thứ bảy */ dow: number }
/** Thời điểm `now` quy ra giờ của GAME_TIMEZONE. */
export function zonedParts(now = Date.now()): ZonedParts {
  const p: Record<string, number> = {};
  for (const x of dtf.formatToParts(new Date(now))) if (x.type !== 'literal') p[x.type] = Number(x.value);
  const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  return { y: p.year, mo: p.month, d: p.day, h: p.hour % 24, mi: p.minute, s: p.second, dow };
}

const SEEN_KEY = 'apocalypse-empire.maxday';
let seenDay = ((): string => { try { return localStorage.getItem(SEEN_KEY) ?? ''; } catch { return ''; } })();

const SEEN_MS_KEY = 'apocalypse-empire.maxms';
let seenMs = ((): number => { try { return Number(localStorage.getItem(SEEN_MS_KEY)) || 0; } catch { return 0; } })();
/**
 * Giờ dùng cho đếm ngược nâng cấp: "thời điểm lớn nhất đã thấy" (cùng ý tưởng seenDay). Đồng hồ máy chỉnh lùi thì vẫn
 * coi là mốc đã thấy → không kéo dài / không lặp lại thời gian nâng cấp. Ghi lại tối đa ~1 lần/giây.
 */
export const upgradeNow = (): number => {
  const t = Date.now();
  if (t > seenMs) {
    const save = t - seenMs > 1000;
    seenMs = t;
    if (save) try { localStorage.setItem(SEEN_MS_KEY, String(t)); } catch { /* bỏ qua */ }
  }
  return seenMs;
};
/** Còn lại (ms) của một việc nâng cấp; chặn bởi tổng thời lượng để chỉnh giờ lùi không kéo dài thêm. */
export const upgradeLeftMs = (j: { startedAt: number; upgradeEndTime: number }, now = upgradeNow()): number => Math.max(0, Math.min(j.upgradeEndTime - now, j.upgradeEndTime - j.startedAt));

/**
 * Ngày (theo GAME_TIMEZONE) dạng YYYY-MM-DD (so sánh chuỗi = so sánh thời gian).
 * Chống chỉnh giờ lùi: nhớ "ngày cao nhất đã thấy"; ngày hiện tại nhỏ hơn thì vẫn coi là ngày đó
 * (không làm mới lượt quảng cáo, giới hạn mua, nhiệm vụ). Chỉ mốc gần hiện tại (±2 ngày) mới được ghi nhớ.
 */
export const dayKeyOf = (now = Date.now()): string => {
  const z = zonedParts(now), k = `${z.y}-${pad(z.mo)}-${pad(z.d)}`;
  if (Math.abs(now - Date.now()) < 2 * 86400_000 && k > seenDay) {
    seenDay = k;
    try { localStorage.setItem(SEEN_KEY, k); } catch { /* bỏ qua */ }
  }
  return k > seenDay ? k : seenDay;
};

/** Mốc (ms) 00:00 thứ Hai của tuần chứa `now`, theo GAME_TIMEZONE – MỘT hàm dùng chung cho Chợ liên minh và Lãnh thổ. */
export function weekStartOf(now = Date.now()): number {
  const [y, mo, d] = dayKeyOf(now).split('-').map(Number);
  const dow = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  const z = zonedParts(now), offset = Date.UTC(z.y, z.mo - 1, z.d, z.h, z.mi, z.s) - Math.floor(now / 1000) * 1000;
  return Date.UTC(y, mo - 1, d - ((dow + 6) % 7)) - offset;
}

/** Thứ Hai của tuần chứa `now` (theo GAME_TIMEZONE), YYYY-MM-DD. */
export function weekKeyOf(now = Date.now()): string {
  const z = zonedParts(weekStartOf(now) + 12 * 3600_000);
  return `${z.y}-${pad(z.mo)}-${pad(z.d)}`;
}

/** Số giây còn lại tới 00:00 (làm mới ngày) theo GAME_TIMEZONE. */
export const secToNextDay = (now = Date.now()): number => {
  const z = zonedParts(now);
  return 86400 - (z.h * 3600 + z.mi * 60 + z.s);
};

/** Lượt quảng cáo đã dùng hôm nay (hết hạn theo dayKey thì coi là 0). */
export const adsUsedToday = (s: GameState, now = Date.now()): GameState['adsToday'] => (s.adsDate === dayKeyOf(now) ? s.adsToday : {});

export interface DailyResult { state: GameState; /** Ngày thật mới → hiện màn "NGÀY X". */ isNew: boolean }

export function checkDailyReset(s: GameState, now = Date.now()): DailyResult {
  const key = dayKeyOf(now);
  if (!s.dayKey) return { state: { ...s, dayKey: key, adsDate: key }, isNew: true }; // game mới: mở đầu Ngày 1
  if (key <= s.dayKey) return { state: s, isNew: false };
  const day = s.day + 1;
  return {
    isNew: true,
    state: {
      ...s, day, bestDay: Math.max(s.bestDay, day), dayKey: key,
      adsToday: {}, adsDate: key,
      energy: Math.max(s.energy, BALANCE.energyPerDay),
      fenceSides: s.fenceSides.map((h) => Math.min(fenceSideMaxOf(day, s.fenceLv), h)),
    },
  };
}

export function checkWeeklyReset(s: GameState, now = Date.now()): { state: GameState; isNew: boolean } {
  const key = weekKeyOf(now);
  if (!s.weekKey) return { state: { ...s, weekKey: key }, isNew: false };
  if (key <= s.weekKey) return { state: s, isNew: false };
  // Chỗ gắn thêm thứ chỉ reset theo tuần: lượt mua Chợ Liên minh.
  return { state: { ...s, weekKey: key, allianceShop: { ...s.allianceShop, weekKey: key, bought: {} } }, isNew: true };
}

/* ============================ CHU KỲ NGÀY-ĐÊM (đồng hồ game) ============================ */
const C = BALANCE.cycle;
export const CYCLE_SEC = C.daySec + C.nightSec;
export const isNightAt = (t: number): boolean => t >= C.daySec;

export const initialCycle = (): CycleState => ({ t: 0, night: null, warned: false, energyAcc: 0 });

const ramp = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Độ sáng 0.12 (đêm) … 1 (ban ngày) theo vị trí chu kỳ; liên tục tại chỗ nối chu kỳ. */
export function lightAt(t: number): number {
  const tw = C.twilightSec, N = 0.12;
  const duskA = ramp((t - (C.daySec - tw)) / (2 * tw));
  const dawnA = t < C.daySec + C.nightSec / 2 ? ramp((t + tw) / (2 * tw)) : ramp((t - (CYCLE_SEC - tw)) / (2 * tw));
  return N + (1 - N) * (t < C.daySec + C.nightSec / 2 ? dawnA * (1 - duskA) : dawnA);
}

export interface NightReport {
  day: number;
  lines: string[];
  starved: boolean;
  /** Máu hồi do nghỉ đêm (để nhân đôi bằng quảng cáo). */
  restHeal: number;
}
export type ClockEvent = 'dusk' | 'nightStart' | 'breach' | 'nightEnd';
export interface ClockResult { state: GameState; events: ClockEvent[]; report?: NightReport }

const monsterHp = (day: number): number => BALANCE.night.monsterHp * hpScale(day);

/** Cộng sát thương vào đàn quái của một hướng. Dư sát thương dồn sang con kế. */
function strike(nt: NightState, side: number, dmg: number): NightState {
  const mHp = monsterHp(nt.day);
  const front = [...nt.dirFront], killed = [...nt.dirKilled];
  front[side] -= dmg;
  while (front[side] <= 0 && killed[side] < nt.dirSpawned[side]) { killed[side]++; front[side] += mHp; }
  if (killed[side] >= nt.dirSpawned[side]) front[side] = mHp;
  return { ...nt, dirFront: front, dirKilled: killed, killed: killed.reduce((a, b) => a + b, 0) };
}
export const nightActive = (nt: NightState | null): number => (nt ? nt.spawned - nt.killed : 0);
/** Quái đang sống theo từng hướng. */
export const nightActiveBy = (nt: NightState | null): number[] => (nt ? nt.dirSpawned.map((n, i) => n - nt.dirKilled[i]) : [0, 0, 0, 0]);

/** Người chơi chạm quái ban đêm (canvas gọi). `side` = hướng của con quái bị chạm. */
export function hitNight(s: GameState, dmg: number, side?: number): GameState {
  const nt = s.cycle.night;
  if (!nt || nightActive(nt) <= 0) return s;
  const by = nightActiveBy(nt);
  const t = side !== undefined && by[side] > 0 ? side : by.findIndex((n) => n > 0);
  return { ...s, cycle: { ...s.cycle, night: strike(nt, t, dmg) } };
}

/** Số quái đã xuất hiện theo thời gian đêm (đợt). `lag` = giây di chuyển tới rào. */
function spawnedBy(total: number, elapsed: number, lag = 0): number {
  const n = BALANCE.night, e = elapsed - lag;
  if (e < 0 || total <= 0) return 0;
  const waveGap = (C.nightSec * n.spanPct) / n.waves;
  const due = Math.min(n.waves, Math.floor(e / waveGap) + 1);
  return Math.min(total, Math.ceil((total * due) / n.waves));
}

/** Mô phỏng `seg` giây ban đêm: máy móc bắn theo hướng của mình, quái đập rào, thủng rào thì mất lương/vàng. */
function nightStep(g: GameState, seg: number, elapsed: number, events: ClockEvent[]): GameState {
  let nt = g.cycle.night;
  if (!nt) return g;
  const n = BALANCE.night;
  const sp = nt.dirTotal.map((t, i) => Math.max(nt!.dirSpawned[i], spawnedBy(t, elapsed)));
  nt = { ...nt, dirSpawned: sp, spawned: sp.reduce((a, b) => a + b, 0) };
  const activeBy = nightActiveBy(nt), active = nt.spawned - nt.killed;
  const reachedBy = nt.dirTotal.map((t, i) => Math.max(0, Math.min(activeBy[i], spawnedBy(t, elapsed, 7) - nt!.dirKilled[i])));
  let list = g.machines.list;
  const dmg = [0, 0, 0, 0];
  if (active > 0) {
    const views = machineViews(g), guarded = guardedTowers(g, views);
    list = list.map((m) => {
      const d = MACHINES[m.kind], v = views.find((x) => x.m.id === m.id);
      if (!v || v.status !== 'ok') return m;
      if (d.fx === 'power') return views.some((x) => x.powered) ? { ...m, supply: Math.max(0, m.supply - seg / d.interval) } : m;
      if (d.damage <= 0) return m;
      const side = slotSide(m.slot);
      const close = d.fx === 'bolt' ? activeBy[side] > 0 : reachedBy[side] > 0; // bẫy gai / phun lửa chỉ trúng quái đang ở sát rào
      const useSec = d.supply ? Math.min(seg, (m.supply * d.interval)) : seg;
      if (close) dmg[side] += (machineDamage(d, m.level) * (guarded.has(m.id) ? guardMult() : 1) / d.interval) * useSec * (d.fx === 'bolt' ? 1 : Math.min(activeBy[side], n.aoeFactor));
      return d.supply && close ? { ...m, supply: Math.max(0, m.supply - useSec / d.interval) } : m;
    });
    for (let i = 0; i < 4; i++) if (dmg[i] > 0) nt = strike(nt, i, dmg[i]);
  }
  const sides = [...g.fenceSides];
  let gold = g.gold, food = g.resources.food;
  // Quái đập đúng cạnh rào của hướng mình đến.
  const aliveBy = reachedBy.map((r, i) => Math.max(0, Math.min(r, nt!.dirSpawned[i] - nt!.dirKilled[i])));
  const alive = aliveBy.reduce((a, b) => a + b, 0);
  nt = { ...nt, attacking: alive > 0 };
  if (alive > 0) {
    let lost = 0, broke = false;
    for (let i = 0; i < sides.length; i++) {
      const loss = Math.min(sides[i], aliveBy[i] * n.monsterFenceDps * atkScale(nt.day) * seg * (1 - fenceArmorOf(g.fenceLv)));
      sides[i] -= loss; lost += loss;
      if (aliveBy[i] > 0 && sides[i] <= 0.01) broke = true;
    }
    nt = { ...nt, fenceLost: nt.fenceLost + lost };
    if (broke && !nt.breached) {
      const keep = 1 - fxStorage(g), goldLost = Math.round(gold * n.breachGoldPct * keep), foodLost = Math.round(food * n.breachFoodPct * keep);
      gold -= goldLost; food -= foodLost;
      for (let i = 0; i < sides.length; i++) if (sides[i] <= 0.01) sides[i] = Math.round(fenceSideMaxOf(nt.day, g.fenceLv) * BALANCE.fence.minAfterBreach);
      // Quái cướp xong bỏ đi: đêm này không bị đập thêm, game tiếp tục.
      nt = { ...nt, breached: true, goldLost, foodLost, total: nt.killed, spawned: nt.killed, dirTotal: [...nt.dirKilled], dirSpawned: [...nt.dirKilled], attacking: false };
      events.push('breach');
    }
  }
  return { ...g, gold, fenceSides: sides, resources: { ...g.resources, food }, machines: { ...g.machines, list }, cycle: { ...g.cycle, night: nt } };
}

function startNight(g: GameState): GameState {
  const plan = nightPlan(g.day), z = [0, 0, 0, 0];
  const night: NightState = { day: g.day, total: plan.reduce((a, b) => a + b, 0), spawned: 0, killed: 0, dirTotal: plan, dirSpawned: [...z], dirKilled: [...z], dirFront: plan.map(() => monsterHp(g.day)), frontHp: monsterHp(g.day), fenceLost: 0, breached: false, goldLost: 0, foodLost: 0, attacking: false };
  return { ...g, cycle: { ...g.cycle, night } };
}

/** Hết đêm: ăn lương thực, hồi máu, thưởng nhỏ, tổng kết. */
function endNight(g0: GameState): { state: GameState; report: NightReport } {
  const nt = g0.cycle.night;
  const day = nt?.day ?? g0.day, kills = nt?.killed ?? 0;
  const lines: string[] = [];
  const need = foodNeedOf(day), max = maxHpOf(day);
  // Dân sống sót làm việc & ăn sau khi chừa phần của người chơi.
  const sv = settleSurvivors(g0, need, !nt?.breached);
  const g = sv.state;
  let hp = g.hp, food = g.resources.food + fxKitchen(g), restHeal = 0, starved = false;
  const meds = fxClinicMeds(g);
  lines.push(nightCount(day) > 0 ? `🧟 Hạ ${kills} quái.` : '🌙 Đêm yên tĩnh, không có quái tấn công.');
  if (nt && nt.fenceLost >= 1) lines.push(`🧱 Rào hư ${Math.round(nt.fenceLost)} máu (còn ${Math.round(fenceTotal(g))}/${Math.round(fenceMaxOf(g.day, g.fenceLv))}).`);
  if (nt?.breached) lines.push(`💥 Rào bị phá! Mất ${nt.foodLost} 🥫 và ${nt.goldLost} 🪙. Hãy sửa rào và nâng cấp máy.`);
  if (fxKitchen(g) > 0) lines.push(`🍳 Bếp nấu thêm ${fxKitchen(g)} 🥫.`);
  if (food >= need) {
    food -= need;
    restHeal = Math.round(max * (BALANCE.nightRestHealPct + fxClinicHeal(g) + houseHealOf(g.houseLv)));
    hp += restHeal;
    lines.push(`🥫 Ăn ${need} lương thực.`, `😴 Nghỉ ngơi hồi ${restHeal} máu.`);
  } else {
    starved = true;
    const loss = Math.round(max * BALANCE.starvationDamagePct * (1 - fxPurifier(g)));
    hp = Math.max(1, hp - loss);
    food = 0;
    lines.push(`⚠️ Không đủ lương thực (cần ${need})! Bạn đói, mất ${loss} máu.`);
  }
  if (meds > 0) lines.push(`🏥 Trạm y tế tạo +${meds} 💊.`);
  lines.push(...sv.lines);
  const reward = Math.round(((nt?.breached ? 0 : BALANCE.night.rewardGoldBase) + kills * BALANCE.night.rewardGoldPerKill) * rewardScale(day));
  if (reward > 0) lines.push(`🎁 Thưởng sống sót: +${reward} 🪙.`);
  const next: GameState = {
    ...g, gold: g.gold + reward, resources: { ...g.resources, food, medicine: g.resources.medicine + meds },
    stats: { ...g.stats, kills: g.stats.kills + kills, nights: g.stats.nights + 1 },
    cycle: { ...g.cycle, night: null },
  };
  next.hp = clampHp(next, hp);
  return { state: next, report: { day, lines, starved, restHeal } };
}

/** Cho đồng hồ chạy `segIn` giây (đã chia theo mốc sáng/đêm, không vượt qua mốc nào). */
function advance(g: GameState, seg: number, events: ClockEvent[]): GameState {
  const t0 = g.cycle.t, t1 = t0 + seg;
  const cyc: CycleState = { ...g.cycle, t: t1 }; // năng lượng hồi theo đồng hồ thật (systems/energy.ts), không theo đồng hồ game
  let out: GameState = { ...g, cycle: cyc };
  if (t0 < C.daySec) {
    // Ban ngày: cây lớn, rào tự sửa chậm.
    out = {
      ...out,
      plots: out.plots.some((p) => p.cropId) ? out.plots.map((p) => (p.cropId ? { ...p, grown: p.grown + seg * (1 + fxGreenhouse(out)) } : p)) : out.plots,
      fenceSides: out.fenceSides.map((h) => Math.min(fenceSideMaxOf(out.day, out.fenceLv), h + (BALANCE.fence.dayRegenPerSec / BALANCE.fence.sides) * seg)),
    };
    if (!cyc.warned && t1 >= C.daySec - C.duskWarnSec) { out = { ...out, cycle: { ...out.cycle, warned: true } }; events.push('dusk'); }
  } else out = nightStep(out, seg, (t0 + t1) / 2 - C.daySec, events);
  return out;
}

/** Một nhịp đồng hồ game. Thuần hàm: gọi lặp với dt nhỏ (≤ maxTickSec). */
export function stepClock(s: GameState, dtIn: number): ClockResult {
  let dt = Math.max(0, Math.min(dtIn, C.maxTickSec));
  const events: ClockEvent[] = [];
  let g = s, report: NightReport | undefined;
  while (dt > 1e-6) {
    const t = g.cycle.t;
    const boundary = t < C.daySec ? C.daySec : CYCLE_SEC;
    const seg = Math.min(dt, boundary - t);
    g = advance(g, seg, events);
    dt -= seg;
    const nt = g.cycle.t;
    if (nt >= CYCLE_SEC - 1e-6) {
      const r = endNight(g);
      g = { ...r.state, cycle: { ...r.state.cycle, t: 0, warned: false } };
      report = r.report;
      events.push('nightEnd');
    } else if (nt >= C.daySec - 1e-6 && !g.cycle.night && t < C.daySec) {
      g = startNight({ ...g, cycle: { ...g.cycle, t: C.daySec } });
      events.push('nightStart');
    }
  }
  return { state: g, events, report };
}

/** Mở game giữa đêm: tua nốt phần đêm còn lại (chỉ máy móc phòng thủ) để không né được đêm bằng cách thoát game. */
export function settleOpenedGame(s: GameState): ClockResult {
  const events: ClockEvent[] = [];
  if (s.cycle.t < C.daySec) return { state: s, events };
  let g = s.cycle.night ? s : startNight(s), report: NightReport | undefined;
  for (let i = 0; i < CYCLE_SEC && !report; i++) {
    const r = stepClock(g, 1);
    g = r.state; report = r.report; events.push(...r.events);
  }
  return { state: g, events, report };
}

export const fenceMax = (s: GameState): number => Math.round(fenceMaxOf(s.day, s.fenceLv));
export const fenceSideMax = (s: GameState): number => fenceSideMaxOf(s.day, s.fenceLv);
export const fenceTotal = (s: GameState): number => s.fenceSides.reduce((a, b) => a + b, 0);
/** Cạnh rào đã hỏng (còn thiếu ≥ 1 máu). */
export const sideDamaged = (s: GameState, side: number): boolean => fenceSideMax(s) - (s.fenceSides[side] ?? 0) >= 1;
/** Vàng cần để sửa đầy một cạnh (`side` bỏ trống = cả 4 cạnh). */
export const repairCost = (s: GameState, side?: number): number => {
  const sides = side === undefined ? s.fenceSides.map((_, i) => i) : [side];
  return Math.ceil(sides.reduce((a, i) => a + Math.max(0, fenceSideMax(s) - (s.fenceSides[i] ?? 0)), 0) * BALANCE.fence.repairGoldPerHp);
};

/** Sửa rào bằng vàng: một cạnh (`side`) hoặc lần lượt cả 4 cạnh; sửa tối đa trong khả năng chi trả. */
export function repairFence(s: GameState, side?: number): Result {
  const per = BALANCE.fence.repairGoldPerHp, max = fenceSideMax(s);
  const order = side === undefined ? s.fenceSides.map((_, i) => i) : [side];
  if (!order.some((i) => sideDamaged(s, i))) return fail('Rào còn nguyên.');
  let budget = Math.floor(s.gold / per), healed = 0;
  if (budget < 1) return fail('Không đủ vàng để sửa rào.');
  const sides = [...s.fenceSides];
  for (const i of order) {
    const hp = Math.min(max - sides[i], budget);
    if (hp <= 0) continue;
    sides[i] += hp; budget -= hp; healed += hp;
  }
  return ok({ ...s, gold: s.gold - Math.ceil(healed * per), fenceSides: sides }, `🧱 Sửa rào +${Math.round(healed)} máu.`);
}

/** Tiêu năng lượng khi bắt đầu đánh một con quái ban ngày. */
export function spendEnergy(s: GameState, n: number): Result {
  if (s.energy < n) return fail('Hết năng lượng! Năng lượng tự hồi dần theo thời gian.');
  return ok({ ...s, energy: s.energy - n });
}

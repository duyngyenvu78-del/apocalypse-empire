import { BALANCE, FRAGMENTS, GEAR, FRAGMENT_DROP, TIERS, isBossDay, maxHpOf, rewardScale } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { chance, randInt, type Rng, weightedPick } from '@/core/rng';
import { addResources, addWeapon, clampHp } from '@/core/stateUtils';
import type { Enemy, GameState, LocationId, Resources, Run, RunOutcome, RunReward } from '@/core/types';
import { LOCATIONS } from '@/data/locations';
import { RESOURCES } from '@/data/resources';
import { WEAPONS, getWeapon } from '@/data/weapons';
import { computePlayerHit, enemyDamageRoll, spawnEnemy } from './combat';
import { adsLeft, countAd } from './ads';
import { combatOf, wearGear, type Combat } from './gear';

/* ============================== helpers ============================== */

const pushLog = (run: Run, msg: string): Run => ({ ...run, log: [...run.log, msg].slice(-40) });

/** Trạng thái làm việc tạm cho một lượt chiến đấu (được phép mutate cục bộ). */
interface Ctx {
  s: GameState;
  /** Chỉ số chiến đấu thực (vũ khí đã nâng cấp, giáp, bộ...). */
  cb: Combat;
  /** Có bị quái đánh trúng trong lượt này (để mòn đồ mặc). */
  gotHit: boolean;
  hp: number;
  resources: Resources;
  enemy: Enemy;
  run: Run;
  fx: Run['fx'];
}

function makeCtx(s: GameState): Ctx {
  const run = s.run!;
  return {
    s,
    cb: combatOf(s),
    gotHit: false,
    hp: s.hp,
    resources: { ...s.resources },
    enemy: { ...run.enemy! },
    run: { ...run, log: [...run.log], poison: { ...run.poison } },
    fx: { seq: run.fx.seq + 1 },
  };
}

const say = (c: Ctx, msg: string) => {
  c.run = pushLog(c.run, msg);
};

/* ============================== loot ============================== */

/** Trang bị rơi từ công trình/bản đồ; `boss` dùng bảng rớt riêng của trùm (có cả bậc Thần thoại). */
export function rollWeaponDrop(day: number, rng: Rng, boss = false): string {
  const dropOf = (w: { tier: keyof typeof TIERS }) => (boss ? TIERS[w.tier].bossDrop : TIERS[w.tier].drop);
  const pool = WEAPONS.filter((w) => dropOf(w).weight > 0 && day >= dropOf(w).minDay);
  return weightedPick(rng, pool, (w) => dropOf(w).weight).id;
}

function rollRoomLoot(
  s: GameState,
  run: Run,
  rng: Rng,
  bonus: { elite?: boolean; boss?: boolean },
): { run: Run; lines: string[] } {
  const loc = LOCATIONS[run.locationId];
  const rolls = 2 + (bonus.elite ? 1 : 0) + (bonus.boss ? 2 : 0);
  const roomMult = 1 + 0.2 * (run.room - 1);
  const mult = rewardScale(s.day) * roomMult * loc.rewardMult * (bonus.elite ? 1.5 : 1) * (bonus.boss ? 2 : 1);

  const loot = { ...run.loot };
  const weaponDrops = [...run.weaponDrops];
  const lines: string[] = [];
  for (let i = 0; i < rolls; i++) {
    const entry = weightedPick(rng, loc.loot, (e) => e.weight);
    const qty = Math.max(1, Math.round(randInt(rng, entry.min, entry.max) * mult));
    loot[entry.resource] = (loot[entry.resource] ?? 0) + qty;
    lines.push(`${RESOURCES[entry.resource].icon}${qty}`);
  }
  const dropChance = loc.weaponDropChance + (bonus.elite ? 0.08 : 0) + (bonus.boss ? 0.5 : 0);
  if (chance(rng, dropChance)) {
    const id = rollWeaponDrop(s.day, rng);
    weaponDrops.push(id);
    lines.push(`${getWeapon(id).icon}${getWeapon(id).name}`);
  }
  // Trùm luôn rơi thêm một món trang bị.
  if (bonus.boss) {
    const id = rollWeaponDrop(s.day, rng, true);
    weaponDrops.push(id);
    lines.push(`🏆${getWeapon(id).icon}${getWeapon(id).name}`);
  }
  // Mảnh ghép Sử thi / Huyền thoại / Thần thoại: nguồn miễn phí ổn định cho đồ hiếm.
  const kind = bonus.boss ? 'boss' : bonus.elite ? 'elite' : 'normal';
  for (const tier of ['advanced', 'rare', 'mythic'] as const) {
    const f = FRAGMENTS[tier];
    if (!f || s.day < TIERS[tier].drop.minDay) continue;
    if (chance(rng, FRAGMENT_DROP.chance[kind] * (tier === 'rare' ? FRAGMENT_DROP.legendMult : tier === 'mythic' ? FRAGMENT_DROP.mythicMult : 1))) {
      const n = FRAGMENT_DROP.amount[kind];
      loot[f.resource] = (loot[f.resource] ?? 0) + n;
      lines.push(`${RESOURCES[f.resource].icon}${n}`);
    }
  }
  return { run: { ...run, loot, weaponDrops }, lines };
}

/* ============================== run lifecycle ============================== */

export function startExpedition(s: GameState, locationId: LocationId, rng: Rng = Math.random): Result {
  if (s.run) return fail('Bạn đang trong một chuyến đi.');
  const loc = LOCATIONS[locationId];
  if (s.day < loc.minDay) return fail(`${loc.name} mở khóa vào Ngày ${loc.minDay}.`);
  if (s.energy < 1) return fail('Hết năng lượng! Hãy nghỉ qua đêm hoặc xem quảng cáo.');

  const run: Run = {
    locationId,
    room: 1,
    totalRooms: loc.rooms,
    phase: 'room',
    enemy: null,
    loot: {},
    gold: 0,
    weaponDrops: [],
    poison: { turns: 0, dmg: 0 },
    kills: 0,
    log: [`Bạn tiến vào ${loc.name}...`],
    fx: { seq: 0 },
  };
  return ok(enterRoom({ ...s, energy: s.energy - 1, run }, rng));
}

function enterRoom(s: GameState, rng: Rng): GameState {
  const run = s.run!;
  const loc = LOCATIONS[run.locationId];
  const isLast = run.room === run.totalRooms;
  const bossRoom = isLast && isBossDay(s.day);
  const fight = bossRoom || chance(rng, run.room === 1 ? 0.7 : 0.9);

  if (fight) {
    const enemy = spawnEnemy(s.day, loc.danger, { boss: bossRoom }, rng);
    const tag = enemy.boss ? ' [TRÙM]' : enemy.elite ? ' [Tinh anh]' : '';
    return {
      ...s,
      run: pushLog({ ...run, phase: 'combat', enemy, fx: { seq: run.fx.seq + 1 } }, `Phòng ${run.room}: ${enemy.icon} ${enemy.name}${tag} xuất hiện!`),
    };
  }
  return clearRoom(s, rng, {}, 'Phòng yên tĩnh, bạn lục soát...');
}

/** Dọn xong phòng: nhặt đồ rồi hoặc kết thúc (phòng cuối) hoặc chờ quyết định. */
function clearRoom(s: GameState, rng: Rng, bonus: { elite?: boolean; boss?: boolean }, intro: string): GameState {
  const { run, lines } = rollRoomLoot(s, s.run!, rng, bonus);
  const withLog = pushLog(run, `${intro} Nhặt được: ${lines.join(' ')}`);
  const next: GameState = { ...s, run: { ...withLog, phase: 'room', enemy: null } };
  if (run.room >= run.totalRooms) return finishRun(next, 'complete');
  return next;
}

export function finishRun(s: GameState, outcome: RunOutcome): GameState {
  const run = s.run!;
  const base = { ...run, phase: 'result' as const, enemy: null, outcome };

  if (outcome === 'dead') {
    const lost = Math.floor(s.gold * BALANCE.deathGoldLossPct);
    return {
      ...s,
      gold: s.gold - lost,
      hp: Math.max(1, Math.round(maxHpOf(s.day) * BALANCE.deathHpPct)),
      energy: 0,
      stats: { ...s.stats, deaths: s.stats.deaths + 1, kills: s.stats.kills + run.kills, expeditions: s.stats.expeditions + 1 },
      run: pushLog({ ...base, reward: { gold: 0, loot: {}, weapons: [] } }, `Bạn gục ngã... mất toàn bộ chiến lợi phẩm và ${lost} Vàng.`),
    };
  }

  const factor = outcome === 'fled' ? BALANCE.fleeLootKeep : outcome === 'complete' ? BALANCE.completeBonus : 1;
  const loot: Partial<Resources> = {};
  for (const [id, qty] of Object.entries(run.loot) as [keyof Resources, number][]) {
    loot[id] = Math.floor(qty * factor);
  }
  const reward: RunReward = { gold: Math.floor(run.gold * factor), loot, weapons: run.weaponDrops };

  let weapons = s.weapons;
  for (const id of reward.weapons) weapons = addWeapon(weapons, id);
  const raidClears = run.auto && outcome === 'complete' ? { ...s.raidClears, [run.locationId]: (s.raidClears[run.locationId] ?? 0) + 1 } : s.raidClears;
  return {
    ...s,
    gold: s.gold + reward.gold,
    resources: addResources(s.resources, loot),
    weapons,
    raidClears,
    stats: { ...s.stats, kills: s.stats.kills + run.kills, expeditions: s.stats.expeditions + 1 },
    run: { ...base, reward },
  };
}

/** Nhân đôi thưởng chuyến đi (sau khi xem quảng cáo). */
export function doubleReward(s: GameState): Result {
  const run = s.run;
  if (!run || run.phase !== 'result' || run.outcome === 'dead' || !run.reward) return fail('Không có thưởng để nhân đôi.');
  if (run.doubled) return fail('Đã nhân đôi rồi.');
  if (adsLeft(s, 'doubleLoot') <= 0) return fail('Hết lượt nhân đôi chiến lợi phẩm hôm nay.');
  s = countAd(s, 'doubleLoot');
  const r = run.reward;
  let weapons = s.weapons;
  for (const id of r.weapons) weapons = addWeapon(weapons, id);
  return ok(
    {
      ...s,
      gold: s.gold + r.gold,
      resources: addResources(s.resources, r.loot),
      weapons,
      run: { ...run, doubled: true },
    },
    'Đã nhân đôi chiến lợi phẩm!',
  );
}

export function closeRun(s: GameState): Result {
  if (!s.run || s.run.phase !== 'result') return fail('Chuyến đi chưa kết thúc.');
  return ok({ ...s, run: null });
}

/* ============================== room decisions ============================== */

export function proceed(s: GameState, rng: Rng = Math.random): Result {
  const run = s.run;
  if (!run || run.phase !== 'room') return fail('Không thể đi tiếp lúc này.');
  if (run.room >= run.totalRooms) return fail('Đã tới phòng cuối.');
  return ok(enterRoom({ ...s, run: { ...run, room: run.room + 1 } }, rng));
}

export function retreat(s: GameState): Result {
  const run = s.run;
  if (!run || run.phase !== 'room') return fail('Chỉ rút lui khi không giao chiến.');
  return ok(finishRun(s, 'retreat'));
}

/* ============================== combat ============================== */

function applyDot(c: Ctx, kind: 'burn' | 'bleed', atk: number): void {
  const d = GEAR.dot[kind === 'burn' ? 'fire' : 'bleed'];
  c.enemy[kind] = { turns: d.turns, dmg: Math.max(1, Math.round(atk * d.pct)) };
  say(c, kind === 'burn' ? `🔥 ${c.enemy.name} bốc cháy!` : `🩸 ${c.enemy.name} chảy máu!`);
}

/** Cháy/chảy máu gây sát thương mỗi lượt. Trả về true nếu quái chết vì nó. */
function tickDots(c: Ctx): boolean {
  for (const kind of ['burn', 'bleed'] as const) {
    const d = c.enemy[kind];
    if (!d) continue;
    c.enemy.hp -= d.dmg;
    c.fx.toEnemy = (c.fx.toEnemy ?? 0) + d.dmg;
    say(c, `${kind === 'burn' ? '🔥 Thiêu đốt' : '🩸 Chảy máu'} −${d.dmg}.`);
    c.enemy[kind] = d.turns > 1 ? { ...d, turns: d.turns - 1 } : undefined;
  }
  return c.enemy.hp <= 0;
}

function enemyTurn(c: Ctx, rng: Rng): void {
  const e = c.enemy;
  if (e.special === 'regen') {
    const heal = Math.round(e.maxHp * 0.06);
    e.hp = Math.min(e.maxHp, e.hp + heal);
  }
  if (e.stunned) {
    e.stunned = false;
    say(c, `${e.icon} ${e.name} choáng váng, mất lượt!`);
  } else if (chance(rng, c.cb.rangeSkip)) {
    say(c, `🏹 Bạn giữ khoảng cách, ${e.icon} ${e.name} không tiếp cận được!`);
  } else if (chance(rng, c.cb.dodge)) {
    say(c, `💨 Bạn né được đòn của ${e.icon} ${e.name}!`);
  } else {
    const dmg = Math.max(1, Math.round(enemyDamageRoll(e, rng) * (1 - c.cb.def)));
    c.hp -= dmg;
    c.gotHit = true;
    c.fx.toPlayer = dmg;
    say(c, `${e.icon} ${e.name} đánh bạn −${dmg}.`);
    if (e.special === 'toxic') {
      c.run.poison = { turns: 3, dmg: Math.max(1, Math.round(e.atk * 0.25)) };
      say(c, '☣️ Bạn bị nhiễm độc!');
    }
  }
  if (c.run.poison.turns > 0 && c.hp > 0) {
    c.hp -= c.run.poison.dmg;
    c.run.poison.turns -= 1;
    c.fx.toPlayer = (c.fx.toPlayer ?? 0) + c.run.poison.dmg;
    say(c, `☣️ Độc phát tác −${c.run.poison.dmg}.`);
  }
}

/** Kết thúc lượt: chết hay tiếp tục chiến đấu. */
function settle(c: Ctx): GameState {
  const base: GameState = { ...c.s, hp: Math.max(0, c.hp), resources: c.resources };
  const run: Run = { ...c.run, enemy: c.enemy, fx: c.fx };
  if (c.hp <= 0) return finishRun({ ...base, run }, 'dead');
  return { ...base, run };
}

function onKill(c: Ctx, rng: Rng): GameState {
  const e = c.enemy;
  c.run.gold += e.goldDrop;
  c.run.kills += 1;
  c.run.poison = { turns: 0, dmg: 0 };
  if (c.cb.regen > 0) {
    const heal = Math.round(maxHpOf(c.s.day) * c.cb.regen);
    c.hp = Math.min(maxHpOf(c.s.day), c.hp + heal);
    say(c, `📿 Hồi ${heal} máu.`);
  }
  say(c, `Hạ gục ${e.icon} ${e.name}! +${e.goldDrop} 🪙`);
  const state: GameState = {
    ...c.s,
    hp: c.hp,
    resources: c.resources,
    run: { ...c.run, enemy: null, fx: c.fx },
  };
  return clearRoom(state, rng, { elite: e.elite, boss: e.boss }, 'Dọn sạch phòng.');
}

export function attack(s: GameState, rng: Rng = Math.random): Result {
  if (!s.run || s.run.phase !== 'combat' || !s.run.enemy) return fail('Không có kẻ địch để tấn công.');
  const c = makeCtx(s);
  const weapon = c.cb.weapon;
  const hit = computePlayerHit(weapon, c.enemy, c.resources.ammo, rng);
  const worn = (st: GameState): GameState => wearGear(st, true, c.gotHit);

  c.resources.ammo -= hit.ammoUsed;
  if (hit.miss) {
    c.fx.miss = true;
    say(c, `${c.enemy.icon} né được đòn của bạn!`);
  } else {
    c.enemy.hp -= hit.damage;
    c.fx.toEnemy = hit.damage;
    c.fx.crit = hit.crit;
    say(c, `${weapon.icon} Bạn đánh ${hit.crit ? 'CHÍ MẠNG ' : ''}${hit.fast ? '⚡NHANH ' : ''}−${hit.damage}${hit.noAmmo ? ' (hết đạn, đập báng súng)' : ''}.`);
    if (hit.stun) {
      c.enemy.stunned = true;
      say(c, '💫 Quái bị choáng!');
    }
    if (hit.fire) applyDot(c, 'burn', weapon.atk);
    if (hit.bleed) applyDot(c, 'bleed', weapon.atk);
  }

  if (c.enemy.hp <= 0) return ok(worn(onKill(c, rng)));
  if (tickDots(c)) return ok(worn(onKill(c, rng)));
  enemyTurn(c, rng);
  return ok(worn(settle(c)));
}

/** Dùng vật tiêu hao: băng gạc hồi máu (cả ngoài căn cứ), bom xăng chỉ ném khi giao tranh. Trong giao tranh tốn một lượt. */
export function useItem(s: GameState, id: string, rng: Rng = Math.random): Result {
  const w = getWeapon(id), run = s.run;
  if (w.slot !== 'consumable') return fail('Món này không dùng được.');
  if (!(s.weapons[id] > 0)) return fail('Hết vật phẩm.');
  if (run?.phase === 'result') return fail('Không thể dùng lúc này.');
  const weapons = { ...s.weapons, [id]: s.weapons[id] - 1 };
  if (weapons[id] <= 0) delete weapons[id];
  const base: GameState = { ...s, weapons };
  const inFight = run?.phase === 'combat' && !!run.enemy;
  if (w.heal > 0) {
    const max = maxHpOf(s.day);
    if (s.hp >= max) return fail('Máu đã đầy.');
    const heal = Math.round(max * w.heal);
    if (!inFight) return ok({ ...base, hp: clampHp(base, s.hp + heal), run: run ? pushLog(run, `${w.icon} Hồi ${heal} máu.`) : null }, `${w.icon} +${heal} máu`);
    const c = makeCtx(base);
    c.hp = Math.min(max, c.hp + heal);
    c.fx.heal = heal;
    say(c, `${w.icon} Băng bó hồi ${heal} máu.`);
    enemyTurn(c, rng);
    return ok(wearGear(settle(c), false, c.gotHit));
  }
  if (!inFight) return fail('Chỉ ném khi đang giao tranh.');
  const c = makeCtx(base);
  const dmg = Math.max(1, Math.round(w.atk * (0.9 + rng() * 0.2)));
  c.enemy.hp -= dmg;
  c.fx.toEnemy = dmg;
  say(c, `${w.icon} Ném ${w.name} −${dmg}.`);
  applyDot(c, 'burn', w.atk);
  if (c.enemy.hp <= 0 || tickDots(c)) return ok(onKill(c, rng));
  enemyTurn(c, rng);
  return ok(wearGear(settle(c), false, c.gotHit));
}

export function useMedicine(s: GameState, rng: Rng = Math.random): Result {
  const run = s.run;
  if (!run || run.phase === 'result') return fail('Không thể dùng thuốc lúc này.');
  if (s.resources.medicine < 1) return fail('Hết thuốc!');
  const max = maxHpOf(s.day);
  if (s.hp >= max) return fail('Máu đã đầy.');

  const heal = Math.round(max * BALANCE.medicineHealPct);
  if (run.phase === 'room') {
    return ok({
      ...s,
      hp: clampHp(s, s.hp + heal),
      resources: { ...s.resources, medicine: s.resources.medicine - 1 },
      run: pushLog({ ...run, poison: { turns: 0, dmg: 0 }, fx: { seq: run.fx.seq + 1, heal } }, `💊 Hồi +${heal} máu.`),
    });
  }
  const c = makeCtx(s);
  c.resources.medicine -= 1;
  c.hp = Math.min(max, c.hp + heal);
  c.run.poison = { turns: 0, dmg: 0 };
  c.fx.heal = heal;
  say(c, `💊 Hồi +${heal} máu.`);
  enemyTurn(c, rng);
  return ok(settle(c));
}

export function flee(s: GameState, rng: Rng = Math.random): Result {
  if (!s.run || s.run.phase !== 'combat' || !s.run.enemy) return fail('Không thể bỏ chạy lúc này.');
  const p = s.run.enemy.boss ? BALANCE.fleeBossChance : BALANCE.fleeChance;
  if (chance(rng, p)) return ok(finishRun({ ...s, run: pushLog(s.run, '🏃 Bạn thoát được!') }, 'fled'));
  const c = makeCtx(s);
  say(c, '🏃 Bỏ chạy thất bại!');
  enemyTurn(c, rng);
  return ok(settle(c));
}

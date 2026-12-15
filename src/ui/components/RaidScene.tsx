import { useEffect, useRef, useState } from 'react';
import { FRAGMENTS, RAID, TIERS, atkScale, hpScale, maxHpOf, rewardScale } from '@/core/balance';
import { chance, randInt, weightedPick } from '@/core/rng';
import type { Resources } from '@/core/types';
import { getOutfit } from '@/data/characters';
import { appearanceOf } from '@/systems/appearance';
import { MONSTERS } from '@/data/monsters';
import { RAIDS, buildRoom, type BossMove, type ContainerKind, type Gift, type RaidKind, type RaidRoomDef, type RoomLayout, type SpeciesId, type TierId } from '@/data/raids';
import { RESOURCES } from '@/data/resources';
import { POI_KIND } from '@/data/worldMap';
import { getWeapon } from '@/data/weapons';
import { playSfx, setMusicContext, weaponSfx } from '@/audio/audio';
import { useActions, useGameStore } from '@/store/gameStore';
import { combatOf } from '@/systems/gear';
import type { RaidResult } from '@/systems/raid';
import { getDpr, resourceLine } from '../format';
import { drawMonster, type Species } from './monsterArt';
import { drawBoom, drawDrum } from './poiScenery';
import { ambienceLayout, bakeRoom, drawContainer, drawGate, drawRoomLights } from './raidScenery';

type SP = SpeciesId | 'boss';
/** st: 0 thường · 1 báo hiệu đòn · 2 lao tới · 3 xuất hiện (bất tử, chỉ Trùm). */
interface Z { on: boolean; x: number; y: number; hp: number; maxHp: number; dmg: number; spd: number; def: number; r: number; sp: SP; tier: TierId; seed: number; cd: number; stun: number; dot: number; dps: number; hit: number; dead: number; ph: number; kx: number; ky: number; st: number; stT: number; acd: number; dx: number; dy: number; face: 1 | -1; atk: number; chg: number; mv: number; mvName: BossMove | ''; moving: boolean; hurtDone: boolean; spitCd: number; rage: boolean; sw: number; swT: number }
interface B { on: boolean; x: number; y: number; vx: number; vy: number; life: number }
interface EB { on: boolean; x: number; y: number; vx: number; vy: number; life: number; dmg: number }
interface F { on: boolean; x: number; y: number; vy: number; life: number; text: string; col: string; ring: number }
interface PT { on: boolean; x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; sz: number }
interface Drum { on: boolean; x: number; y: number; hp: number; wob: number; fuse: number }
interface Boom { on: boolean; x: number; y: number; k: number; r: number }
interface Trail { on: boolean; x: number; y: number; a: number; life: number; side: number }
interface Slash { on: boolean; x: number; y: number; a: number; life: number }
interface Hud {
  hp: number; max: number; stage: number; stages: number; room: string; left: number; carried: string; banked: string; prompt: string;
  items: { id: string; n: number }[]; boss: { name: string; hp: number; max: number; enraged: boolean } | null; banner: string; gift: string; cleared: boolean; gold: number;
}
interface Over { kind: 'dead' | 'leave' | 'clear'; r: RaidResult }

const BTN = { sm: 52, md: 64, lg: 78 } as const;
const TIER_LIST: TierId[] = ['normal', 'elite', 'mutant'];
const TOP = 88, TOP_BOSS = 118; // chừa chỗ HUD phía trên canvas (px CSS)

const rgba = (rgb: string, a: number) => `rgba(${rgb},${a})`;

/** Trận Canvas nhìn từ trên xuống: tự nhắm bắn/chém, joystick nổi (nửa màn hình) hoặc WASD, mở tủ, vượt ải → nhận quà → Trùm cuối. */
export function RaidScene({ loc, items, onEnd }: { loc: RaidKind; items: string[]; onEnd: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const ctl = useRef<{ use: (id: string) => void; choose: (c: 'next' | 'leave' | 'stay') => void; retreat: () => void }>({ use: () => {}, choose: () => {}, retreat: () => {} });
  const act = useActions();
  const [hud, setHud] = useState<Hud | null>(null);
  const [choice, setChoice] = useState<'room' | 'boss' | 'flee' | null>(null);
  const [over, setOver] = useState<Over | null>(null);
  const set = useGameStore.getState().game.settings;
  const bs = BTN[set.btnSize];
  const def = RAIDS[loc], kind = POI_KIND[loc];

  useEffect(() => {
    const canvas = cv.current!, ctx = canvas.getContext('2d')!;
    const g0 = useGameStore.getState().game, theme = def.theme, cb = combatOf(g0), N = def.rooms.length;
    const W = cb.weapon, A = appearanceOf(g0), pal = A.pal, fx = getOutfit(g0.equippedOutfit)?.fx;
    const max = maxHpOf(g0.day), base = MONSTERS[0]!, ranged = W.slot === 'ranged';
    const zHp = base.hp * hpScale(g0.day) * kind.danger, zAtk = base.atk * atkScale(g0.day) * (1 + (kind.danger - 1) * 0.5);
    const lootMult = rewardScale(g0.day) * kind.rewardMult * RAID.gift.lootMult;
    const rnd = Math.random;
    const helmetCol = A.gear.helmet, armorCol = A.gear.armor, bootCol = A.gear.boots, accCol = A.gear.accessory, sideCol = A.gear.side?.color ?? null, female = A.gender === 'female';
    const mainCol = TIERS[W.tier].color;

    // ---- trạng thái trận (ref cục bộ, không re-render) ----
    let stage = 0, def_room: RaidRoomDef, lay: RoomLayout, queue = 0, spawnT = 0, paused = false, finished = false, exitT = 0, exitLatch = false, t = 0, hudT = 0, hitSfx = 0;
    let cleared = false, isBoss = false, bossZ: Z | null = null, bannerT = 0, bannerTx = '', giftT = 0, giftTx = '', shake = 0, endT = -1, lastSync = Math.round(g0.hp), lastKey = '';
    let chest: { x: number; y: number; t: number; open: boolean } | null = null;
    const P = { x: 0, y: 0, hp: Math.max(1, g0.hp), face: -Math.PI / 2, cd: 0, swing: 0, hurt: 0, ph: 0, moving: false, trailT: 0, side: 1 };
    let banked: Partial<Resources> = {}, carried: Partial<Resources> = {}, kills = 0, ammoUsed = 0, gotHit = false, itemCd = 0, gold = 0, xp = 0, stagesDone = 0, bossKilled = false;
    const left: Record<string, number> = Object.fromEntries(items.map((id) => [id, g0.weapons[id] ?? 0]));
    const used: Record<string, number> = {};
    const prog: number[] = [], opened: boolean[] = [];
    // object pool: cấp phát một lần, tái sử dụng suốt trận
    const zs: Z[] = Array.from({ length: RAID.maxAlive + 8 }, () => ({ on: false } as Z));
    const bs_: B[] = Array.from({ length: RAID.maxBullets }, () => ({ on: false } as B));
    const eb: EB[] = Array.from({ length: 24 }, () => ({ on: false } as EB));
    const fs: F[] = Array.from({ length: RAID.maxFx }, () => ({ on: false } as F));
    const pts: PT[] = Array.from({ length: 70 }, () => ({ on: false } as PT));
    const booms: Boom[] = Array.from({ length: 8 }, () => ({ on: false } as Boom));
    const trail: Trail[] = Array.from({ length: 18 }, () => ({ on: false } as Trail));
    const slashes: Slash[] = Array.from({ length: 4 }, () => ({ on: false } as Slash));
    let drums: Drum[] = [];
    const order: Z[] = [];
    const keys = new Set<string>();
    const joy = { id: -1, on: false, ox: 0, oy: 0, kx: 0, ky: 0, vx: 0, vy: 0 };
    let dpr = 1, cw = 0, ch = 0, s = 1, ox = 0, oy = 0, topPx = TOP;
    const bg = document.createElement('canvas');
    let al = ambienceLayout({ cols: 0, rows: 0, solids: [], containers: [], drums: [], decor: [], start: { x: 0, y: 0 }, exit: { x: 0, y: 0 } });
    const add = (r: Partial<Resources>, id: keyof Resources, n: number) => { r[id] = (r[id] ?? 0) + n; };

    const text = (x: number, y: number, tx: string, col = '#fff', ring = 0) => {
      const f = fs.find((q) => !q.on) ?? fs[0]!;
      Object.assign(f, { on: true, x, y, vy: -1.2, life: ring ? 0.35 : 0.9, text: tx, col, ring });
    };
    const burst = (x: number, y: number, rgb: string, n: number, spd = 3, sz = 0.07) => {
      for (let i = 0; i < n; i++) {
        const p = pts.find((q) => !q.on); if (!p) return;
        const a = rnd() * 6.283, v = spd * (0.4 + rnd());
        Object.assign(p, { on: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + rnd() * 0.3, max: 0.8, col: rgb, sz: sz * (0.6 + rnd()) });
      }
    };
    const boom = (x: number, y: number, r: number) => { const b = booms.find((q) => !q.on) ?? booms[0]!; Object.assign(b, { on: true, x, y, k: 0, r }); shake = Math.max(shake, 0.25); playSfx('boom'); };

    const giftOf = (g: Gift) => {
      const mult = 1;
      const parts: string[] = [], res: Partial<Resources> = {};
      const gd = Math.round(randInt(rnd, g.gold[0], g.gold[1]) * lootMult * mult), x = Math.round(g.xp * (1 + 0.03 * (g0.day - 1)) * mult);
      for (const e of g.res) { const n = Math.max(1, Math.round(randInt(rnd, e.min, e.max) * lootMult * mult)); add(res, e.resource, n); parts.push(`${RESOURCES[e.resource].icon}${n}`); }
      return { gd, xp: x, res, line: [`🪙${gd}`, ...parts, `✨${x}`].join(' · ') };
    };

    /* ---------- dựng ải ---------- */
    const loadStage = (i: number) => {
      stage = i; isBoss = i >= N;
      def_room = isBoss ? def.boss.room : def.rooms[i]!;
      lay = buildRoom(def_room, theme, rnd, !isBoss);
      P.x = lay.start.x; P.y = lay.start.y; queue = def_room.zombies; spawnT = 1.0; exitT = 0; exitLatch = true; cleared = false; bossZ = null; chest = null; endT = -1;
      prog.length = 0; opened.length = 0; lay.containers.forEach(() => { prog.push(0); opened.push(false); });
      drums = lay.drums.map((d) => ({ on: true, x: d.x, y: d.y, hp: RAID.explosive.hp, wob: 0, fuse: 0 }));
      for (const z of zs) z.on = false; for (const b of bs_) b.on = false; for (const b of eb) b.on = false; for (const b of booms) b.on = false;
      al = ambienceLayout(lay); topPx = isBoss ? TOP_BOSS : TOP;
      resize();
      playSfx('roar');
      if (isBoss) { spawnBoss(); bannerT = RAID.boss.warnSec; bannerTx = `⚠ CẢNH BÁO NGUY HIỂM\n${def.boss.name}`; playSfx('bossWarn'); }
    };

    const tierRoll = (): TierId => {
      const w = def_room.tiers;
      let ti = TIER_LIST.indexOf(weightedPick(rnd, TIER_LIST, (k) => w[TIER_LIST.indexOf(k)]!));
      if (chance(rnd, RAID.eliteChance)) ti = Math.min(2, ti + 1);
      return TIER_LIST[ti]!;
    };

    const baseZ = (z: Z, sp: SP, tier: TierId, x: number, y: number, hp: number, dmg: number, spd: number, def_: number, r: number) =>
      Object.assign(z, { on: true, x, y, hp, maxHp: hp, dmg, spd, def: def_, r, sp, tier, seed: Math.floor(rnd() * 9999), cd: 0.4, stun: 0, dot: 0, dps: 0, hit: 0, dead: 0, ph: rnd() * 6, kx: 0, ky: 0, st: 0, stT: 0, acd: 1.5 + rnd() * 2, dx: 0, dy: 0, face: 1 as 1 | -1, atk: 0, chg: 0, mv: 0, mvName: '' as BossMove | '', moving: false, hurtDone: false, spitCd: 1 + rnd() * 1.5, rage: false, sw: 0, swT: 0 });

    const spawn = (spec?: SpeciesId, at?: { x: number; y: number }, forceTier?: TierId) => {
      const z = zs.find((q) => !q.on); if (!z) return false;
      const keys_ = Object.keys(def_room.species) as SpeciesId[];
      const sp = spec ?? weightedPick(rnd, keys_.length ? keys_ : (['walker'] as SpeciesId[]), (k) => def_room.species[k] ?? 1);
      const tier = forceTier ?? tierRoll(), S = RAID.species[sp], T = RAID.tiers[tier];
      let x = at?.x ?? 0, y = at?.y ?? 0;
      if (!at) for (let k = 0; k < 8; k++) { x = 0.9 + rnd() * (lay.cols - 1.8); y = rnd() < 0.75 ? 0.9 : 0.9 + rnd() * (lay.rows - 1.8); if (Math.hypot(x - P.x, y - P.y) > 6 && !blocked(x, y, S.r)) break; }
      baseZ(z, sp, tier, x, y, zHp * S.hp * T.hp, zAtk * S.dmg * T.dmg * RAID.zombie.dmgMult, RAID.zombie.speedBase * S.spd * (0.92 + rnd() * 0.16), S.def, S.r * T.size);
      return true;
    };

    function spawnBoss() {
      const z = zs.find((q) => !q.on)!, B = RAID.boss;
      baseZ(z, 'boss', 'mutant', lay.cols / 2, 3.2, zHp * B.hpMult, zAtk * RAID.zombie.dmgMult * 1.6, B.spd, 0.12, B.r);
      z.st = 3; z.stT = B.warnSec; z.acd = 1.2; bossZ = z;
      for (let k = 0; k < def_room.zombies; k++) spawn(undefined, { x: 1.5 + rnd() * (lay.cols - 3), y: 2 + rnd() * 3 });
      queue = 0;
    }

    const blocked = (x: number, y: number, r: number): boolean => {
      if (x < r + 0.3 || y < r + 0.3 || x > lay.cols - r - 0.3 || y > lay.rows - r - 0.3) return true;
      for (const q of lay.solids) if (x > q.x - r && x < q.x + q.w + r && y > q.y - r && y < q.y + q.h + r) return true;
      for (const d of drums) if (d.on && Math.hypot(d.x - x, d.y - y) < r + 0.38) return true;
      return false;
    };
    const moveBy = (o: { x: number; y: number }, dx: number, dy: number, r: number) => {
      if (!blocked(o.x + dx, o.y, r)) o.x += dx;
      if (!blocked(o.x, o.y + dy, r)) o.y += dy;
    };
    /** Đoạn thẳng (x1,y1)→(x2,y2) không bị vật cản chắn. */
    const lineClear = (x1: number, y1: number, x2: number, y2: number): boolean => {
      const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.4);
      for (let i = 1; i < n; i++) { const px = x1 + ((x2 - x1) * i) / n, py = y1 + ((y2 - y1) * i) / n; for (const q of lay.solids) if (px > q.x && px < q.x + q.w && py > q.y && py < q.y + q.h) return false; }
      return true;
    };
    const los = (x: number, y: number): boolean => lineClear(P.x, P.y, x, y); // đường bắn (ranged)
    /** Đi tới người chơi; bị vật cản chắn đường thì đi vòng về phía lối giữa phòng cho tới khi thấy người chơi (không cần dò đường). */
    const chase = (z: Z, dx: number, dy: number, d: number, dt: number, mul = 1) => {
      const sp = z.spd * mul * dt, r = z.r * 0.8;
      let ax = dx / d, ay = dy / d;
      if (z.swT > 0) {
        z.swT -= dt;
        if (lineClear(z.x, z.y, P.x, P.y)) z.swT = 0; else if (z.swT < 0.15) z.swT = 0.3; // còn bị chắn: tiếp tục đi vòng
        const px = -ay * z.sw, py = ax * z.sw; ax = ax * 0.25 + px * 0.9; ay = ay * 0.25 + py * 0.9;
      }
      const bx = z.x, by = z.y;
      moveBy(z, ax * sp, ay * sp, r);
      z.moving = true;
      if (z.swT <= 0 && Math.hypot(z.x - bx, z.y - by) < sp * 0.5 && !lineClear(z.x, z.y, P.x, P.y)) { // kẹt: chọn hướng vòng ngắn nhất về phía lối giữa
        z.swT = 0.5;
        const toMid = lay.cols / 2 - z.x, perp = -ay;
        z.sw = Math.abs(ay) > Math.abs(ax) ? (toMid * perp >= 0 ? 1 : -1) : (rnd() < 0.5 ? 1 : -1);
      }
    };
    const alive = (): number => { let n = 0; for (const z of zs) if (z.on && z.dead <= 0) n++; return n; };

    const syncHp = (force = false) => {
      const sh = useGameStore.getState().game.hp;
      if (sh !== lastSync) { P.hp = Math.min(max, Math.max(0.5, P.hp + (sh - lastSync))); lastSync = sh; } // máu đổi từ nơi khác (đêm, hồi phục…)
      const v = Math.max(0, Math.round(P.hp));
      if (force || v !== lastSync) { act.raidSyncHp(v); lastSync = useGameStore.getState().game.hp; }
    };

    const finish = (outcome: RaidResult['outcome']) => {
      if (finished) return; finished = true;
      const bank = { ...banked };
      if (outcome !== 'dead') for (const [k, v] of Object.entries(carried)) add(bank, k as keyof Resources, v ?? 0);
      const r: RaidResult = { outcome, banked: bank, carried: outcome === 'dead' ? carried : {}, gold, xp, kills, stages: stagesDone, bossKilled, hp: Math.max(1, P.hp), ammoUsed, used, gotHit };
      act.raidSettle(loc, r);
      playSfx(outcome === 'dead' ? 'lose' : 'win');
      setOver({ kind: outcome, r });
    };

    const nearest = (range: number, needLos = false): Z | null => {
      let b: Z | null = null, bd = range;
      for (const z of zs) if (z.on && z.dead <= 0 && z.st !== 3) { const d = Math.hypot(z.x - P.x, z.y - P.y) - z.r; if (d < bd && (!needLos || los(z.x, z.y))) { bd = d; b = z; } }
      return b;
    };
    /** Thùng nổ đáng bắn: ngoài tầm nổ quanh người chơi và có ≥2 quái (hoặc Trùm) trong vùng nổ. */
    const bestDrum = (range: number): Drum | null => {
      let best: Drum | null = null, bn = 1;
      for (const d of drums) {
        if (!d.on) continue;
        const pd = Math.hypot(d.x - P.x, d.y - P.y);
        if (pd > range || pd < RAID.explosive.radius + 0.4) continue;
        let n = 0; for (const z of zs) if (z.on && z.dead <= 0 && Math.hypot(z.x - d.x, z.y - d.y) < RAID.explosive.radius * 0.9) n += z.sp === 'boss' ? 3 : 1;
        if (n > bn) { bn = n; best = d; }
      }
      return best;
    };

    const kill = (z: Z) => {
      z.dead = 0.4; kills++; playSfx('mDie'); text(z.x, z.y, '☠', '#bbb');
      burst(z.x, z.y, fx ? fx.kill : '255,90,60', fx ? 9 : 5, 3.2);
      if (z.sp === 'boss') {
        bossKilled = true; cleared = true; stagesDone = N;
        for (const o of zs) if (o !== z && o.on && o.dead <= 0) { o.hp = 0; o.dead = 0.4; kills++; burst(o.x, o.y, '255,120,60', 4); }
        boom(z.x, z.y, 3.2); bannerT = 0;
        chest = { x: Math.min(lay.cols - 2, Math.max(2, z.x)), y: Math.min(lay.rows - 3, Math.max(3, z.y)), t: 0, open: false };
        text(z.x, z.y - 1, '🏆 TRÙM ĐÃ BỊ HẠ!', '#ffd24a'); playSfx('win');
      }
    };

    const damage = (z: Z, atk: number, pierce: number, crit: number, stun: number, fire: number, bleed: number, noCrit = false) => {
      if (z.st === 3 || z.dead > 0) return;
      const c = !noCrit && chance(rnd, crit), d = Math.max(1, Math.round(atk * (0.9 + rnd() * 0.2) * (c ? 1.75 : 1) * (1 - z.def * (1 - pierce))));
      z.hp -= d; z.hit = 0.12;
      if (z.sp !== 'boss') z.stun = chance(rnd, stun) ? 0.9 : z.stun;
      if (chance(rnd, fire)) { z.dot = 3; z.dps = Math.max(1, atk * 0.2); } else if (chance(rnd, bleed)) { z.dot = 3; z.dps = Math.max(1, atk * 0.15); }
      if (z.sp !== 'boss') { const a = Math.atan2(z.y - P.y, z.x - P.x); z.kx = Math.cos(a) * 3; z.ky = Math.sin(a) * 3; }
      text(z.x, z.y - z.r - 0.2, `${c ? '💥' : ''}${d}`, c ? '#ffd24a' : '#fff');
      burst(z.x, z.y, fx ? fx.hit : '255,230,150', 2, 2.5, 0.05);
      if (t - hitSfx > 0.07) { hitSfx = t; playSfx('mHit', { rate: 0.9 + rnd() * 0.2 }); }
      if (z.hp <= 0 && z.dead <= 0) kill(z);
    };

    const hitPlayer = (dmgv: number, label = '') => {
      if (chance(rnd, cb.dodge)) { text(P.x, P.y - 0.8, 'Né!', '#8fd'); return; }
      const h = Math.max(1, Math.round(dmgv * (1 - cb.def))); P.hp -= h; P.hurt = 0.2; gotHit = true; shake = Math.max(shake, 0.12);
      text(P.x, P.y - 0.8, `${label}-${h}`, '#ff6a5a'); playSfx('hurt');
    };

    const hitDrum = (d: Drum, n = 1) => {
      if (!d.on) return;
      d.hp -= n; d.wob = 1; playSfx('mHit');
      if (d.hp <= 0) d.fuse = d.fuse > 0 ? d.fuse : 0.01;
    };
    const explode = (d: Drum) => {
      d.on = false; const R = RAID.explosive.radius, dmgv = Math.max(W.atk * RAID.explosive.dmgMult, zHp * 0.7);
      boom(d.x, d.y, R); burst(d.x, d.y, '255,160,60', 14, 5, 0.1);
      for (const z of zs) if (z.on && z.dead <= 0) { const dd = Math.hypot(z.x - d.x, z.y - d.y); if (dd < R + z.r) damage(z, dmgv * (1 - Math.min(dd / R, 1) * 0.35) * (z.sp === 'boss' ? 0.55 : 1), 1, 0, 0.6, 0.5, 0, true); }
      const pd = Math.hypot(P.x - d.x, P.y - d.y);
      if (pd < R) { const h = Math.round(max * RAID.explosive.selfPct * (1 - pd / R * 0.5)); P.hp -= h; P.hurt = 0.25; gotHit = true; text(P.x, P.y - 0.8, `💥-${h}`, '#ff8a3a'); }
      for (const o of drums) if (o.on && Math.hypot(o.x - d.x, o.y - d.y) < R * RAID.explosive.chain) { o.hp = 0; if (o.fuse <= 0) o.fuse = 0.14; }
    };

    const fire = () => {
      const noAmmo = W.usesAmmo && g0.resources.ammo - ammoUsed <= 0;
      const shoot = ranged && !noAmmo, rng = shoot ? RAID.ranged.base + Math.max(0, W.range - 1) * RAID.ranged.perRange : RAID.melee.range;
      const dr = shoot ? bestDrum(rng) : null, tg = dr ? null : nearest(rng, shoot);
      if (!tg && !dr) return;
      const tx = dr ? dr.x : tg!.x, ty = dr ? dr.y : tg!.y;
      P.face = Math.atan2(ty - P.y, tx - P.x); P.cd = (shoot ? RAID.ranged.cd : RAID.melee.cd) / Math.max(0.5, W.speed); P.swing = 0.18;
      playSfx(weaponSfx(W.id));
      if (shoot) {
        if (W.usesAmmo) ammoUsed++;
        const b = bs_.find((q) => !q.on); if (!b) return;
        Object.assign(b, { on: true, x: P.x + Math.cos(P.face) * 0.6, y: P.y + Math.sin(P.face) * 0.6, vx: Math.cos(P.face) * RAID.ranged.bulletSpeed, vy: Math.sin(P.face) * RAID.ranged.bulletSpeed, life: rng / RAID.ranged.bulletSpeed + 0.1 });
      } else {
        const sl = slashes.find((q) => !q.on) ?? slashes[0]!; Object.assign(sl, { on: true, x: P.x, y: P.y, a: P.face, life: 0.2 });
        damage(tg!, noAmmo ? Math.max(2, W.atk * RAID.noAmmoMult) : W.atk, noAmmo ? 0 : W.armorPierce, W.critRate, W.stunRate, W.fire, W.bleed);
        for (const d of drums) if (d.on && Math.hypot(d.x - P.x, d.y - P.y) < RAID.melee.range) hitDrum(d); // chém trúng thùng nổ
      }
    };

    const useItem = (id: string) => {
      if (paused || finished || itemCd > 0 || (left[id] ?? 0) <= 0) return;
      const w = getWeapon(id);
      if (w.heal > 0) {
        if (P.hp >= max) return;
        const h = Math.round(max * w.heal); P.hp = Math.min(max, P.hp + h); itemCd = RAID.bandageCd; text(P.x, P.y - 0.8, `+${h}`, '#6fe27a'); playSfx('pickup');
      } else {
        const tg = nearest(8), cx = tg ? tg.x : P.x + Math.cos(P.face) * 3, cy = tg ? tg.y : P.y + Math.sin(P.face) * 3;
        itemCd = RAID.grenade.cd; text(cx, cy, '', '#ff9a3a', 1); boom(cx, cy, RAID.grenade.radius);
        for (const z of zs) if (z.on && z.dead <= 0 && Math.hypot(z.x - cx, z.y - cy) < RAID.grenade.radius) damage(z, w.atk, 1, 0, w.stunRate, w.fire, 0);
        for (const d of drums) if (d.on && Math.hypot(d.x - cx, d.y - cy) < RAID.grenade.radius) hitDrum(d, 2);
      }
      left[id]!--; used[id] = (used[id] ?? 0) + 1;
    };
    ctl.current.use = useItem;
    ctl.current.retreat = () => { if (paused || finished || chest) return; paused = true; setChoice('flee'); };
    ctl.current.choose = (c) => {
      if (c === 'stay') { paused = false; setChoice(null); return; }
      if (c === 'leave') {
        setChoice(null);
        if (!cleared) { const lost: Partial<Resources> = {}; for (const [k, v] of Object.entries(carried)) add(lost, k as keyof Resources, Math.floor((v ?? 0) * (1 - RAID.deathLossPct))); carried = lost; } // rút lui giữa ải: mất một phần đồ đang cầm
        return finish('leave');
      }
      for (const [k, v] of Object.entries(carried)) add(banked, k as keyof Resources, v ?? 0); carried = {};
      setChoice(null); paused = false; loadStage(stage + 1);
    };

    /* ---------- hành vi quái ---------- */
    const bolt = (x: number, y: number, a: number, dmg: number, spd = RAID.spitter.boltSpd) => {
      const b = eb.find((q) => !q.on); if (!b) return;
      Object.assign(b, { on: true, x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 2.2, dmg });
    };

    const bossAI = (z: Z, dt: number, dx: number, dy: number, d: number) => {
      const B = RAID.boss, enraged = z.hp < z.maxHp * B.enrageAt, def_ = def.boss;
      if (enraged && !z.rage) { z.rage = true; text(z.x, z.y - 2, '😡 NỔI GIẬN!', '#ff5a3a'); playSfx('roar'); bannerT = 1.4; bannerTx = '😡 TRÙM NỔI GIẬN!'; }
      const cdMul = enraged ? 0.65 : 1, spdMul = enraged ? 1.25 : 1;
      if (z.st === 3) { z.stT -= dt; if (z.stT <= 0) z.st = 0; return; }
      if (z.st === 0) {
        z.acd -= dt;
        if (d > 2.4) chase(z, dx, dy, d, dt, spdMul);
        if (z.acd <= 0) {
          z.mvName = def_.moves[z.mv % def_.moves.length]!; z.mv++; z.st = 1; z.hurtDone = false;
          z.stT = z.mvName === 'charge' ? B.charge.windup : z.mvName === 'slam' ? B.slam.windup : 0.8;
          z.dx = dx / d; z.dy = dy / d; playSfx('siren');
        }
      } else if (z.st === 1) {
        z.stT -= dt; z.chg = 1;
        if (z.mvName !== 'charge') { z.dx = dx / d; z.dy = dy / d; }
        if (z.stT <= 0) {
          if (z.mvName === 'charge') { z.st = 2; z.stT = B.charge.dash; return; }
          if (z.mvName === 'slam') { boom(z.x, z.y, B.slam.radius); if (d < B.slam.radius + 0.3) hitPlayer(z.dmg * B.slam.dmg, '💢'); }
          else if (z.mvName === 'spit') { const a0 = Math.atan2(dy, dx); for (let k = 0; k < B.spit.n; k++) bolt(z.x, z.y, a0 + (k - (B.spit.n - 1) / 2) * (B.spit.spread / B.spit.n), z.dmg * B.spit.dmg); playSfx('shoot'); }
          else { for (let k = 0; k < B.summon.n; k++) spawn(def_.minion, { x: z.x + (rnd() - 0.5) * 4, y: z.y + 1.5 + rnd() * 1.5 }); text(z.x, z.y - 2, '🧟 Triệu hồi!', '#e0a'); playSfx('roar'); }
          z.st = 0; z.chg = 0; z.acd = B.cd * cdMul;
        }
      } else if (z.st === 2) {
        z.stT -= dt; const sp = B.charge.spd * spdMul;
        const nx = z.x + z.dx * sp * dt, ny = z.y + z.dy * sp * dt;
        if (blocked(nx, ny, z.r * 0.7)) { z.stT = 0; shake = Math.max(shake, 0.3); } else { z.x = nx; z.y = ny; }
        z.moving = true;
        if (!z.hurtDone && Math.hypot(P.x - z.x, P.y - z.y) < z.r + 0.5) { z.hurtDone = true; hitPlayer(z.dmg * B.charge.dmg, '💢'); }
        if (z.stT <= 0) { z.st = 0; z.chg = 0; z.acd = B.cd * cdMul; }
      }
    };

    const brutesAI = (z: Z, dt: number, dx: number, dy: number, d: number) => {
      const R = RAID.brute;
      if (z.st === 0) {
        z.acd -= dt;
        if (z.acd <= 0 && d < 6.5 && d > 2.2) { z.st = 1; z.stT = R.windup; z.dx = dx / d; z.dy = dy / d; z.hurtDone = false; z.chg = 1; return true; }
      } else if (z.st === 1) {
        z.stT -= dt; z.dx = z.dx * 0.9 + (dx / d) * 0.1;
        if (z.stT <= 0) { z.st = 2; z.stT = R.dashSec; }
        return true;
      } else if (z.st === 2) {
        z.stT -= dt; const nx = z.x + z.dx * R.dashSpd * dt, ny = z.y + z.dy * R.dashSpd * dt;
        if (blocked(nx, ny, z.r * 0.8)) z.stT = 0; else { z.x = nx; z.y = ny; }
        z.moving = true; z.atk = 1;
        if (!z.hurtDone && Math.hypot(P.x - z.x, P.y - z.y) < z.r + 0.45) { z.hurtDone = true; hitPlayer(z.dmg * R.dmg, '💢'); }
        if (z.stT <= 0) { z.st = 0; z.chg = 0; z.acd = R.cd * (0.8 + rnd() * 0.5); }
        return true;
      }
      return false;
    };

    /* ---------- cập nhật ---------- */
    const step = (dt: number) => {
      t += dt; itemCd -= dt; P.cd -= dt; P.swing -= dt; P.hurt -= dt; bannerT -= dt; giftT -= dt; shake = Math.max(0, shake - dt);
      let mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      let my = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      if (joy.on) { mx = joy.vx; my = joy.vy; }
      const m = Math.hypot(mx, my); P.moving = m > 0.05;
      if (P.moving) {
        const k = Math.min(1, m) / m * RAID.playerSpeed * RAID.speedMult * (1 + cb.move) * dt;
        moveBy(P, mx * k, my * k, RAID.playerRadius); P.ph += dt * 13;
        if (!nearest(9)) P.face = Math.atan2(my, mx);
        P.trailT -= dt;
        if (fx && P.trailT <= 0) { P.trailT = 0.2; P.side = -P.side; const tr = trail.find((q) => !q.on) ?? trail[0]!; Object.assign(tr, { on: true, x: P.x, y: P.y, a: Math.atan2(my, mx), life: 1.1, side: P.side }); }
      }
      if (P.cd <= 0) fire(); // tự nhắm mục tiêu gần nhất trong tầm
      for (const d of drums) { d.wob = Math.max(0, d.wob - dt * 4); if (d.fuse > 0) { d.fuse -= dt; if (d.fuse <= 0 && d.on) explode(d); } }

      // sinh quái
      spawnT -= dt;
      if (queue > 0 && alive() < RAID.maxAlive && spawnT <= 0) { if (spawn()) queue--; spawnT = RAID.zombie.spawnGap; }
      for (const z of zs) {
        if (!z.on) continue;
        z.ph += dt * z.spd * 3; z.atk = Math.max(0, z.atk - dt * 4); z.moving = false;
        if (z.dead > 0) { z.dead -= dt; if (z.dead <= 0) z.on = false; continue; }
        if (z.dot > 0) { z.dot -= dt; z.hp -= z.dps * dt; if (z.hp <= 0) { kill(z); continue; } }
        z.hit -= dt; z.cd -= dt;
        if (Math.abs(z.kx) + Math.abs(z.ky) > 0.05) { moveBy(z, z.kx * dt, z.ky * dt, z.r * 0.8); z.kx *= 0.85; z.ky *= 0.85; }
        if (z.stun > 0) { z.stun -= dt; continue; }
        const dx = P.x - z.x, dy = P.y - z.y, d = Math.hypot(dx, dy) || 1;
        z.face = dx >= 0 ? 1 : -1;
        if (z.sp === 'boss') bossAI(z, dt, dx, dy, d);
        else if (z.sp === 'brute' && brutesAI(z, dt, dx, dy, d)) { /* đang húc */ }
        else if (z.sp === 'spitter') {
          z.spitCd -= dt; z.chg = z.spitCd < 0.6 && z.spitCd > 0 ? 1 - z.spitCd / 0.6 : 0;
          if (d > RAID.spitter.keep + 0.8) chase(z, dx, dy, d, dt);
          else if (d < RAID.spitter.keep - 1.2) { const k = z.spd * dt / d; moveBy(z, -dx * k, -dy * k, z.r * 0.8); z.moving = true; }
          if (z.spitCd <= 0 && d < 9) { z.spitCd = RAID.spitter.cd * (0.85 + rnd() * 0.3); z.atk = 1; bolt(z.x, z.y, Math.atan2(dy, dx), z.dmg * RAID.spitter.dmg); }
        } else if (d > RAID.zombie.reach * (z.r / 0.4)) chase(z, dx, dy, d, dt);
        else if (z.cd <= 0) { z.cd = RAID.zombie.contactCd; z.atk = 1; hitPlayer(z.dmg); }
        if (z.sp === 'boss' && z.st !== 2 && z.st !== 3 && d < z.r + 0.7 && z.cd <= 0) { z.cd = RAID.zombie.contactCd; z.atk = 1; hitPlayer(z.dmg); }
        for (const o of zs) if (o !== z && o.on && o.dead <= 0) { const ex = z.x - o.x, ey = z.y - o.y, e = Math.hypot(ex, ey), min = (z.r + o.r) * 0.8; if (e > 0 && e < min) { const k = (min - e) * dt * 4; z.x += (ex / e) * k; z.y += (ey / e) * k; } }
      }
      for (const b of bs_) {
        if (!b.on) continue;
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || blocked(b.x, b.y, 0.04)) {
          b.on = false;
          // đạn trúng thùng nổ (thùng là vật chắn): tính sát thương cho thùng
          for (const d of drums) if (d.on && Math.hypot(d.x - b.x, d.y - b.y) < 0.55) { hitDrum(d); break; }
          continue;
        }
        const z = zs.find((q) => q.on && q.dead <= 0 && q.st !== 3 && Math.hypot(q.x - b.x, q.y - b.y) < q.r + 0.15);
        if (z) { b.on = false; damage(z, W.atk, W.armorPierce, W.critRate, W.stunRate, W.fire, W.bleed); }
      }
      for (const b of eb) {
        if (!b.on) continue;
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || blocked(b.x, b.y, 0.05)) { b.on = false; continue; }
        if (Math.hypot(P.x - b.x, P.y - b.y) < RAID.playerRadius + 0.18) { b.on = false; hitPlayer(b.dmg, '☣'); burst(P.x, P.y, '120,230,80', 5, 2.5); }
      }
      for (const f of fs) if (f.on) { f.life -= dt; f.y += f.vy * dt; if (f.life <= 0) f.on = false; }
      for (const p of pts) if (p.on) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93; if (p.life <= 0) p.on = false; }
      for (const b of booms) if (b.on) { b.k += dt * 2.4; if (b.k >= 1) b.on = false; }
      for (const tr of trail) if (tr.on) { tr.life -= dt; if (tr.life <= 0) tr.on = false; }
      for (const sl of slashes) if (sl.on) { sl.life -= dt; if (sl.life <= 0) sl.on = false; }

      // tủ/kệ/thùng: đứng gần để mở
      let prompt = '';
      lay.containers.forEach((c, i) => {
        if (opened[i]) return;
        const near = Math.hypot(c.x - P.x, c.y - P.y) < 1.35, secs = RAID.openSec[c.kind as ContainerKind];
        prog[i] = near ? prog[i]! + dt / secs : Math.max(0, prog[i]! - dt * 1.5);
        if (near) prompt = `Đang mở ${def.containers[c.kind].name}...`;
        if (prog[i]! >= 1) {
          opened[i] = true; const cd = def.containers[c.kind]; playSfx('chest');
          const rolls = randInt(rnd, cd.rolls[0], cd.rolls[1]), got: string[] = [];
          for (let k = 0; k < rolls; k++) {
            const e = weightedPick(rnd, cd.loot, (q) => q.weight), n = Math.max(1, Math.round(randInt(rnd, e.min, e.max) * lootMult));
            add(carried, e.resource, n); got.push(`${RESOURCES[e.resource].icon}${n}`);
          }
          const fr = FRAGMENTS.advanced;
          if (fr && g0.day >= TIERS.advanced.drop.minDay && chance(rnd, RAID.fragChance)) { add(carried, fr.resource, 1); got.push(`${RESOURCES[fr.resource].icon}1`); }
          text(c.x, c.y - 0.6, got.join(' '), '#ffe9a0'); burst(c.x, c.y, '255,226,140', 6, 2.5);
        }
      });

      // dọn sạch ải → mở cổng + quà vượt ải
      if (!cleared && !isBoss && queue === 0 && alive() === 0) {
        cleared = true; stagesDone = Math.max(stagesDone, stage + 1);
        const g = giftOf(def_room.gift);
        gold += g.gd; xp += g.xp; for (const [k, v] of Object.entries(g.res)) add(banked, k as keyof Resources, v ?? 0);
        const heal = Math.round(max * RAID.gift.healPct); P.hp = Math.min(max, P.hp + heal);
        giftTx = `🎁 Quà Ải ${stage + 1}: ${g.line} · ❤️+${heal}`; giftT = 4.2;
        text(P.x, P.y - 1.2, '🎁 QUÀ VƯỢT ẢI!', '#ffd24a'); text(P.x, P.y - 0.7, `❤️+${heal}`, '#6fe27a'); burst(P.x, P.y, '255,215,90', 16, 4);
        playSfx('gold'); playSfx('confirm');
      }
      // rương kho báu của Trùm
      if (chest) {
        chest.t += dt;
        if (!chest.open && chest.t > 1.3) {
          chest.open = true; playSfx('chest'); playSfx('levelup');
          const g = giftOf(def.boss.chest);
          gold += g.gd; xp += g.xp; for (const [k, v] of Object.entries(g.res)) add(banked, k as keyof Resources, v ?? 0);
          const fr = FRAGMENTS.advanced; if (fr && g0.day >= TIERS.advanced.drop.minDay && chance(rnd, 0.5)) add(banked, fr.resource, 1);
          giftTx = `🏆 Rương kho báu: ${g.line}`; giftT = 5; burst(chest.x, chest.y, '255,215,90', 40, 6, 0.1); text(chest.x, chest.y - 0.8, g.line, '#ffe9a0');
          endT = 2.0;
        }
        if (endT > 0) { endT -= dt; if (endT <= 0) finish('clear'); }
      }

      // cổng: đứng đủ lâu khi đã mở để sang ải tiếp
      if (!isBoss) {
        const onExit = Math.hypot(lay.exit.x - P.x, lay.exit.y - P.y) < 1.3;
        if (!onExit) exitLatch = false;
        if (onExit && !exitLatch && cleared) { exitT += dt / RAID.exitSec; prompt = 'Đang cất đồ…'; if (exitT >= 1) { exitT = 0; exitLatch = true; paused = true; setChoice(stage >= N - 1 ? 'boss' : 'room'); playSfx('confirm'); } }
        else { exitT = Math.max(0, exitT - dt * 2); if (onExit && !cleared) prompt = '🔒 Cổng khóa: tiêu diệt hết quái để mở!'; }
        if (!prompt && cleared) prompt = 'Ải sạch! Lục tủ rồi vào cổng sáng 🟢';
      } else if (!prompt && !cleared && bannerT <= 0) prompt = '👹 Hạ Trùm để mở Rương kho báu!';

      if (P.hp <= 0) finish('dead');
      hudT -= dt;
      if (hudT <= 0 && !finished) {
        hudT = 0.12; syncHp();
        const hudObj: Hud = {
          hp: Math.max(0, Math.round(P.hp)), max, stage, stages: N, room: def_room.name, left: queue + alive(), carried: resourceLine(carried), banked: resourceLine(banked), prompt, cleared, gold,
          items: items.map((id) => ({ id, n: left[id] ?? 0 })),
          boss: bossZ ? { name: def.boss.name, hp: Math.max(0, Math.round(bossZ.hp)), max: Math.round(bossZ.maxHp), enraged: bossZ.rage } : null,
          banner: bannerT > 0 ? bannerTx : '', gift: giftT > 0 ? giftTx : '',
        };
        const key = JSON.stringify(hudObj); // chỉ re-render khi HUD thật sự đổi
        if (key !== lastKey) { lastKey = key; setHud(hudObj); }
      }
    };

    /* ---------- vẽ ---------- */
    const fill = (c: string | CanvasGradient) => { ctx.fillStyle = c; };
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cw, ch);
      fill('#0a0d0a'); ctx.fillRect(0, 0, cw, ch);
      ctx.translate(ox + (shake > 0 ? (rnd() - 0.5) * shake * 14 * dpr : 0), oy + (shake > 0 ? (rnd() - 0.5) * shake * 14 * dpr : 0));
      ctx.drawImage(bg, 0, 0);
      drawRoomLights(ctx, theme, al, s, t);
      // cổng ải
      if (!isBoss) drawGate(ctx, lay.exit.x * s, lay.exit.y * s, s, !cleared, t, exitT);
      // dấu chân thời trang
      if (fx) for (const tr of trail) if (tr.on) drawTrail(tr);
      lay.containers.forEach((c, i) => {
        drawContainer(ctx, c.kind, c.x * s, c.y * s, s, opened[i]!, theme, t);
        ctx.font = `${s * 0.5}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.globalAlpha = opened[i] ? 0.3 : 1; fill('#fff'); ctx.fillText(def.containers[c.kind].icon, c.x * s, c.y * s - s * 0.04); ctx.globalAlpha = 1;
        if (!opened[i] && prog[i]! > 0.01) { fill('#000a'); ctx.fillRect(c.x * s - s * 0.5, c.y * s - s * 0.68, s, s * 0.14); fill('#ffd24a'); ctx.fillRect(c.x * s - s * 0.5, c.y * s - s * 0.68, s * prog[i]!, s * 0.14); }
      });
      for (const d of drums) if (d.on) drawDrum(ctx, d.x * s, d.y * s, s, t, d.wob, d.hp / RAID.explosive.hp);
      if (chest) drawChest(chest);
      // vạch báo hiệu đòn
      for (const z of zs) if (z.on && z.dead <= 0 && z.st === 1) drawTele(z);
      // quái (sắp theo y) → người chơi
      order.length = 0; for (const z of zs) if (z.on) order.push(z);
      order.sort((a, b) => a.y - b.y);
      for (const z of order) drawZ(z);
      drawP();
      for (const sl of slashes) if (sl.on) drawSlash(sl);
      for (const b of bs_) if (b.on) {
        const tx = b.x - b.vx * 0.035, ty = b.y - b.vy * 0.035, col = fx ? rgba(fx.hit, 1) : '#ffe28a';
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, s * 0.09); ctx.lineCap = 'round'; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.moveTo(tx * s, ty * s); ctx.lineTo(b.x * s, b.y * s); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, s * 0.035); ctx.beginPath(); ctx.moveTo(b.x * s - b.vx * 0.012 * s, b.y * s - b.vy * 0.012 * s); ctx.lineTo(b.x * s, b.y * s); ctx.stroke(); ctx.globalAlpha = 1;
      }
      for (const b of eb) if (b.on) {
        ctx.fillStyle = 'rgba(120,230,60,.35)'; ctx.beginPath(); ctx.arc(b.x * s, b.y * s, s * 0.26, 0, 7); ctx.fill();
        ctx.fillStyle = '#9af23c'; ctx.beginPath(); ctx.arc(b.x * s, b.y * s, s * 0.13, 0, 7); ctx.fill(); ctx.fillStyle = '#e8ffb0'; ctx.beginPath(); ctx.arc(b.x * s - s * 0.03, b.y * s - s * 0.03, s * 0.05, 0, 7); ctx.fill();
      }
      for (const b of booms) if (b.on) drawBoom(ctx, b.x * s, b.y * s, b.r * s, b.k);
      for (const p of pts) if (p.on) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = rgba(p.col, 1); ctx.beginPath(); ctx.arc(p.x * s, p.y * s, s * p.sz, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.font = `bold ${s * 0.5}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const f of fs) if (f.on) {
        if (f.ring) { ctx.strokeStyle = f.col; ctx.lineWidth = 3; ctx.globalAlpha = f.life / 0.35; ctx.beginPath(); ctx.arc(f.x * s, f.y * s, s * RAID.grenade.radius * (1 - f.life / 0.35 * 0.6), 0, 7); ctx.stroke(); ctx.globalAlpha = 1; continue; }
        ctx.globalAlpha = Math.min(1, f.life * 2); ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(f.text, f.x * s, f.y * s); fill(f.col); ctx.fillText(f.text, f.x * s, f.y * s); ctx.globalAlpha = 1;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (P.hp < max * 0.3) { const v = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.7); v.addColorStop(0, 'rgba(160,0,0,0)'); v.addColorStop(1, `rgba(160,0,0,${0.25 + 0.15 * Math.sin(t * 6)})`); fill(v); ctx.fillRect(0, 0, cw, ch); }
      if (joy.on) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 52 * dpr, 0, 7); ctx.stroke(); fill('rgba(255,255,255,.3)'); ctx.beginPath(); ctx.arc(joy.kx, joy.ky, 22 * dpr, 0, 7); ctx.fill(); }
    };

    const drawTrail = (tr: Trail) => {
      const k = tr.life / 1.1, x = (tr.x + Math.cos(tr.a + 1.57) * 0.18 * tr.side) * s, y = (tr.y + Math.sin(tr.a + 1.57) * 0.18 * tr.side) * s, r = s * 0.14;
      ctx.globalAlpha = k * 0.7; ctx.strokeStyle = rgba(fx!.trail, 1); ctx.fillStyle = rgba(fx!.trail, 1); ctx.lineWidth = 2;
      const sh = fx!.shape;
      if (sh === 'ring') { ctx.beginPath(); ctx.arc(x, y, r * (1.6 - k * 0.6), 0, 7); ctx.stroke(); }
      else if (sh === 'flake') { ctx.beginPath(); for (let i = 0; i < 3; i++) { ctx.moveTo(x + Math.cos(i * 1.047) * r * 1.3, y + Math.sin(i * 1.047) * r * 1.3); ctx.lineTo(x - Math.cos(i * 1.047) * r * 1.3, y - Math.sin(i * 1.047) * r * 1.3); } ctx.stroke(); }
      else if (sh === 'spark') { ctx.beginPath(); ctx.moveTo(x, y - r * 1.4); ctx.lineTo(x + r * 0.4, y); ctx.lineTo(x, y + r * 1.4); ctx.lineTo(x - r * 0.4, y); ctx.closePath(); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
    };

    const drawSlash = (sl: Slash) => {
      const k = sl.life / 0.2, r = RAID.melee.range * s * 0.85;
      ctx.save(); ctx.translate(sl.x * s, sl.y * s); ctx.rotate(sl.a);
      ctx.globalAlpha = k; ctx.lineCap = 'round';
      ctx.strokeStyle = fx ? rgba(fx.hit, 1) : '#e8f4ff'; ctx.lineWidth = s * 0.22 * k + 2; ctx.beginPath(); ctx.arc(0, 0, r, -0.95 + (1 - k) * 0.9, 0.95 - (1 - k) * 0.2); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1.5, s * 0.07); ctx.beginPath(); ctx.arc(0, 0, r * 0.97, -0.9 + (1 - k) * 0.9, 0.9 - (1 - k) * 0.2); ctx.stroke();
      ctx.restore(); ctx.globalAlpha = 1;
    };

    const drawTele = (z: Z) => {
      const x = z.x * s, y = z.y * s, k = 1 - Math.max(0, z.stT) / Math.max(0.01, z.sp === 'boss' ? (z.mvName === 'slam' ? RAID.boss.slam.windup : z.mvName === 'charge' ? RAID.boss.charge.windup : 0.8) : RAID.brute.windup);
      const a = 0.18 + 0.3 * Math.abs(Math.sin(t * 16));
      ctx.save(); ctx.translate(x, y);
      if (z.sp === 'boss' && z.mvName === 'slam') {
        const R = RAID.boss.slam.radius * s; ctx.fillStyle = `rgba(255,50,40,${0.12 + 0.18 * k})`; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
        ctx.strokeStyle = `rgba(255,90,60,${a + 0.3})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, R * k, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
      } else if (z.sp === 'boss' && z.mvName === 'spit') {
        const a0 = Math.atan2(z.dy, z.dx); ctx.strokeStyle = `rgba(140,255,60,${a + 0.2})`; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
        for (let q = 0; q < RAID.boss.spit.n; q++) { const aa = a0 + (q - (RAID.boss.spit.n - 1) / 2) * (RAID.boss.spit.spread / RAID.boss.spit.n); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(aa) * s * 8, Math.sin(aa) * s * 8); ctx.stroke(); }
        ctx.setLineDash([]);
      } else if (z.sp === 'boss' && z.mvName === 'summon') {
        ctx.strokeStyle = `rgba(220,80,255,${a + 0.2})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, z.r * s * (1.2 + k), 0, 7); ctx.stroke();
      } else { // vạch lao thẳng
        const len = (z.sp === 'boss' ? RAID.boss.charge.spd * RAID.boss.charge.dash : RAID.brute.dashSpd * RAID.brute.dashSec) * s, w = z.r * s * 1.6;
        ctx.rotate(Math.atan2(z.dy, z.dx)); ctx.fillStyle = `rgba(255,50,40,${0.1 + 0.22 * k})`; ctx.fillRect(0, -w / 2, len, w);
        ctx.strokeStyle = `rgba(255,90,60,${a + 0.3})`; ctx.lineWidth = 2; ctx.strokeRect(0, -w / 2, len, w);
      }
      ctx.restore();
    };

    const drawChest = (c: { x: number; y: number; t: number; open: boolean }) => {
      const x = c.x * s, y = c.y * s, w = s * 1.5, h = s * 0.95, p = 0.5 + 0.5 * Math.sin(t * 5);
      const g = ctx.createRadialGradient(x, y, 0, x, y, s * 3); g.addColorStop(0, `rgba(255,215,90,${0.45 + p * 0.25})`); g.addColorStop(1, 'rgba(255,215,90,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 3, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(x + 4, y + h * 0.55, w * 0.6, h * 0.22, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7a4a1c'; ctx.fillRect(x - w / 2, y - h * 0.1, w, h * 0.6);
      ctx.fillStyle = '#c98a2a'; ctx.fillRect(x - w / 2, y - h * 0.1, w, h * 0.12); ctx.fillRect(x - w / 2, y + h * 0.4, w, h * 0.1);
      ctx.save(); ctx.translate(x, y - h * 0.1); if (c.open) ctx.rotate(-0.9);
      ctx.fillStyle = '#935c22'; ctx.fillRect(-w / 2, -h * 0.42, w, h * 0.42); ctx.fillStyle = '#e0a526'; ctx.fillRect(-w / 2, -h * 0.42, w, h * 0.1); ctx.fillRect(-w * 0.07, -h * 0.4, w * 0.14, h * 0.3);
      ctx.restore();
      if (c.open) { ctx.fillStyle = `rgba(255,236,150,${0.6 + p * 0.3})`; ctx.fillRect(x - w * 0.42, y - h * 0.14, w * 0.84, h * 0.12); }
      ctx.font = `${s * 0.7}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; fill('#fff'); if (!c.open) ctx.fillText('💎', x, y - h * 0.62 - Math.sin(t * 4) * 3);
    };

    const drawZ = (z: Z) => {
      const x = z.x * s, y = z.y * s, T = RAID.tiers[z.tier], isB = z.sp === 'boss';
      const dying = z.dead > 0;
      const body = z.r / 0.4 * (isB ? 0.85 : 1.1) * (isB ? 1 : T.size);
      // viền cấp bậc dưới chân
      if (!dying && (T.ring || isB)) {
        const col = isB ? def.boss.color : T.ring, pu = 0.55 + 0.35 * Math.sin(t * 4 + z.seed);
        ctx.strokeStyle = col; ctx.globalAlpha = pu; ctx.lineWidth = z.tier === 'mutant' || isB ? 3 : 2;
        ctx.beginPath(); ctx.ellipse(x, y + z.r * s * 0.72, z.r * s * 1.2, z.r * s * 0.5, 0, 0, 7); ctx.stroke();
        if (z.tier === 'mutant' || isB) { ctx.fillStyle = col; ctx.globalAlpha = 0.14 * pu; ctx.fill(); }
        ctx.globalAlpha = 1;
      }
      const sp: Species = isB ? 'boss' : (z.sp as Species);
      drawMonster(ctx, { sp, seed: z.seed, poiKind: loc, px: x, py: y - z.r * s * 0.2, s, size: body, t: t + z.ph, face: z.face, moving: z.moving || z.st === 2, hpFrac: Math.max(0, z.hp / z.maxHp), hit: Math.max(0, z.hit), dead: dying ? Math.max(0.001, (0.4 - z.dead) * 2) : 0, atk: z.atk, charge: z.chg });
      if (z.dot > 0 && !dying) { ctx.fillStyle = 'rgba(255,120,30,.4)'; ctx.beginPath(); ctx.arc(x, y, z.r * s * 0.9, 0, 7); ctx.fill(); }
      if (z.stun > 0 && !dying) { ctx.font = `${s * 0.4}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('💫', x, y - z.r * s * 1.6); }
      if (!dying && !isB && z.hp < z.maxHp) { fill('#000a'); ctx.fillRect(x - z.r * s, y - z.r * s * 1.75, z.r * s * 2, 4); fill(T.ring || '#d9534a'); ctx.fillRect(x - z.r * s, y - z.r * s * 1.75, z.r * s * 2 * Math.max(0, z.hp / z.maxHp), 4); }
    };

    const drawP = () => {
      const x = P.x * s, y = P.y * s, r = RAID.playerRadius * s * 1.15;
      if (fx) { const a = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4); a.addColorStop(0, rgba(fx.aura, 0.34 + 0.12 * Math.sin(t * 3))); a.addColorStop(1, rgba(fx.aura, 0)); fill(a); ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, 7); ctx.fill(); }
      ctx.save(); ctx.translate(x, y);
      fill('rgba(0,0,0,.38)'); ctx.beginPath(); ctx.ellipse(0, r * 0.35, r * 1.1, r * 0.6, 0, 0, 7); ctx.fill();
      ctx.rotate(P.face);
      // chân/giày theo bậc giày
      const sw = P.moving ? Math.sin(P.ph) * r * 0.55 : 0; fill(bootCol ?? pal.legs); ctx.beginPath(); ctx.ellipse(sw, -r * 0.5, r * 0.3, r * 0.2, 0, 0, 7); ctx.ellipse(-sw, r * 0.5, r * 0.3, r * 0.2, 0, 0, 7); ctx.fill();
      // phụ kiện sau lưng (ba lô)
      if (accCol) { fill(accCol); ctx.beginPath(); ctx.roundRect?.(-r * 1.15, -r * 0.45, r * 0.55, r * 0.9, 3); if (!ctx.roundRect) ctx.rect(-r * 1.15, -r * 0.45, r * 0.55, r * 0.9); ctx.fill(); fill('rgba(0,0,0,.25)'); ctx.fillRect(-r * 1.1, -r * 0.1, r * 0.45, r * 0.2); }
      // tay + vũ khí phụ ở hông
      if (sideCol) { fill('#1b1d20'); ctx.fillRect(r * 0.1, -r * 0.98, r * 0.55, r * 0.22); fill(sideCol); ctx.fillRect(r * 0.55, -r * 0.96, r * 0.12, r * 0.18); }
      // vũ khí chính theo loại (tay không nếu đã tháo)
      const ext = P.swing > 0 ? 1.15 : 1;
      ctx.strokeStyle = pal.skin; ctx.lineWidth = r * 0.3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, r * 0.4); ctx.lineTo(r * 0.95, r * 0.32); ctx.stroke();
      ctx.save(); ctx.translate(r * 0.95, r * 0.3); if (!ranged && P.swing > 0) ctx.rotate(-0.9 + (1 - P.swing / 0.18) * 1.8);
      if (!A.gear.main) { /* tay không */ } else if (W.type === 'gun') {
        fill('#1c1e22'); ctx.fillRect(-r * 0.1, -r * 0.14, r * 1.1 * ext, r * 0.28); fill(mainCol); ctx.fillRect(r * 0.25, -r * 0.18, r * 0.5, r * 0.08); fill('#2a2d33'); ctx.fillRect(-r * 0.25, -r * 0.1, r * 0.3, r * 0.4);
        if (P.swing > 0.1) { const g = ctx.createRadialGradient(r * 1.15, 0, 0, r * 1.15, 0, r * 0.7); g.addColorStop(0, 'rgba(255,240,170,.95)'); g.addColorStop(1, 'rgba(255,160,40,0)'); fill(g); ctx.beginPath(); ctx.arc(r * 1.15, 0, r * 0.7, 0, 7); ctx.fill(); }
      } else if (W.type === 'club') {
        ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = r * 0.3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 1.2, 0); ctx.stroke(); ctx.strokeStyle = mainCol; ctx.lineWidth = r * 0.12; ctx.beginPath(); ctx.moveTo(r * 0.6, 0); ctx.lineTo(r * 1.2, 0); ctx.stroke();
      } else if (W.type === 'sword') {
        fill('#5a4a2a'); ctx.fillRect(-r * 0.15, -r * 0.1, r * 0.35, r * 0.2); ctx.strokeStyle = '#e9eef2'; ctx.lineWidth = r * 0.2; ctx.beginPath(); ctx.moveTo(r * 0.2, 0); ctx.lineTo(r * 1.7, 0); ctx.stroke(); ctx.strokeStyle = mainCol; ctx.lineWidth = r * 0.07; ctx.beginPath(); ctx.moveTo(r * 0.2, 0); ctx.lineTo(r * 1.7, 0); ctx.stroke(); fill(mainCol); ctx.fillRect(r * 0.18, -r * 0.3, r * 0.1, r * 0.6);
      } else { ctx.strokeStyle = '#dfe6ec'; ctx.lineWidth = r * 0.16; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 1.0, 0); ctx.stroke(); ctx.strokeStyle = mainCol; ctx.lineWidth = r * 0.05; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 1.0, 0); ctx.stroke(); }
      ctx.restore();
      // thân + vai giáp
      fill(P.hurt > 0 ? '#ff8a7a' : pal.body); ctx.beginPath(); ctx.ellipse(0, 0, r * (female ? 0.72 : 0.85), r * (female ? 0.78 : 0.85), 0, 0, 7); ctx.fill();
      fill(pal.accent); ctx.fillRect(-r * 0.2, -r * 0.85, r * 0.3, r * 1.7);
      if (armorCol) { fill(armorCol); ctx.beginPath(); ctx.ellipse(-r * 0.05, -r * 0.8, r * 0.38, r * 0.26, 0, 0, 7); ctx.ellipse(-r * 0.05, r * 0.8, r * 0.38, r * 0.26, 0, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 1.9, 4.4); ctx.stroke(); ctx.globalAlpha = 0.6; ctx.strokeStyle = armorCol; ctx.lineWidth = r * 0.16; ctx.beginPath(); ctx.arc(0, 0, r * 0.62, -1.1, 1.1); ctx.stroke(); ctx.globalAlpha = 1; }
      // đầu: tóc hoặc mũ bảo hộ theo bậc
      fill(pal.skin); ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.5, 0, 7); ctx.fill();
      if (helmetCol) { fill(helmetCol); ctx.beginPath(); ctx.arc(r * 0.05, 0, r * 0.56, Math.PI * 0.5, Math.PI * 1.5); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(r * 0.3, -r * 0.4, r * 0.1, r * 0.8); ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(r * 0.05, 0, r * 0.5, Math.PI * 0.6, Math.PI * 1.1); ctx.stroke(); }
      else {
        fill(pal.hair); ctx.beginPath(); ctx.arc(0, 0, r * 0.5, Math.PI * 0.5, Math.PI * 1.5); ctx.fill();
        if (female) { // tóc dài/đuôi ngựa/bob đổ ra sau lưng
          const len = A.hairStyle === 1 ? 1.15 : A.hairStyle === 2 ? 0.7 : 0.95, sw2 = P.moving ? Math.sin(P.ph) * r * 0.18 : 0;
          ctx.beginPath(); ctx.ellipse(-r * (0.55 + len * 0.45), sw2, r * len * 0.62, r * (A.hairStyle === 0 ? 0.2 : 0.42), 0, 0, 7); ctx.fill();
        } else if (A.hairStyle === 1) { for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.arc(-r * 0.05, k * r * 0.34, r * 0.17, 0, 7); ctx.fill(); } }
        else if (A.hairStyle === 2) { ctx.beginPath(); ctx.ellipse(r * 0.35, -r * 0.1, r * 0.2, r * 0.38, 0, 0, 7); ctx.fill(); }
      }
      ctx.restore();
    };

    /* ---------- khung hình, kích thước, nhập liệu ---------- */
    function resize() {
      dpr = getDpr(); // ≤ 2 (≤ 1.5 máy yếu, 1 khi đồ họa Thấp)
      const bw = canvas.clientWidth, bh = canvas.clientHeight;
      cw = canvas.width = Math.max(1, Math.round(bw * dpr)); ch = canvas.height = Math.max(1, Math.round(bh * dpr));
      if (!lay) return;
      const top = topPx * dpr; s = Math.max(8, Math.floor(Math.min(cw / lay.cols, (ch - top - 6 * dpr) / lay.rows)));
      ox = Math.round((cw - lay.cols * s) / 2); oy = Math.round(top + (ch - top - lay.rows * s) / 2);
      bakeRoom(bg, lay, theme, s, (stage + 1) * 7919 + Math.floor(lay.cols * 131)); // vẽ lại nền cache chỉ khi đổi ải/kích thước
    }
    loadStage(0);
    const ro = new ResizeObserver(() => resize()); ro.observe(canvas);
    let last = performance.now(), raf = 0, hidden = document.hidden;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (hidden || finished) return;
      if (!paused) step(dt);
      draw();
    };
    raf = requestAnimationFrame(loop);
    const vis = () => { hidden = document.hidden; last = performance.now(); if (hidden) { keys.clear(); joy.on = false; joy.vx = joy.vy = 0; } };
    document.addEventListener('visibilitychange', vis);

    const lp = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); return { x: (e.clientX - b.left) * dpr, y: (e.clientY - b.top) * dpr }; };
    const down = (e: PointerEvent) => {
      const p = lp(e), side = useGameStore.getState().game.settings.leftHand ? p.x > cw * 0.5 : p.x < cw * 0.5;
      if (e.pointerType === 'mouse' || joy.on || !side) return;
      joy.on = true; joy.id = e.pointerId; joy.ox = joy.kx = p.x; joy.oy = joy.ky = p.y; joy.vx = joy.vy = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
    };
    const move = (e: PointerEvent) => {
      if (!joy.on || e.pointerId !== joy.id) return;
      const p = lp(e), R = 52 * dpr; let dx = p.x - joy.ox, dy = p.y - joy.oy; const d = Math.hypot(dx, dy);
      if (d > R) { dx = dx / d * R; dy = dy / d * R; }
      joy.kx = joy.ox + dx; joy.ky = joy.oy + dy; joy.vx = Math.abs(dx) < 6 * dpr ? 0 : dx / R; joy.vy = Math.abs(dy) < 6 * dpr ? 0 : dy / R;
    };
    const up = (e: PointerEvent) => { if (e.pointerId === joy.id) { joy.on = false; joy.vx = joy.vy = 0; joy.id = -1; } };
    const kd = (e: KeyboardEvent) => { if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) { e.preventDefault(); keys.add(e.code); } };
    const ku = (e: KeyboardEvent) => keys.delete(e.code);
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    setMusicContext('battle');
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis);
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      if (!finished) syncHp(true); // thoát giữa chừng: giữ máu hiện tại trên Header
      setMusicContext('map');
    };
  }, [loc, items, act, def, kind]);

  const side = set.leftHand ? { left: 10 } : { right: 10 };
  const bossPct = hud?.boss ? Math.max(0, hud.boss.hp / hud.boss.max) * 100 : 0;
  return (
    <div className="raid-scene">
      <canvas ref={cv} style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }} />
      {hud && (
        <>
          <div className="raid-hud">
            <div className="raid-stage">
              <b>{kind.icon} {kind.label} · {hud.boss ? 'Ải cuối: TRÙM' : `Ải ${hud.stage + 1}/${hud.stages}`}</b>
              <span className="muted small">{hud.room}</span>
              <div className="raid-segs" aria-label="Tiến độ ải">
                {Array.from({ length: hud.stages + 1 }, (_, i) => <i key={i} className={`${i < hud.stage || (i === hud.stage && hud.cleared) ? 'done' : i === hud.stage ? 'cur' : ''} ${i === hud.stages ? 'boss' : ''}`}>{i === hud.stages ? '👑' : i + 1}</i>)}
              </div>
            </div>
            <div className="raid-row">
              <div style={{ flex: 1 }}>
                <div className="raid-bar"><i style={{ width: `${(hud.hp / hud.max) * 100}%` }} /><span>❤️ {hud.hp}/{hud.max}</span></div>
                <div className="small">🧟 {hud.left} · 🪙 {hud.gold}</div>
              </div>
              <div className="small" style={{ textAlign: 'right' }}>🎒 {hud.carried || '—'}<br />✅ {hud.banked || '—'}</div>
            </div>
            {hud.boss && (
              <div className={`raid-boss ${hud.boss.enraged ? 'rage' : ''}`}>
                <div className="raid-boss-bar"><i style={{ width: `${bossPct}%` }} /><span>👹 {hud.boss.name}{hud.boss.enraged ? ' · NỔI GIẬN' : ''} · {hud.boss.hp}/{hud.boss.max}</span></div>
              </div>
            )}
          </div>
          {hud.banner && <div className="raid-banner">{hud.banner.split('\n').map((l, i) => <div key={i} className={i ? 'sub' : ''}>{l}</div>)}</div>}
          {hud.gift && <div className="raid-gift">{hud.gift}</div>}
          {hud.prompt && <div className="raid-prompt">{hud.prompt}</div>}
          <button className="raid-retreat" aria-label="Rút lui" onClick={() => ctl.current.retreat()}>⏏ Rút</button>
          <div className="raid-items" style={{ ...side, bottom: 16 }}>
            {hud.items.map((it) => (
              <button key={it.id} disabled={it.n <= 0} style={{ width: bs, height: bs }} onPointerDown={(e) => { e.preventDefault(); ctl.current.use(it.id); }}>
                <span style={{ fontSize: bs * 0.5 }}>{getWeapon(it.id).icon}</span><b>{it.n}</b>
              </button>
            ))}
          </div>
        </>
      )}
      {choice && (
        <div className="overlay" style={{ position: 'absolute' }}>
          <div className="modal">
            {choice === 'flee' ? (
              <>
                <h3>⏏ Rút lui?</h3>
                <p className="small">Rời công trình ngay. Quà vượt ải và đồ đã cất được giữ{hud?.cleared ? '.' : `; đồ đang cầm chưa cất mất ${Math.round(RAID.deathLossPct * 100)}%.`}</p>
                <button className="btn primary block" onClick={() => ctl.current.choose('leave')}>🎒 Rút lui</button>
                <button className="btn ghost block" style={{ marginTop: 6 }} onClick={() => ctl.current.choose('stay')}>Tiếp tục chiến đấu</button>
              </>
            ) : (
              <>
                <h3>🟢 Đã cất đồ an toàn</h3>
                <p className="small">{choice === 'boss' ? `Cánh cửa cuối dẫn tới ${def.boss.title}: ${def.boss.name}. ${def.boss.hint}` : 'Quà vượt ải đã vào túi. Đi tiếp sang ải sau (quái mạnh hơn, quà tốt hơn) hoặc rời công trình.'}</p>
                <button className="btn primary block" onClick={() => ctl.current.choose('next')}>{choice === 'boss' ? `${def.boss.icon} Đối đầu Trùm` : '➡️ Ải tiếp theo'}</button>
                <button className="btn block" style={{ marginTop: 6 }} onClick={() => ctl.current.choose('leave')}>🎒 Rời đi với đồ đã cất</button>
                <button className="btn ghost block" style={{ marginTop: 6 }} onClick={() => ctl.current.choose('stay')}>Ở lại ải này</button>
              </>
            )}
          </div>
        </div>
      )}
      {over && (
        <div className="overlay" style={{ position: 'absolute' }}>
          <div className="modal">
            <h3>{over.kind === 'dead' ? '💀 Bạn đã gục ngã' : over.kind === 'clear' ? `🏆 Chinh phục ${kind.label}!` : '🎒 Rút lui an toàn'}</h3>
            <p>Hạ <b>{over.r.kills}</b> quái · Vượt <b>{over.r.stages}/{def.rooms.length}</b> ải{over.r.bossKilled ? ' · Hạ Trùm 👑' : ''}.</p>
            <p>{over.kind === 'dead' ? 'Giữ lại' : 'Thu được'}: 🪙 {over.r.gold} · ✨ {over.r.xp} XP · {resourceLine(over.r.banked) || '—'}</p>
            {over.kind === 'dead' && <p className="muted small">Mất {Math.round(RAID.deathLossPct * 100)}% đồ đang cầm chưa cất. Quà vượt ải vẫn được giữ.</p>}
            <p className="muted small">Thưởng đã vào Túi đồ, kinh nghiệm & nhiệm vụ được tính.</p>
            <button className="btn primary block" onClick={onEnd}>Về bản đồ</button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { FRAGMENTS, RAID, TIERS, atkScale, hpScale, maxHpOf, rewardScale } from '@/core/balance';
import { chance, randInt, weightedPick } from '@/core/rng';
import type { LocationId, Resources } from '@/core/types';
import { getOutfit, lookOf } from '@/data/characters';
import { LOCATIONS } from '@/data/locations';
import { MONSTERS } from '@/data/monsters';
import { RAIDS, buildRoom, rollParts, type ContainerKind, type HeadPart, type BodyPart, type LegPart, type RoomLayout } from '@/data/raids';
import { RESOURCES } from '@/data/resources';
import { getWeapon } from '@/data/weapons';
import { playSfx, setMusicContext, weaponSfx } from '@/audio/audio';
import { useActions, useGameStore } from '@/store/gameStore';
import { combatOf } from '@/systems/gear';
import type { RaidResult } from '@/systems/raid';
import { resourceLine } from '../format';

interface Z { on: boolean; x: number; y: number; hp: number; maxHp: number; dmg: number; spd: number; def: number; r: number; head: HeadPart; body: BodyPart; legs: LegPart; elite: boolean; cd: number; stun: number; dot: number; dps: number; hit: number; dead: number; ph: number; kx: number; ky: number }
interface B { on: boolean; x: number; y: number; vx: number; vy: number; life: number }
interface F { on: boolean; x: number; y: number; vy: number; life: number; text: string; col: string; ring: number }
interface Hud { hp: number; max: number; room: number; left: number; carried: string; banked: string; prompt: string; items: { id: string; n: number }[] }

const SKIN = ['#7d9468', '#8aa07a', '#9a9f7c', '#6f8a74'], CLOTH = ['#5a4a6a', '#6a5a3a', '#3a4a5a', '#6a3a3a'];
const BTN = { sm: 52, md: 64, lg: 78 } as const;

/** Trận Canvas nhìn từ trên xuống: tự nhắm bắn/chém, joystick nổi (nửa màn hình) hoặc WASD, mở tủ, cất đồ ở điểm thoát. */
export function RaidScene({ loc, items, onEnd }: { loc: LocationId; items: string[]; onEnd: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const ctl = useRef<{ use: (id: string) => void; choose: (c: 'next' | 'leave' | 'stay') => void }>({ use: () => {}, choose: () => {} });
  const act = useActions();
  const [hud, setHud] = useState<Hud | null>(null);
  const [choice, setChoice] = useState<'room' | 'boss' | null>(null);
  const [over, setOver] = useState<{ dead: boolean; r: RaidResult } | null>(null);
  const set = useGameStore.getState().game.settings;
  const bs = BTN[set.btnSize];

  useEffect(() => {
    const canvas = cv.current!, ctx = canvas.getContext('2d')!;
    const g0 = useGameStore.getState().game, def = RAIDS[loc]!, L = LOCATIONS[loc], cb = combatOf(g0);
    const W = cb.weapon, pal = lookOf(g0.equippedCharacter, g0.equippedOutfit), fx = getOutfit(g0.equippedOutfit)?.fx;
    const max = maxHpOf(g0.day), base = MONSTERS[0]!, ranged = W.slot === 'ranged';
    const zHp = base.hp * hpScale(g0.day) * L.danger, zAtk = base.atk * atkScale(g0.day) * (1 + (L.danger - 1) * 0.5);
    const lootMult = rewardScale(g0.day) * L.rewardMult;
    const rnd = Math.random;

    // ---- trạng thái trận (ref cục bộ, không re-render) ----
    let room = 0, lay: RoomLayout, queue = 0, spawnT = 0, paused = false, finished = false, exitT = 0, exitLatch = false, t = 0, hudT = 0, hitSfx = 0;
    const P = { x: 0, y: 0, hp: Math.max(1, g0.hp), face: -Math.PI / 2, cd: 0, swing: 0, hurt: 0, ph: 0, moving: false };
    let banked: Partial<Resources> = {}, carried: Partial<Resources> = {}, kills = 0, ammoUsed = 0, gotHit = false, itemCd = 0;
    const left: Record<string, number> = Object.fromEntries(items.map((id) => [id, g0.weapons[id] ?? 0]));
    const used: Record<string, number> = {};
    const prog: number[] = [], opened: boolean[] = [];
    const zs: Z[] = Array.from({ length: RAID.maxAlive + 4 }, () => ({ on: false } as Z));
    const bs_: B[] = Array.from({ length: RAID.maxBullets }, () => ({ on: false } as B));
    const fs: F[] = Array.from({ length: RAID.maxFx }, () => ({ on: false } as F));
    const keys = new Set<string>();
    const joy = { id: -1, on: false, ox: 0, oy: 0, kx: 0, ky: 0, vx: 0, vy: 0 };
    let dpr = 1, cw = 0, ch = 0, s = 1, ox = 0, oy = 0;
    const add = (r: Partial<Resources>, id: keyof Resources, n: number) => { r[id] = (r[id] ?? 0) + n; };

    const text = (x: number, y: number, tx: string, col = '#fff', ring = 0) => {
      const f = fs.find((q) => !q.on) ?? fs[0]!;
      Object.assign(f, { on: true, x, y, vy: -1.2, life: ring ? 0.35 : 0.8, text: tx, col, ring });
    };

    const loadRoom = (i: number) => {
      room = i; const rd = def.rooms[i]!;
      lay = buildRoom(rd, rnd);
      P.x = lay.start.x; P.y = lay.start.y; queue = rd.zombies; spawnT = 1.2; exitT = 0; exitLatch = true;
      prog.length = 0; opened.length = 0; lay.containers.forEach(() => { prog.push(0); opened.push(false); });
      zs.forEach((z) => { z.on = false; }); bs_.forEach((b) => { b.on = false; });
      playSfx('roar');
    };

    const spawn = () => {
      const z = zs.find((q) => !q.on); if (!z) return;
      const rd = def.rooms[room]!, p = rollParts(rd, rnd), pt = RAID.parts, elite = chance(rnd, RAID.eliteChance);
      const legs = pt.legs[p.legs] as { spd: number; hp?: number }, body = pt.body[p.body], head = pt.head[p.head];
      const hp = zHp * head.hp * body.hp * (legs.hp ?? 1) * (elite ? 1.6 : 1);
      // sinh ở rìa xa người chơi
      let x = 0, y = 0;
      for (let k = 0; k < 6; k++) { x = 0.8 + rnd() * (lay.cols - 1.6); y = rnd() < 0.7 ? 0.9 : lay.rows * rnd(); if (Math.hypot(x - P.x, y - P.y) > 6) break; }
      Object.assign(z, { on: true, x, y, hp, maxHp: hp, dmg: zAtk * body.dmg * (elite ? 1.3 : 1) * RAID.zombie.dmgMult, spd: RAID.zombie.speedBase * legs.spd * (0.9 + rnd() * 0.2), def: head.def, r: (p.body === 'fat' ? 0.5 : 0.4) * (elite ? 1.2 : 1), head: p.head, body: p.body, legs: p.legs, elite, cd: 0.4, stun: 0, dot: 0, dps: 0, hit: 0, dead: 0, ph: rnd() * 6, kx: 0, ky: 0 });
    };

    const blocked = (x: number, y: number, r: number): boolean => {
      if (x < r || y < r || x > lay.cols - r || y > lay.rows - r) return true;
      return lay.solids.some((q) => x > q.x - r && x < q.x + q.w + r && y > q.y - r && y < q.y + q.h + r);
    };
    const moveBy = (o: { x: number; y: number }, dx: number, dy: number, r: number) => {
      if (!blocked(o.x + dx, o.y, r)) o.x += dx;
      if (!blocked(o.x, o.y + dy, r)) o.y += dy;
    };

    const finish = (outcome: RaidResult['outcome']) => {
      if (finished) return; finished = true;
      const r: RaidResult = { outcome, banked, carried: outcome === 'leave' || outcome === 'boss' ? {} : carried, kills, hp: P.hp, ammoUsed, used, gotHit };
      if (outcome !== 'dead') r.banked = { ...banked };
      if (outcome === 'leave' || outcome === 'boss') { for (const [k, v] of Object.entries(carried)) add(r.banked, k as keyof Resources, v ?? 0); }
      act.raidSettle(loc, r);
      if (outcome !== 'boss') { playSfx(outcome === 'dead' ? 'lose' : 'win'); setOver({ dead: outcome === 'dead', r }); }
    };

    const nearest = (range: number): Z | null => {
      let b: Z | null = null, bd = range;
      for (const z of zs) if (z.on && z.dead <= 0) { const d = Math.hypot(z.x - P.x, z.y - P.y) - z.r; if (d < bd) { bd = d; b = z; } }
      return b;
    };

    const damage = (z: Z, atk: number, pierce: number, crit: number, stun: number, fire: number, bleed: number) => {
      const c = chance(rnd, crit), d = Math.max(1, Math.round(atk * (0.9 + rnd() * 0.2) * (c ? 1.75 : 1) * (1 - z.def * (1 - pierce))));
      z.hp -= d; z.hit = 0.12; z.stun = chance(rnd, stun) ? 0.9 : z.stun;
      if (chance(rnd, fire)) { z.dot = 3; z.dps = Math.max(1, atk * 0.2); } else if (chance(rnd, bleed)) { z.dot = 3; z.dps = Math.max(1, atk * 0.15); }
      const a = Math.atan2(z.y - P.y, z.x - P.x); z.kx = Math.cos(a) * 3; z.ky = Math.sin(a) * 3;
      text(z.x, z.y - 0.5, `${c ? '💥' : ''}${d}`, c ? '#ffd24a' : '#fff');
      if (t - hitSfx > 0.07) { hitSfx = t; playSfx('mHit', { rate: 0.9 + rnd() * 0.2 }); }
      if (z.hp <= 0 && z.dead <= 0) { z.dead = 0.4; kills++; playSfx('mDie'); text(z.x, z.y, '☠', '#bbb'); }
    };

    const fire = () => {
      const noAmmo = W.usesAmmo && g0.resources.ammo - ammoUsed <= 0;
      const shoot = ranged && !noAmmo, rng = shoot ? RAID.ranged.base + Math.max(0, W.range - 1) * RAID.ranged.perRange : RAID.melee.range;
      const tg = nearest(rng); if (!tg) return;
      P.face = Math.atan2(tg.y - P.y, tg.x - P.x); P.cd = (shoot ? RAID.ranged.cd : RAID.melee.cd) / Math.max(0.5, W.speed); P.swing = 0.18;
      playSfx(weaponSfx(W.id));
      if (shoot) {
        if (W.usesAmmo) ammoUsed++;
        const b = bs_.find((q) => !q.on); if (!b) return;
        Object.assign(b, { on: true, x: P.x, y: P.y, vx: Math.cos(P.face) * RAID.ranged.bulletSpeed, vy: Math.sin(P.face) * RAID.ranged.bulletSpeed, life: rng / RAID.ranged.bulletSpeed + 0.1 });
      } else damage(tg, noAmmo ? Math.max(2, W.atk * RAID.noAmmoMult) : W.atk, noAmmo ? 0 : W.armorPierce, W.critRate, W.stunRate, W.fire, W.bleed);
    };

    const useItem = (id: string) => {
      if (paused || finished || itemCd > 0 || (left[id] ?? 0) <= 0) return;
      const w = getWeapon(id);
      if (w.heal > 0) {
        if (P.hp >= max) return;
        const h = Math.round(max * w.heal); P.hp = Math.min(max, P.hp + h); itemCd = RAID.bandageCd; text(P.x, P.y - 0.8, `+${h}`, '#6fe27a'); playSfx('pickup');
      } else {
        const tg = nearest(8), cx = tg ? tg.x : P.x + Math.cos(P.face) * 3, cy = tg ? tg.y : P.y + Math.sin(P.face) * 3;
        itemCd = RAID.grenade.cd; text(cx, cy, '', '#ff9a3a', 1); playSfx('boom');
        for (const z of zs) if (z.on && z.dead <= 0 && Math.hypot(z.x - cx, z.y - cy) < RAID.grenade.radius) damage(z, w.atk, 1, 0, w.stunRate, w.fire, 0);
      }
      left[id]!--; used[id] = (used[id] ?? 0) + 1;
    };
    ctl.current.use = useItem;
    ctl.current.choose = (c) => {
      if (c === 'stay') { paused = false; setChoice(null); return; }
      banked = { ...banked }; for (const [k, v] of Object.entries(carried)) add(banked, k as keyof Resources, v ?? 0); carried = {};
      setChoice(null);
      if (c === 'leave') return finish('leave');
      if (room >= def.rooms.length - 1) return finish('boss');
      paused = false; loadRoom(room + 1);
    };

    // ---- cập nhật ----
    const step = (dt: number) => {
      t += dt; itemCd -= dt; P.cd -= dt; P.swing -= dt; P.hurt -= dt;
      let mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      let my = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
      if (joy.on) { mx = joy.vx; my = joy.vy; }
      const m = Math.hypot(mx, my); P.moving = m > 0.05;
      if (P.moving) { const k = Math.min(1, m) / m * RAID.playerSpeed * (1 + cb.move) * dt; moveBy(P, mx * k, my * k, RAID.playerRadius); P.ph += dt * 10; if (!nearest(9)) P.face = Math.atan2(my, mx); }
      if (P.cd <= 0) fire(); // tự nhắm mục tiêu gần nhất trong tầm

      // zombie
      spawnT -= dt;
      const alive = zs.filter((z) => z.on).length;
      if (queue > 0 && alive < RAID.maxAlive && spawnT <= 0) { spawn(); queue--; spawnT = RAID.zombie.spawnGap; }
      for (const z of zs) {
        if (!z.on) continue;
        z.ph += dt * z.spd * 3;
        if (z.dead > 0) { z.dead -= dt; if (z.dead <= 0) z.on = false; continue; }
        if (z.dot > 0) { z.dot -= dt; z.hp -= z.dps * dt; if (z.hp <= 0) { z.dead = 0.4; kills++; playSfx('mDie'); continue; } }
        z.hit -= dt; z.cd -= dt;
        if (Math.abs(z.kx) + Math.abs(z.ky) > 0.05) { moveBy(z, z.kx * dt, z.ky * dt, z.r * 0.8); z.kx *= 0.85; z.ky *= 0.85; }
        if (z.stun > 0) { z.stun -= dt; continue; }
        const dx = P.x - z.x, dy = P.y - z.y, d = Math.hypot(dx, dy) || 1;
        if (d > RAID.zombie.reach * (z.r / 0.4)) { const k = z.spd * dt / d; moveBy(z, dx * k, dy * k, z.r * 0.8); }
        else if (z.cd <= 0) {
          z.cd = RAID.zombie.contactCd;
          if (chance(rnd, cb.dodge)) text(P.x, P.y - 0.8, 'Né!', '#8fd'); else {
            const h = Math.max(1, Math.round(z.dmg * (1 - cb.def))); P.hp -= h; P.hurt = 0.2; gotHit = true; text(P.x, P.y - 0.8, `-${h}`, '#ff6a5a'); playSfx('hurt');
          }
        }
        for (const o of zs) if (o !== z && o.on && o.dead <= 0) { const ex = z.x - o.x, ey = z.y - o.y, e = Math.hypot(ex, ey); if (e > 0 && e < 0.6) { z.x += (ex / e) * 0.6 * dt * 3; z.y += (ey / e) * 0.6 * dt * 3; } }
      }
      for (const b of bs_) {
        if (!b.on) continue;
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || blocked(b.x, b.y, 0.05)) { b.on = false; continue; }
        const z = zs.find((q) => q.on && q.dead <= 0 && Math.hypot(q.x - b.x, q.y - b.y) < q.r + 0.15);
        if (z) { b.on = false; damage(z, W.atk, W.armorPierce, W.critRate, W.stunRate, W.fire, W.bleed); }
      }
      for (const f of fs) if (f.on) { f.life -= dt; f.y += f.vy * dt; if (f.life <= 0) f.on = false; }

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
          text(c.x, c.y - 0.6, got.join(' '), '#ffe9a0');
        }
      });
      // điểm thoát: đứng đủ lâu để cất đồ
      const onExit = Math.hypot(lay.exit.x - P.x, lay.exit.y - P.y) < 1.3;
      if (!onExit) exitLatch = false;
      if (onExit && !exitLatch) { exitT += dt / RAID.exitSec; prompt = Object.keys(carried).length ? 'Đang cất đồ…' : 'Điểm thoát…'; if (exitT >= 1) { exitT = 0; exitLatch = true; paused = true; setChoice(room >= def.rooms.length - 1 ? 'boss' : 'room'); playSfx('confirm'); } }
      else exitT = Math.max(0, exitT - dt * 2);
      if (!prompt && queue + zs.filter((z) => z.on).length === 0) prompt = 'Phòng sạch! Lục tủ rồi tới điểm thoát 🟢';

      if (P.hp <= 0) finish('dead');
      hudT -= dt;
      if (hudT <= 0) {
        hudT = 0.12;
        setHud({ hp: Math.max(0, Math.round(P.hp)), max, room, left: queue + zs.filter((z) => z.on && z.dead <= 0).length, carried: resourceLine(carried), banked: resourceLine(banked), prompt, items: items.map((id) => ({ id, n: left[id] ?? 0 })) });
      }
    };

    // ---- vẽ ----
    const fill = (c: string) => { ctx.fillStyle = c; };
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cw, ch);
      fill('#0c110c'); ctx.fillRect(0, 0, cw, ch);
      ctx.translate(ox, oy);
      fill('#2a2f28'); ctx.fillRect(0, 0, lay.cols * s, lay.rows * s);
      ctx.strokeStyle = 'rgba(255,255,255,.04)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 1; x < lay.cols; x++) { ctx.moveTo(x * s, 0); ctx.lineTo(x * s, lay.rows * s); }
      for (let y = 1; y < lay.rows; y++) { ctx.moveTo(0, y * s); ctx.lineTo(lay.cols * s, y * s); }
      ctx.stroke();
      ctx.strokeStyle = '#6b6f66'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, lay.cols * s, lay.rows * s);
      // điểm thoát
      const ex = lay.exit.x * s, ey = lay.exit.y * s, pulse = 0.5 + 0.5 * Math.sin(t * 4);
      fill(`rgba(80,220,110,${0.18 + pulse * 0.15})`); ctx.beginPath(); ctx.arc(ex, ey, s * 1.2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#5adb74'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ex, ey, s * 1.2, -Math.PI / 2, -Math.PI / 2 + exitT * 6.283); ctx.stroke();
      ctx.font = `${s * 0.8}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('🚪', ex, ey);
      for (const q of lay.solids) { fill('#4a4033'); ctx.fillRect(q.x * s, q.y * s, q.w * s, q.h * s); fill('#6a5a45'); ctx.fillRect(q.x * s, q.y * s, q.w * s, s * 0.22); }
      lay.containers.forEach((c, i) => {
        const cx = c.x * s, cy = c.y * s;
        fill(opened[i] ? '#3a3a36' : '#7a5d2f'); ctx.fillRect(cx - s * 0.45, cy - s * 0.35, s * 0.9, s * 0.7);
        ctx.font = `${s * 0.6}px sans-serif`; ctx.globalAlpha = opened[i] ? 0.35 : 1; ctx.fillText(def.containers[c.kind].icon, cx, cy); ctx.globalAlpha = 1;
        if (!opened[i] && prog[i]! > 0.01) { fill('#000a'); ctx.fillRect(cx - s * 0.5, cy - s * 0.65, s, s * 0.14); fill('#ffd24a'); ctx.fillRect(cx - s * 0.5, cy - s * 0.65, s * prog[i]!, s * 0.14); }
      });
      // zombie (sắp theo y), người chơi
      const list = zs.filter((z) => z.on).sort((a, b) => a.y - b.y);
      for (const z of list) drawZ(z);
      drawP();
      ctx.fillStyle = '#ffe28a';
      for (const b of bs_) if (b.on) { ctx.beginPath(); ctx.arc(b.x * s, b.y * s, s * 0.09, 0, 7); ctx.fill(); }
      ctx.font = `bold ${s * 0.5}px sans-serif`;
      for (const f of fs) if (f.on) {
        if (f.ring) { ctx.strokeStyle = f.col; ctx.lineWidth = 3; ctx.globalAlpha = f.life / 0.35; ctx.beginPath(); ctx.arc(f.x * s, f.y * s, s * RAID.grenade.radius * (1 - f.life / 0.35 * 0.6), 0, 7); ctx.stroke(); ctx.globalAlpha = 1; continue; }
        ctx.globalAlpha = Math.min(1, f.life * 2); ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(f.text, f.x * s, f.y * s); fill(f.col); ctx.fillText(f.text, f.x * s, f.y * s); ctx.globalAlpha = 1;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (joy.on) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, 52 * dpr, 0, 7); ctx.stroke(); fill('rgba(255,255,255,.3)'); ctx.beginPath(); ctx.arc(joy.kx, joy.ky, 22 * dpr, 0, 7); ctx.fill(); }
    };

    const drawZ = (z: Z) => {
      const x = z.x * s, y = z.y * s, r = z.r * s, a = Math.atan2(P.y - z.y, P.x - z.x);
      const skin = SKIN[Math.floor(z.maxHp * 7) & 3]!, cl = CLOTH[(Math.floor(z.y * 5) + (z.elite ? 1 : 0)) & 3]!;
      ctx.save(); ctx.translate(x, y);
      ctx.globalAlpha = z.dead > 0 ? Math.max(0, z.dead / 0.4) : 1;
      fill('rgba(0,0,0,.35)'); ctx.beginPath(); ctx.ellipse(0, r * 0.3, r * 1.1, r * 0.55, 0, 0, 7); ctx.fill();
      ctx.rotate(a);
      // chân (nhìn từ trên: hai bàn chân luân phiên)
      if (z.legs !== 'crawl') { const sw = Math.sin(z.ph * 2) * r * (z.legs === 'sprint' ? 0.8 : 0.45); fill('#2b2f35'); ctx.beginPath(); ctx.arc(sw, -r * 0.45, r * 0.22, 0, 7); ctx.arc(-sw, r * 0.45, r * 0.22, 0, 7); ctx.fill(); }
      else { fill('#2b2f35'); ctx.fillRect(-r * 1.1, -r * 0.2, r * 0.8, r * 0.4); }
      // tay vươn tới
      ctx.strokeStyle = skin; ctx.lineWidth = r * 0.28; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, -r * 0.5); ctx.lineTo(r * 1.1, -r * 0.35); ctx.moveTo(0, r * 0.5); ctx.lineTo(r * 1.1, r * 0.35); ctx.stroke();
      // thân
      fill(z.hit > 0 ? '#fff' : cl); ctx.beginPath(); ctx.ellipse(0, 0, r * (z.body === 'fat' ? 0.95 : z.body === 'thin' ? 0.6 : 0.78), r * (z.body === 'fat' ? 0.95 : z.body === 'thin' ? 0.6 : 0.78), 0, 0, 7); ctx.fill();
      // đầu
      const hr = r * (z.head === 'big' ? 0.62 : 0.46);
      fill(z.hit > 0 ? '#fff' : skin); ctx.beginPath(); ctx.arc(r * 0.3, 0, hr, 0, 7); ctx.fill();
      if (z.head === 'helmet') { fill('#6a7480'); ctx.beginPath(); ctx.arc(r * 0.26, 0, hr * 1.02, Math.PI * 0.55, Math.PI * 1.45); ctx.fill(); }
      if (z.elite) { ctx.strokeStyle = '#ff4a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, 7); ctx.stroke(); }
      if (z.dot > 0) { fill('rgba(255,120,30,.55)'); ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, 7); ctx.fill(); }
      ctx.restore();
      if (z.dead <= 0 && z.hp < z.maxHp) { fill('#000a'); ctx.fillRect(x - r, y - r * 1.5, r * 2, 4); fill('#d9534a'); ctx.fillRect(x - r, y - r * 1.5, r * 2 * Math.max(0, z.hp / z.maxHp), 4); }
    };

    const drawP = () => {
      const x = P.x * s, y = P.y * s, r = RAID.playerRadius * s * 1.15;
      if (fx) { fill(`rgba(${fx.aura},${0.18 + 0.08 * Math.sin(t * 3)})`); ctx.beginPath(); ctx.arc(x, y, r * 2, 0, 7); ctx.fill(); }
      ctx.save(); ctx.translate(x, y);
      fill('rgba(0,0,0,.35)'); ctx.beginPath(); ctx.ellipse(0, r * 0.3, r * 1.1, r * 0.55, 0, 0, 7); ctx.fill();
      ctx.rotate(P.face);
      const sw = P.moving ? Math.sin(P.ph) * r * 0.5 : 0; fill(pal.legs); ctx.beginPath(); ctx.arc(sw, -r * 0.5, r * 0.25, 0, 7); ctx.arc(-sw, r * 0.5, r * 0.25, 0, 7); ctx.fill();
      // vũ khí: chém thì vung, bắn thì giơ thẳng
      const ext = P.swing > 0 ? 1.7 : 1.1;
      ctx.strokeStyle = pal.skin; ctx.lineWidth = r * 0.3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, r * 0.4); ctx.lineTo(r * 1.0, r * 0.3); ctx.stroke();
      ctx.strokeStyle = ranged ? '#222' : '#cfd6dc'; ctx.lineWidth = r * (ranged ? 0.3 : 0.2); ctx.beginPath(); ctx.moveTo(r * 0.7, r * 0.2); ctx.lineTo(r * ext * (ranged ? 1.5 : 1.3), P.swing > 0 && !ranged ? -r * 0.5 : r * 0.2); ctx.stroke();
      fill(P.hurt > 0 ? '#ff8a7a' : pal.body); ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, 7); ctx.fill();
      fill(pal.accent); ctx.fillRect(-r * 0.2, -r * 0.85, r * 0.3, r * 1.7);
      fill(pal.skin); ctx.beginPath(); ctx.arc(r * 0.15, 0, r * 0.5, 0, 7); ctx.fill();
      fill(pal.hair); ctx.beginPath(); ctx.arc(0, 0, r * 0.5, Math.PI * 0.5, Math.PI * 1.5); ctx.fill();
      ctx.restore();
    };

    // ---- khung hình, kích thước, nhập liệu ----
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, document.documentElement.dataset.gfx === 'low' ? 1 : RAID.dprMax);
      const bw = canvas.clientWidth, bh = canvas.clientHeight;
      cw = canvas.width = Math.max(1, Math.round(bw * dpr)); ch = canvas.height = Math.max(1, Math.round(bh * dpr));
      const top = 54 * dpr; s = Math.floor(Math.min(cw / lay.cols, (ch - top - 8 * dpr) / lay.rows));
      ox = Math.round((cw - lay.cols * s) / 2); oy = Math.round(top + (ch - top - lay.rows * s) / 2);
    };
    loadRoom(0); resize();
    const ro = new ResizeObserver(() => { const r = lay; if (r) resize(); }); ro.observe(canvas);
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
      setMusicContext('map');
    };
  }, [loc, items, act]);

  const side = set.leftHand ? { left: 10 } : { right: 10 };
  return (
    <div className="raid-scene">
      <canvas ref={cv} style={{ width: '100%', height: '100%', display: 'block', touchAction: 'none' }} />
      {hud && (
        <>
          <div className="raid-hud">
            <div style={{ flex: 1 }}>
              <div className="raid-bar"><i style={{ width: `${(hud.hp / hud.max) * 100}%` }} /><span>❤️ {hud.hp}/{hud.max}</span></div>
              <div className="small">🧟 {hud.left} · {RAIDS[loc]!.rooms[hud.room]!.name} ({hud.room + 1}/{RAIDS[loc]!.rooms.length})</div>
            </div>
            <div className="small" style={{ textAlign: 'right' }}>🎒 {hud.carried || '—'}<br />✅ {hud.banked || '—'}</div>
          </div>
          {hud.prompt && <div className="raid-prompt">{hud.prompt}</div>}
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
            <h3>🟢 Đã cất đồ an toàn</h3>
            <p className="small">{choice === 'boss' ? 'Cánh cửa cuối dẫn tới Trùm. Trùm giao tranh tự động theo luật lượt.' : 'Bạn có thể đi tiếp sang phòng sau hoặc rời công trình.'}</p>
            <button className="btn primary block" onClick={() => ctl.current.choose('next')}>{choice === 'boss' ? '👹 Đối đầu Trùm' : '➡️ Phòng tiếp theo'}</button>
            <button className="btn block" style={{ marginTop: 6 }} onClick={() => ctl.current.choose('leave')}>🎒 Rời đi với đồ đã cất</button>
            <button className="btn ghost block" style={{ marginTop: 6 }} onClick={() => ctl.current.choose('stay')}>Ở lại phòng</button>
          </div>
        </div>
      )}
      {over && (
        <div className="overlay" style={{ position: 'absolute' }}>
          <div className="modal">
            <h3>{over.dead ? '💀 Bạn đã gục ngã' : '🏆 Rút lui an toàn'}</h3>
            <p>Hạ <b>{over.r.kills}</b> zombie.</p>
            <p>{over.dead ? `Giữ lại: ${resourceLine(over.r.banked) || '—'}` : `Thu được: ${resourceLine(over.r.banked) || '—'}`}</p>
            {over.dead && <p className="muted small">Mất {Math.round(RAID.deathLossPct * 100)}% đồ đang cầm chưa cất.</p>}
            <p className="muted small">Thưởng đã vào Túi đồ, kinh nghiệm & nhiệm vụ được tính.</p>
            <button className="btn primary block" onClick={onEnd}>Về bản đồ</button>
          </div>
        </div>
      )}
    </div>
  );
}

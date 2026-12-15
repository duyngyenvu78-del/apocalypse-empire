import { useEffect, useMemo, useRef, useState } from 'react';
import { seededRng } from '@/core/rng';
import { playSfx, rateOf, roarOf, setMusicContext, weaponSfx } from '@/audio/audio';
import type { WorldReport } from '@/core/types';
import { characterOf } from '@/data/cosmetics';
import { getOutfit, lookOf } from '@/data/characters';
import { RESOURCES } from '@/data/resources';
import { type Prop, SCENE_COLS as C, SCENE_LAYOUTS, SCENE_ROWS as R } from '@/data/poiLayouts';
import { getWeapon } from '@/data/weapons';
import { combatOf, outfitOf } from '@/systems/gear';
import { POI_KIND, type Poi } from '@/data/worldMap';
import type { Friend } from '@/services/remote/types';
import { showRewardedAd } from '@/services';
import { useActions, useGame, useGameStore } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { BALANCE } from '@/core/balance';
import { drawMonster, type Species } from './monsterArt';
import { bakeDecor, drawAmbience, drawBoom, drawDrum } from './poiScenery';

interface Item { icon: string; text: string; res?: string; n?: number; gold?: number }
interface Spot { prop: Prop; items: Item[]; done: boolean; wave: number }
interface Fighter {
  name: string; pal: ReturnType<typeof characterOf>; me: boolean; idx: number;
  x: number; y: number; vx: number; vy: number; kx: number; ky: number;
  aim: number; atk: number; moving: boolean; dirX: number; dirY: number;
}
type MonKind = 'norm' | 'fast' | 'tank' | 'boss' | 'spit' | 'riot';
interface Mon { sp: Species; seed: number; face: 1 | -1; atkA: number; charge: number; shot: number; mv: boolean; kind: MonKind; max: number; spd: number; dmg: number; size: number; x: number; y: number; hp: number; path: [number, number][]; repath: number; dead: number; hit: number; kx: number; ky: number; atkcd: number }
interface Pop { x: number; y: number; text: string; color: string; t: number; big?: boolean }
interface Drum { x: number; y: number; hp: number; wob: number; gone: boolean; fuse: number }
interface Acid { x: number; y: number; vx: number; vy: number; life: number; dmg: number }
interface Fx { c?: string; k: 'slash' | 'tracer' | 'spark' | 'boom' | 'puff'; x: number; y: number; x2: number; y2: number; a: number; t: number; life: number }
type WType = 'knife' | 'club' | 'sword' | 'gun';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const COOLDOWN: Record<WType, number> = { knife: 0.26, club: 0.5, sword: 0.4, gun: 0.3 };
const MON_BASE: Record<MonKind, { hits: number; spd: number; dmg: number; size: number }> = BALANCE.poi.monsters;
const BOSS_NAME = 'Dị Nhân Đột Biến';
const MAX_HP = 100;
const POWER_REF_ATK = 10; // ATK tham chiếu: đúng bằng thì sát thương trong cảnh = 1 đòn gốc
const PACKS = ['#5a6b3a', '#7a4a2a', '#3a5a7a', '#6a3a5a'];

/** Cảnh "Bên trong địa điểm": tự điều khiển nhân vật (WASD / chuột / cảm ứng), chiến đấu bằng tay, rồi lục đồ ở kệ/tủ. */
export function PoiScene({ poi, report, squad, onLeave }: { poi: Poi; report: WorldReport; squad: Friend[]; onLeave: () => void }) {
  const day = useGame((g) => g.day);
  const profile = useGame((g) => g.profile);
  const charId = useGame((g) => g.equippedCharacter);
  const outfitId = useGame((g) => g.equippedOutfit);
  const full = useGame((g) => g);
  const cb = combatOf(full), weapon = cb.weapon;
  const outfit = outfitOf(full);
  const toast = useUiStore((s) => s.toast);
  const { forfeitLoot } = useActions();
  const layout = SCENE_LAYOUTS[poi.kind];
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'fight' | 'loot'>('fight');
  const [left, setLeft] = useState(0);
  const total = poi.level <= 1 ? 3 : poi.level <= 3 ? 4 : 5;
  const [wave, setWave] = useState(1);
  const [alive, setAlive] = useState(0);
  const [hp, setHp] = useState(MAX_HP);
  const [dead, setDead] = useState(false);
  const [banner, setBanner] = useState('');
  const [adBusy, setAdBusy] = useState(false);
  const [healUses, setHealUses] = useState(0);
  const [reviveUsed, setReviveUsed] = useState(false);
  const [carried, setCarried] = useState<Item[]>([]);
  const api = useRef<{ collect: (i: number | 'all') => void; heal: (f: number) => void; revive: (f: number) => void; freeze: (b: boolean) => void }>({ collect: () => {}, heal: () => {}, revive: () => {}, freeze: () => {} });
  const inp = useRef({ fire: false });
  const coarse = useMemo(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches, []);
  const wRef = useRef(weapon);
  wRef.current = weapon;
  const cbRef = useRef(cb), outRef = useRef(outfit);
  cbRef.current = cb; outRef.current = outfit;

  const spots = useMemo<Spot[]>(() => {
    const items: Item[] = Object.entries(report.loot).map(([id, n]) => ({ icon: RESOURCES[id as keyof typeof RESOURCES].icon, text: `+${n} ${RESOURCES[id as keyof typeof RESOURCES].name}`, res: id, n: n as number }));
    if (report.gold > 0) items.push({ icon: '🪙', text: `+${report.gold} Xu`, gold: report.gold });
    for (const id of report.weapons) items.push({ icon: getWeapon(id).icon, text: getWeapon(id).name });
    let h = 11;
    for (const ch of poi.id) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
    const rng = seededRng(h);
    const props = layout.props.filter((p) => p.loot).map((p) => ({ p, k: rng() })).sort((a, b) => a.k - b.k).map((o) => o.p);
    const out: Spot[] = props.slice(0, Math.min(items.length, props.length)).map((prop, i) => ({ prop, items: [], done: false, wave: i % total }));
    items.forEach((it, i) => out[i % Math.max(1, out.length)]?.items.push(it));
    return out;
  }, [poi.id, report, layout, total]);
  const spotsRef = useRef(spots);
  spotsRef.current = spots;
  useEffect(() => setLeft(spots.filter((s) => !s.done).length), [spots]);

  useEffect(() => {
    const canvas = cv.current!, wrap = box.current!, ctx = canvas.getContext('2d')!;
    const rng = seededRng(poi.id.length * 977 + report.fights * 31 + day);
    const kind = poi.kind;
    // Lưới vật cản: tường viền trên/trái/phải + nội thất.
    const blocked = new Array<boolean>(C * R).fill(false);
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) if (x === 0 || x === C - 1 || y === 0) blocked[y * C + x] = true;
    for (const p of layout.props) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) blocked[y * C + x] = true;
    for (const [dx0, dy0] of layout.drums ?? []) blocked[dy0 * C + dx0] = true;
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < C && y < R && !blocked[y * C + x];
    const bfs = (sx: number, sy: number, goal: (x: number, y: number) => boolean): [number, number][] => {
      const prev = new Map<number, number>([[sy * C + sx, -1]]), q = [sy * C + sx];
      for (let i = 0; i < q.length; i++) {
        const cur = q[i]!, cx = cur % C, cy = Math.floor(cur / C);
        if (goal(cx, cy)) {
          const path: [number, number][] = [];
          for (let k = cur; k !== -1 && k !== sy * C + sx; k = prev.get(k)!) path.push([(k % C) + 0.5, Math.floor(k / C) + 0.5]);
          return path.reverse();
        }
        for (const [dx, dy] of DIRS) {
          const nx = cx + dx, ny = cy + dy, k = ny * C + nx;
          if (free(nx, ny) && !prev.has(k)) { prev.set(k, cur); q.push(k); }
        }
      }
      return [];
    };
    const tile = (v: number, max: number) => Math.max(0, Math.min(max - 1, Math.floor(v)));

    // ---------- Va chạm trượt dọc tường (hình tròn vs ô vuông) ----------
    const hitsWall = (x: number, y: number, r: number) => {
      for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        if (free(tx, ty)) continue;
        const cx = Math.max(tx, Math.min(x, tx + 1)), cy = Math.max(ty, Math.min(y, ty + 1));
        if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return true;
      }
      return false;
    };
    const slide = (e: { x: number; y: number }, dx: number, dy: number, r: number) => {
      const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.15));
      for (let i = 0; i < n; i++) {
        const sx = dx / n, sy = dy / n;
        if (sx && !hitsWall(e.x + sx, e.y, r)) e.x += sx;
        if (sy && !hitsWall(e.x, e.y + sy, r)) e.y += sy;
      }
    };

    // ---------- Âm thanh: dùng module audio chung (âm của mình to hơn đồng đội) ----------
    setMusicContext('battle', 'over');
    playSfx('battle');
    // Đội hình: bạn + đồng đội xuất hiện ở cửa.
    const doorX = 5.5;
    const mk = (name: string, charId: string | undefined, me: boolean, idx: number, x: number, y: number): Fighter =>
      ({ name, pal: me ? lookOf(charId ?? '', outfitId) : characterOf(charId ?? ''), me, idx, x, y, vx: 0, vy: 0, kx: 0, ky: 0, aim: -Math.PI / 2, atk: -9, moving: false, dirX: 0, dirY: -1 });
    // Bộ đồ Sử thi (thuần thẩm mỹ): hạt hào quang/dấu chân/hạ gục.
    const ofx = getOutfit(outfitId)?.fx ?? null;
    let trailT = 0;
    const puff = (x: number, y: number, rgb: string, n: number, sp: number) => {
      for (let i = 0; i < n; i++) fx.push({ k: 'puff', c: rgb, x, y, x2: sp * (0.4 + Math.random() * 0.6), y2: 0, a: Math.random() * 6.3, t: 0, life: 0.45 + Math.random() * 0.3 });
    };
    const fighters: Fighter[] = [
      mk(profile.name, charId, true, 0, doorX, 14.6),
      ...squad.map((m, i) => mk(m.name, m.characterId, false, i + 1, doorX + (i % 2 ? 1 : -1) * (1 + Math.floor(i / 2)) * 0.8, 14.9)),
    ];
    // Quái: đặt ở các ô đi tới được ở nửa trên.
    const reach = new Set<number>();
    { const q = [14 * C + 5]; reach.add(q[0]!); for (let i = 0; i < q.length; i++) { const k = q[i]!; for (const [dx, dy] of DIRS) { const nx = (k % C) + dx, ny = Math.floor(k / C) + dy; if (free(nx, ny) && !reach.has(ny * C + nx)) { reach.add(ny * C + nx); q.push(ny * C + nx); } } } }
    const cand = [...reach].filter((k) => Math.floor(k / C) <= 9);
    const mons: Mon[] = [];
    let cleared = 0, waveIdx = 0, nextAt = 0.6, hpNow = MAX_HP, invul = 0, frozen = false, isDead = false;
    const squadMul = Math.max(0.45, 1 - 0.14 * squad.length);
    const lvl = poi.level - 1;
    const spawnWave = (wi: number) => {
      const last = wi === total - 1;
      let n = wi === 0 ? 4 + Math.floor(rng() * 2) : 6 + Math.floor(rng() * 4);
      if (last) n = Math.max(5, n - 2);
      const kinds: MonKind[] = [];
      for (let i = 0; i < n; i++) {
        const q = rng();
        kinds.push(wi === 0 ? 'norm' : q < 0.25 ? 'fast' : q < 0.4 ? 'spit' : q < 0.55 ? 'riot' : q < 0.72 ? 'tank' : 'norm');
      }
      if (last) { kinds.push('boss'); setMusicContext('boss', 'over'); playSfx('bossWarn'); window.setTimeout(() => playSfx('rBoss'), 500); }
      const me = fighters[0]!;
      const far = cand.filter((k) => Math.hypot((k % C) + 0.5 - me.x, Math.floor(k / C) + 0.5 - me.y) > 4.5);
      const pool = far.length ? far : cand;
      const grow = 1 + 0.14 * wi + 0.08 * lvl;
      for (const kind of kinds) {
        const b = MON_BASE[kind], k = pool[Math.floor(rng() * pool.length)] ?? 3 * C + 5;
        const max = Math.max(1, Math.round(b.hits * (1 + 0.15 * wi + 0.1 * lvl) * 10) / 10);
        const sp: Species = kind === 'boss' ? 'boss' : kind === 'fast' ? 'runner' : kind === 'tank' ? 'brute' : kind === 'spit' ? 'spitter' : kind === 'riot' ? 'riot' : rng() < BALANCE.poi.crawlerChance ? 'crawler' : 'walker';
        mons.push({ sp, seed: Math.floor(rng() * 1000), face: 1, atkA: 0, charge: 0, shot: 1 + rng(), mv: false, kind, max, hp: max, spd: b.spd * (1 + 0.05 * wi), dmg: b.dmg * grow, size: b.size, x: (k % C) + 0.5, y: Math.floor(k / C) + 0.5, path: [], repath: rng(), dead: 0, hit: 0, kx: 0, ky: 0, atkcd: 0.8 + rng() });
      }
      [...new Set(mons.slice(-kinds.length).map((m) => m.sp))].filter((sp) => sp !== 'boss').forEach((sp, i) => window.setTimeout(() => playSfx(roarOf(sp)), 250 + i * 350));
      setWave(wi + 1); setAlive(kinds.length);
      setBanner(last ? `⚠️ Ải ${wi + 1}/${total} — MINI-BOSS xuất hiện!` : `Ải ${wi + 1}/${total} — ${kinds.length} quái`);
      window.setTimeout(() => setBanner(''), 2000);
    };
    const lootable = (sp: Spot) => sp.wave < cleared;
    const syncCarried = () => setCarried(spotsRef.current.filter((x) => x.done).flatMap((x) => x.items));
    const pops: Pop[] = [];
    const drums: Drum[] = (layout.drums ?? []).map(([x, y]) => ({ x: x + 0.5, y: y + 0.5, hp: BALANCE.poi.drum.hits, wob: 0, gone: false, fuse: 0 }));
    const acids: Acid[] = [];
    const scorches: { x: number; y: number }[] = [];
    const fx: Fx[] = [];
    const trail: { t: number; x: number; y: number }[] = [];
    let ph: 'fight' | 'loot' = 'fight', time = 0, shake = 0, raf = 0, hidden = false, last = 0, w = 1, h = 1, dpr = 1, floorDirty = true;
    const floor = document.createElement('canvas');

    // ---------- Đầu vào ----------
    const keys = new Set<string>();
    const mouse = { down: false, has: false, x: 0, y: 0, px: 0, py: 0 };
    const joy = { id: -1, active: false, ox: 0, oy: 0, kx: 0, ky: 0, vx: 0, vy: 0 };
    let touchMode = false;
    const JR = 52;

    const fit = () => {
      const r = wrap.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, document.documentElement.dataset.gfx === 'low' ? 1 : 2);
      w = r.width; h = r.height;
      canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      floorDirty = true;
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(wrap);
    const geo = () => { const s = Math.min(w / C, h / R); return { s, ox: (w - s * C) / 2, oy: (h - s * R) / 2 }; };

    const move = (e: { x: number; y: number; path: [number, number][] }, speed: number, dt: number) => {
      const t = e.path[0]; if (!t) return false;
      const dx = t[0] - e.x, dy = t[1] - e.y, d = Math.hypot(dx, dy), st = speed * dt;
      if (d <= st) { e.x = t[0]; e.y = t[1]; e.path.shift(); } else { e.x += (dx / d) * st; e.y += (dy / d) * st; }
      return true;
    };

    const collect = (i: number | 'all') => {
      const sp = spotsRef.current;
      const idxs = i === 'all' ? sp.map((_, k) => k) : [i];
      let n = 0;
      for (const k of idxs) {
        const s = sp[k]; if (!s || s.done || !lootable(s)) continue;
        s.done = true; n++;
        const cx = s.prop.x + s.prop.w / 2, cy = s.prop.y + s.prop.h / 2;
        s.items.forEach((it, j) => pops.push({ x: cx, y: cy - j * 0.55, text: `${it.icon} ${it.text}`, color: '#ffe27a', t: -j * 0.18 }));
      }
      if (n) { setLeft(sp.filter((s) => !s.done).length); syncCarried(); playSfx('pickup'); }
    };
    api.current.collect = (i) => collect(i);
    api.current.freeze = (b) => { frozen = b; };
    api.current.heal = (f) => { hpNow = Math.min(MAX_HP, hpNow + MAX_HP * f); setHp(Math.round(hpNow)); pops.push({ x: fighters[0]!.x, y: fighters[0]!.y - 0.9, text: '❤️ Hồi máu!', color: '#7ff59a', t: 0, big: true }); };
    api.current.revive = (f) => {
      const me = fighters[0]!;
      hpNow = MAX_HP * f; invul = time + 2.5; isDead = false; frozen = false; setHp(Math.round(hpNow)); setDead(false);
      for (const m of mons) { if (m.dead) continue; const d = Math.hypot(m.x - me.x, m.y - me.y) || 1; if (d < 3) { m.kx = ((m.x - me.x) / d) * 9; m.ky = ((m.y - me.y) / d) * 9; } }
      pops.push({ x: me.x, y: me.y - 0.9, text: '✨ Hồi sinh!', color: '#7ff59a', t: 0, big: true });
    };

    const aliveMons = () => mons.filter((m) => m.dead === 0);
    const nearestMon = (x: number, y: number, maxD: number) => {
      let best: Mon | undefined, bd = maxD;
      for (const m of mons) { if (m.dead) continue; const d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = m; } }
      return best;
    };

    // ---------- Gây sát thương lên người chơi từ axit / vụ nổ ----------
    const hurtMe = (raw: number, dx: number, dy: number, kb: number, shk: number) => {
      const me = fighters[0]!;
      if (time < invul || isDead) return;
      me.kx = dx * kb; me.ky = dy * kb;
      if (rng() < cbRef.current.dodge) { invul = time + 0.4; pops.push({ x: me.x, y: me.y - 0.9, text: '💨 Né!', color: '#9fd8ff', t: 0 }); return; }
      const dmg = Math.max(1, Math.round(raw * squadMul * (1 - cbRef.current.def)));
      hpNow = Math.max(0, hpNow - dmg); invul = time + 0.4; setHp(Math.round(hpNow));
      if (document.documentElement.dataset.motion !== 'reduce') shake = Math.max(shake, shk);
      pops.push({ x: me.x, y: me.y - 0.9, text: `❤️ -${dmg}`, color: '#ff6a5a', t: 0, big: dmg >= 18 });
      if (hpNow <= 0) { isDead = true; setDead(true); playSfx('lose'); }
    };
    const drumAt = (tx: number, ty: number) => drums.find((d) => !d.gone && Math.floor(d.x) === tx && Math.floor(d.y) === ty);
    const explode = (d: Drum) => {
      if (d.gone) return;
      const D = BALANCE.poi.drum;
      d.gone = true; blocked[Math.floor(d.y) * C + Math.floor(d.x)] = false;
      scorches.push({ x: d.x, y: d.y });
      fx.push({ k: 'boom', x: d.x, y: d.y, x2: D.radius, y2: 0, a: 0, t: 0, life: 0.6 });
      shake = Math.max(shake, 0.4); playSfx('boom');
      for (const m of mons) {
        if (m.dead) continue;
        const dist = Math.hypot(m.x - d.x, m.y - d.y); if (dist > D.radius) continue;
        const dx = (m.x - d.x) / (dist || 1), dy = (m.y - d.y) / (dist || 1), amt = D.monsterHits * (1 - 0.5 * (dist / D.radius));
        m.hp -= amt; m.hit = 0.3; m.kx = dx * 8; m.ky = dy * 8; m.path = [];
        pops.push({ x: m.x, y: m.y - 0.7, text: `🔥 ${Math.round(amt * 10)}`, color: '#ff9a3a', t: 0, big: true });
        if (m.hp <= 0) { m.dead = 0.001; pops.push({ x: m.x, y: m.y - 0.6, text: '💀', color: '#fff', t: 0 }); }
      }
      setAlive(mons.filter((q) => q.dead === 0).length);
      for (const f of fighters) {
        const dist = Math.hypot(f.x - d.x, f.y - d.y); if (dist > D.radius) continue;
        const dx = (f.x - d.x) / (dist || 1), dy = (f.y - d.y) / (dist || 1);
        if (f.me) hurtMe(D.playerDmg * (1 - 0.5 * (dist / D.radius)), dx, dy, D.allyKnock, 0.3);
        else { f.kx = dx * D.allyKnock; f.ky = dy * D.allyKnock; }
      }
      for (const o of drums) if (!o.gone && o !== d && o.fuse <= 0 && Math.hypot(o.x - d.x, o.y - d.y) < D.radius * 0.85) o.fuse = 0.15 + Math.random() * 0.15;
    };
    const hitDrum = (d: Drum, n: number) => { d.hp -= n; d.wob = 0.25; playSfx('hit'); if (d.hp <= 0) explode(d); };

    // ---------- Chiến đấu ----------
    const hurt = (f: Fighter, m: Mon, power: number, dx: number, dy: number, kb: number) => {
      const wp = wRef.current;
      const crit = f.me ? rng() < Math.max(0.08, wp.critRate) : rng() < 0.06;
      if (f.me) power *= Math.max(0.6, Math.min(3, wp.atk / POWER_REF_ATK));
      const num = Math.max(1, Math.round((f.me ? wp.atk : wp.atk * 0.55) * (0.85 + rng() * 0.3) * (crit ? 2 : 1)));
      const D = BALANCE.poi, wasWhole = m.hp / m.max >= D.riotArmorBreak;
      const armor = m.kind === 'riot' ? (wasWhole ? D.riotArmor : D.riotArmor * 0.5) : 0;
      m.hp -= power * (crit ? 1.7 : 1) * (1 - armor);
      if (m.kind === 'riot' && wasWhole && m.hp / m.max < D.riotArmorBreak && m.hp > 0) pops.push({ x: m.x, y: m.y - 1.0, text: '🛡️ Vỡ giáp!', color: '#9fd8ff', t: 0, big: true });
      const boss = m.kind === 'boss', heavy = m.kind === 'tank';
      m.hit = boss ? 0.08 : 0.2; const kk = boss ? 0.15 : heavy ? 0.5 : 1; m.kx = dx * kb * kk; m.ky = dy * kb * kk; if (!boss) { m.path = []; m.repath = 0.35; }
      pops.push({ x: m.x + (rng() - 0.5) * 0.4, y: m.y - 0.7, text: `${num}`, color: crit ? '#ff9a3a' : '#ffffff', t: 0, big: crit });
      fx.push({ k: 'spark', x: m.x, y: m.y - 0.2, x2: 0, y2: 0, a: 0, t: 0, life: 0.22 });
      if (f.me && ofx) puff(m.x, m.y - 0.3, ofx.hit, 3, 0.5);
      if (f.me || crit) playSfx(crit ? 'crit' : 'mHit', { rate: crit ? 1 : rateOf(m.sp) });
      if (m.hp <= 0 && m.dead === 0) {
        m.dead = 0.001; pops.push({ x: m.x, y: m.y - 0.6, text: '💀', color: '#fff', t: 0 });
        if (f.me && ofx) puff(m.x, m.y - 0.4, ofx.kill, 14, 1.1);
        setAlive(mons.filter((q) => q.dead === 0).length); playSfx('mDie', { rate: rateOf(m.sp) });
        if (m.kind === 'boss') playSfx('rBoss');
      }
    };
    const fire = (f: Fighter, power: number) => {
      const type: WType = f.me ? (wRef.current.type as WType) : 'gun';
      const cd = f.me ? COOLDOWN[type] : 0.85;
      if (time - f.atk < cd) return;
      f.atk = time;
      const dx = Math.cos(f.aim), dy = Math.sin(f.aim);
      if (type === 'gun') {
        let ex = f.x + dx * 7, ey = f.y + dy * 7, tgt: Mon | undefined;
        search: for (let t = 0.5; t <= 7; t += 0.12) {
          const px = f.x + dx * t, py = f.y + dy * t;
          const dr = drumAt(tile(px, C), tile(py, R));
          if (dr) { ex = px; ey = py; hitDrum(dr, 1); break; }
          if (!free(tile(px, C), tile(py, R))) { ex = px; ey = py; break; }
          for (const m of mons) if (!m.dead && Math.hypot(m.x - px, m.y - 0.1 - py) < 0.45) { tgt = m; ex = px; ey = py; break search; }
        }
        fx.push({ k: 'tracer', x: f.x + dx * 0.6, y: f.y - 0.1 + dy * 0.6, x2: ex, y2: ey - 0.05, a: f.aim, t: 0, life: 0.12 });
        playSfx(f.me ? weaponSfx(wRef.current.id) : 'shoot', f.me ? {} : { rate: 1.1 });
        if (tgt) hurt(f, tgt, power, dx, dy, 3.5);
        else fx.push({ k: 'spark', x: ex, y: ey, x2: 0, y2: 0, a: 0, t: 0, life: 0.15 });
      } else {
        const range = type === 'club' ? 1.55 : type === 'sword' ? 1.7 : 1.35;
        fx.push({ k: 'slash', x: f.x, y: f.y - 0.1, x2: range, y2: 0, a: f.aim, t: 0, life: 0.2 });
        playSfx(f.me ? weaponSfx(wRef.current.id) : 'slash');
        let hits = 0;
        for (const m of mons) {
          if (m.dead) continue;
          const d = Math.hypot(m.x - f.x, m.y - f.y);
          if (d > range) continue;
          let da = Math.atan2(m.y - f.y, m.x - f.x) - f.aim; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) < 1.1 || d < 0.7) { hurt(f, m, power * (type === 'club' ? 1.25 : 1), dx, dy, type === 'club' ? 7 : 5); hits++; }
        }
        for (const d of drums) {
          if (d.gone) continue;
          const dd = Math.hypot(d.x - f.x, d.y - f.y); if (dd > range + 0.35) continue;
          let da = Math.atan2(d.y - f.y, d.x - f.x) - f.aim; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) < 1.1 || dd < 0.9) { hitDrum(d, 1); hits++; }
        }
        if (hits) shake = Math.max(shake, 0.08);
      }
    };

    const sampleTrail = (tt: number) => {
      for (let i = trail.length - 1; i >= 0; i--) if (trail[i]!.t <= tt) return trail[i]!;
      return trail[0]!;
    };

    const step = (dt: number) => {
      if (frozen || isDead) return;
      time += dt; shake = Math.max(0, shake - dt);
      if (ph === 'fight') {
        if (waveIdx > 0 && cleared < waveIdx && aliveMons().length === 0) {
          cleared = waveIdx; setLeft(spotsRef.current.filter((x) => !x.done).length);
          if (cleared >= total) { ph = 'loot'; setPhase('loot'); setBanner('✅ Đã dọn sạch! Đồ đã được cất an toàn'); window.setTimeout(() => setBanner(''), 2600); playSfx('win'); }
          else { nextAt = time + 2.4; setBanner(`Ải ${cleared}/${total} xong! Lục kệ sáng rồi chuẩn bị...`); window.setTimeout(() => setBanner(''), 2200); }
        }
        if (waveIdx === cleared && cleared < total && time >= nextAt) { spawnWave(waveIdx); waveIdx++; }
      }
      const me = fighters[0]!;

      // --- Nhân vật chính: điều khiển trực tiếp ---
      let ix = 0, iy = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) iy -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) iy += 1;
      if (joy.active) { ix += joy.vx; iy += joy.vy; }
      const il = Math.hypot(ix, iy);
      if (il > 1) { ix /= il; iy /= il; }
      const SP = 3.7 * (1 + cbRef.current.move);
      me.vx += (ix * SP - me.vx) * Math.min(1, dt * 14); me.vy += (iy * SP - me.vy) * Math.min(1, dt * 14);
      me.kx *= Math.exp(-dt * 8); me.ky *= Math.exp(-dt * 8);
      slide(me, (me.vx + me.kx) * dt, (me.vy + me.ky) * dt, 0.27);
      me.moving = Math.hypot(me.vx, me.vy) > 0.5;
      if (ofx && me.moving && (trailT -= dt) <= 0) { trailT = 0.1; fx.push({ k: 'puff', c: ofx.trail, x: me.x, y: me.y + 0.35, x2: 0.15, y2: 0, a: -Math.PI / 2 + (Math.random() - 0.5), t: 0, life: 0.7 }); }
      if (me.moving) { const l = Math.hypot(me.vx, me.vy); me.dirX = me.vx / l; me.dirY = me.vy / l; }
      if (touchMode) {
        const t = useGameStore.getState().game.settings.autoAim ? nearestMon(me.x, me.y, 7) : null;
        if (t) me.aim = Math.atan2(t.y - me.y, t.x - me.x); else if (me.moving) me.aim = Math.atan2(me.dirY, me.dirX);
      } else if (mouse.has) me.aim = Math.atan2(mouse.y - me.y, mouse.x - me.x);
      else if (me.moving) me.aim = Math.atan2(me.dirY, me.dirX);
      if (mouse.down || keys.has('Space') || inp.current.fire) fire(me, 1);

      trail.push({ t: time, x: me.x, y: me.y });
      while (trail.length > 2 && time - trail[0]!.t > 6) trail.shift();

      // --- Đồng đội: đi theo sau đội hình, bắn yểm trợ ---
      for (const f of fighters) {
        if (f.me) continue;
        f.kx *= Math.exp(-dt * 8); f.ky *= Math.exp(-dt * 8);
        const tp = sampleTrail(time - 0.55 * f.idx), side = (f.idx % 2 ? 1 : -1) * (0.3 + 0.2 * Math.floor(f.idx / 2));
        const tx = tp.x - me.dirY * side, ty = tp.y + me.dirX * side;
        const d = Math.hypot(tx - f.x, ty - f.y), dm = Math.hypot(me.x - f.x, me.y - f.y);
        if (dm > 9) { f.x = me.x; f.y = me.y + 0.6; }
        let sp = 0;
        if (dm > 1.0 && (d > 0.45 || dm > 3.2)) sp = Math.min(4.8, 1.5 + d * 2.4);
        f.moving = sp > 0.3;
        if (d > 0.01) slide(f, (tx - f.x) / d * sp * dt + f.kx * dt, (ty - f.y) / d * sp * dt + f.ky * dt, 0.25);
        if (f.moving) { f.dirX = (tx - f.x) / (d || 1); f.dirY = (ty - f.y) / (d || 1); }
        const tgt = nearestMon(f.x, f.y, 5.5);
        if (tgt) { f.aim = Math.atan2(tgt.y - 0.1 - f.y, tgt.x - f.x); fire(f, 0.55); }
        else f.aim = (f.moving ? Math.atan2(f.dirY, f.dirX) : me.aim);
      }

      // --- Quái: đuổi người gần nhất, cắn khi chạm trán ---
      for (const m of mons) {
        m.hit = Math.max(0, m.hit - dt);
        if (m.dead > 0) { m.dead += dt; continue; }
        m.repath -= dt; m.atkcd -= dt; m.shot -= dt; m.atkA = Math.max(0, m.atkA - dt * 3); m.mv = false;
        m.kx *= Math.exp(-dt * 7); m.ky *= Math.exp(-dt * 7);
        if (Math.abs(m.kx) + Math.abs(m.ky) > 0.2) slide(m, m.kx * dt, m.ky * dt, 0.3);
        let tgt: Fighter | undefined, bd = 99;
        for (const f of fighters) { const d = Math.hypot(f.x - m.x, f.y - m.y); if (d < bd) { bd = d; tgt = f; } }
        if (!tgt) continue;
        const reachD = 0.9 * (m.size > 1 ? 1.25 : 1), SPT = BALANCE.poi.spitter, spit = m.kind === 'spit';
        if (Math.abs(tgt.x - m.x) > 0.12) m.face = tgt.x >= m.x ? 1 : -1;
        if (spit) {
          if (bd < SPT.keep * 0.8 && m.hit <= 0) { slide(m, ((m.x - tgt.x) / (bd || 1)) * m.spd * dt, ((m.y - tgt.y) / (bd || 1)) * m.spd * dt, 0.3); m.mv = true; }
          if (bd <= SPT.range && m.shot <= 0 && m.hit <= 0) {
            m.charge = Math.min(1, m.charge + dt / SPT.windup);
            if (m.charge >= 1) {
              const dx = (tgt.x - m.x) / (bd || 1), dy = (tgt.y - m.y) / (bd || 1);
              acids.push({ x: m.x + dx * 0.4, y: m.y - 0.15, vx: dx * SPT.projSpeed, vy: dy * SPT.projSpeed, life: SPT.life, dmg: m.dmg });
              m.charge = 0; m.shot = SPT.cooldown * (0.8 + rng() * 0.4); m.atkA = 0.6; playSfx('spit');
            }
          } else m.charge = Math.max(0, m.charge - dt * 2);
        }
        if ((m.hit <= 0 || m.kind === 'boss') && bd < 9 && bd > (spit ? SPT.range * 0.85 : reachD)) {
          if (m.repath <= 0 || m.path.length === 0) {
            const tx = tile(tgt.x, C), ty = tile(tgt.y, R);
            m.path = bfs(tile(m.x, C), tile(m.y, R), (x, y) => x === tx && y === ty);
            m.repath = 0.5;
          }
          m.mv = move(m, m.spd * (m.hit > 0 ? 0.4 : 1), dt);
        }
        if (bd <= reachD + 0.1 && m.atkcd <= 0) {
          m.atkcd = m.kind === 'boss' ? 1.3 : m.kind === 'fast' ? 0.85 : 1.1; m.atkA = 1;
          const dx = (tgt.x - m.x) / (bd || 1), dy = (tgt.y - m.y) / (bd || 1);
          if (tgt.me && time < invul) continue;
          tgt.kx = dx * (m.kind === 'boss' ? 8 : 4.5); tgt.ky = dy * (m.kind === 'boss' ? 8 : 4.5); if (tgt.me) playSfx('hurt');
          if (tgt.me) {
            const dmg = Math.max(1, Math.round(m.dmg * squadMul * (1 - cbRef.current.def)));
            if (rng() < cbRef.current.dodge) { invul = time + 0.4; pops.push({ x: tgt.x, y: tgt.y - 0.9, text: '💨 Né!', color: '#9fd8ff', t: 0 }); continue; }
            hpNow = Math.max(0, hpNow - dmg); invul = time + 0.4; setHp(Math.round(hpNow));
            shake = Math.max(shake, m.kind === 'boss' ? 0.3 : 0.12);
            pops.push({ x: tgt.x, y: tgt.y - 0.9, text: `❤️ -${dmg}`, color: '#ff6a5a', t: 0, big: dmg >= 18 });
            if (hpNow <= 0) { isDead = true; setDead(true); playSfx('lose'); }
          }
        }
      }

      // --- Axit của Spitter + thùng phuy nổ ---
      for (let i = acids.length - 1; i >= 0; i--) {
        const a = acids[i]!; a.x += a.vx * dt; a.y += a.vy * dt; a.life -= dt;
        let gone = a.life <= 0 || !free(tile(a.x, C), tile(a.y, R));
        if (!gone) for (const f of fighters) if (Math.hypot(f.x - a.x, f.y + 0.1 - a.y) < 0.5) {
          gone = true; fx.push({ k: 'spark', x: a.x, y: a.y, x2: 0, y2: 0, a: 0, t: 0, life: 0.2 });
          if (f.me) { hurtMe(a.dmg, a.vx / BALANCE.poi.spitter.projSpeed, a.vy / BALANCE.poi.spitter.projSpeed, 3, 0.1); pops.push({ x: f.x, y: f.y - 1.2, text: '☣️ Axit!', color: '#9aff5a', t: 0 }); }
          break;
        }
        if (gone) acids.splice(i, 1);
      }
      for (const d of drums) { d.wob = Math.max(0, d.wob - dt); if (d.fuse > 0 && !d.gone) { d.fuse -= dt; if (d.fuse <= 0) explode(d); } }

      // --- Tách nhau ra: đồng đội/quái không chồng lên nhau ---
      for (let i = 0; i < fighters.length; i++) for (let j = i + 1; j < fighters.length; j++) {
        const a = fighters[i]!, b = fighters[j]!, d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d >= 0.65 || d < 0.001) continue;
        const push = (0.65 - d) / d, wa = a.me ? 0.25 : 0.5, wb = a.me ? 0.75 : 0.5;
        slide(a, -(b.x - a.x) * push * wa, -(b.y - a.y) * push * wa, 0.25); slide(b, (b.x - a.x) * push * wb, (b.y - a.y) * push * wb, 0.25);
      }
      for (const m of mons) {
        if (m.dead) continue;
        for (const f of fighters) {
          const d = Math.hypot(m.x - f.x, m.y - f.y);
          if (d >= 0.6 || d < 0.001) continue;
          const push = (0.6 - d) / d;
          slide(f, -(m.x - f.x) * push * 0.5, -(m.y - f.y) * push * 0.5, 0.25); slide(m, (m.x - f.x) * push * 0.5, (m.y - f.y) * push * 0.5, 0.3);
        }
      }

      // --- Lục đồ: đi sát kệ/tủ phát sáng là tự nhặt ---
      spotsRef.current.forEach((sp, i) => {
        if (sp.done || !lootable(sp)) return;
        const dx = Math.max(sp.prop.x - me.x, 0, me.x - (sp.prop.x + sp.prop.w)), dy = Math.max(sp.prop.y - me.y, 0, me.y - (sp.prop.y + sp.prop.h));
        if (Math.hypot(dx, dy) < 0.8) collect(i);
      });

      for (const p of pops) p.t += dt;
      while (pops.length && pops[0]!.t > 1.4) pops.shift();
      for (const e of fx) e.t += dt;
      for (let i = fx.length - 1; i >= 0; i--) if (fx[i]!.t > fx[i]!.life) fx.splice(i, 1);
    };

    // ---------- Vẽ ----------
    const rect = (x: number, y: number, ww: number, hh: number, fill: string) => { ctx.fillStyle = fill; ctx.fillRect(x, y, ww, hh); };
    const rr = (x: number, y: number, ww: number, hh: number, r: number, fill: string) => {
      ctx.fillStyle = fill; ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, ww, hh, r); else ctx.rect(x, y, ww, hh);
      ctx.fill();
    };
    const ell = (x: number, y: number, rx: number, ry: number, fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); };

    /** Nền: tường + sàn có vân + bóng đổ tường, vẽ một lần vào canvas phụ. */
    const bake = () => {
      floor.width = canvas.width; floor.height = canvas.height;
      const fc = floor.getContext('2d')!;
      fc.setTransform(dpr, 0, 0, dpr, 0, 0);
      const { s, ox, oy } = geo(), fr = seededRng(1234 + poi.id.length);
      const fr2 = (x: number, y: number, ww: number, hh: number, fill: string) => { fc.fillStyle = fill; fc.fillRect(x, y, ww, hh); };
      fr2(0, 0, w, h, '#05070a');
      fr2(ox, oy, C * s, R * s, layout.wall);
      // tường: gạch + mép sáng
      fr2(ox, oy, C * s, s, layout.wallTop); fr2(ox, oy, s, R * s, layout.wallTop); fr2(ox + (C - 1) * s, oy, s, R * s, layout.wallTop);
      fc.strokeStyle = 'rgba(0,0,0,.18)'; fc.lineWidth = 1;
      for (let i = 0; i < C; i++) { fc.beginPath(); fc.moveTo(ox + i * s, oy); fc.lineTo(ox + i * s, oy + s); fc.stroke(); }
      for (let y = 0; y < R; y++) { fc.beginPath(); fc.moveTo(ox, oy + y * s + s * 0.5); fc.lineTo(ox + s, oy + y * s + s * 0.5); fc.moveTo(ox + (C - 1) * s, oy + y * s + s * 0.5); fc.lineTo(ox + C * s, oy + y * s + s * 0.5); fc.stroke(); }
      fr2(ox, oy + s - 3, C * s, 3, 'rgba(0,0,0,.35)');
      // sàn
      const clean = kind === 'hospital';
      for (let y = 1; y < R; y++) for (let x = 1; x < C - 1; x++) {
        const a = (x + y) % 2 === 0, px = ox + x * s, py = oy + y * s;
        if (layout.pattern === 'wood') {
          const off = (y % 2) * 0.5;
          for (let k = 0; k < 2; k++) {
            const bx = px + ((k * 0.5 + off) % 1) * s, bw = s * 0.5;
            fr2(px, py, s, s, layout.floorA);
            fr2(bx, py, Math.min(bw, px + s - bx), s, (x + k + y) % 3 === 0 ? layout.floorB : layout.floorA);
            fc.strokeStyle = 'rgba(60,35,10,.22)'; fc.lineWidth = 1; fc.strokeRect(bx, py, bw, s);
            fc.strokeStyle = 'rgba(60,35,10,.12)';
            for (let g = 0; g < 2; g++) { const gy = py + s * (0.2 + fr() * 0.6); fc.beginPath(); fc.moveTo(bx + 2, gy); fc.lineTo(bx + bw - 2, gy + (fr() - 0.5) * 3); fc.stroke(); }
          }
        } else if (layout.pattern === 'dirt') {
          fr2(px, py, s, s, a ? layout.floorA : layout.floorB);
          for (let k = 0; k < 4; k++) fr2(px + fr() * s, py + fr() * s, 2 + fr() * 3, 2 + fr() * 2, `rgba(0,0,0,${0.08 + fr() * 0.12})`);
        } else {
          fr2(px, py, s, s, a ? layout.floorA : layout.floorB);
          const g = fc.createLinearGradient(px, py, px + s, py + s);
          g.addColorStop(0, clean ? 'rgba(255,255,255,.42)' : 'rgba(255,255,255,.14)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.07)');
          fc.fillStyle = g; fc.fillRect(px, py, s, s);
          fr2(px, py, s, 1.5, clean ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.16)'); fr2(px, py, 1.5, s, clean ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.16)');
          if (!clean && fr() < 0.35) fr2(px + fr() * s * 0.8, py + fr() * s * 0.8, 2, 2, 'rgba(0,0,0,.12)');
        }
      }
      if (clean) { fr2(ox + 5.5 * s - s * 0.12, oy + s, s * 0.24, (R - 1) * s, 'rgba(70,150,210,.3)'); }
      if (layout.decor) { const dr = seededRng(777 + poi.id.length); bakeDecor(fc, layout.decor, s, ox, oy, dr); }
      // bóng đổ của tường lên sàn
      let g = fc.createLinearGradient(0, oy + s, 0, oy + s * 1.7); g.addColorStop(0, 'rgba(0,0,0,.38)'); g.addColorStop(1, 'rgba(0,0,0,0)'); fc.fillStyle = g; fc.fillRect(ox + s, oy + s, (C - 2) * s, s * 0.7);
      g = fc.createLinearGradient(ox + s, 0, ox + s * 1.6, 0); g.addColorStop(0, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); fc.fillStyle = g; fc.fillRect(ox + s, oy + s, s * 0.6, (R - 1) * s);
      g = fc.createLinearGradient(ox + (C - 1) * s, 0, ox + (C - 1.6) * s, 0); g.addColorStop(0, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); fc.fillStyle = g; fc.fillRect(ox + (C - 1.6) * s, oy + s, s * 0.6, (R - 1) * s);
      // thảm cửa
      fr2(ox + 4 * s, oy + (R - 1) * s, 4 * s, s, 'rgba(60,40,20,.5)');
      fr2(ox + 4 * s, oy + (R - 1) * s, 4 * s, 2, 'rgba(255,255,255,.15)');
      fc.font = `${Math.round(s * 0.34)}px system-ui, sans-serif`; fc.textAlign = 'center'; fc.textBaseline = 'middle'; fc.fillStyle = '#fff8';
      fc.fillText('⬇ Cửa ra', ox + 6 * s, oy + (R - 0.5) * s);
      fc.font = `bold ${Math.round(s * 0.5)}px system-ui, sans-serif`; fc.fillStyle = '#ffffffcc';
      fc.fillText(layout.name, ox + (C * s) / 2, oy + s / 2);
      floorDirty = false;
    };

    const drawProp = (p: Prop, s: number, ox: number, oy: number, glow: number) => {
      const x = ox + p.x * s, y = oy + p.y * s, ww = p.w * s, hh = p.h * s, pad = s * 0.06;
      // đổ bóng xuống sàn (lệch phải-dưới)
      const shadow = () => { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.moveTo(x + pad, y + hh); ctx.lineTo(x + ww, y + hh); ctx.lineTo(x + ww + s * 0.16, y + hh + s * 0.14); ctx.lineTo(x + s * 0.18, y + hh + s * 0.14); ctx.closePath(); ctx.fill(); rect(x + ww, y + s * 0.1, s * 0.12, hh, 'rgba(0,0,0,.18)'); };
      const body = (c: string, top: string) => {
        shadow();
        rr(x + pad, y + pad, ww - pad * 2, hh - pad * 2, 3, c);
        rect(x + pad, y + pad, ww - pad * 2, Math.min(hh, s) * 0.26, top);
        rect(x + pad, y + hh - pad - Math.min(hh, s) * 0.1, ww - pad * 2, Math.min(hh, s) * 0.1, 'rgba(0,0,0,.25)');
      };
      switch (p.t) {
        case 'shelf': {
          shadow();
          rr(x + pad, y + pad, ww - pad * 2, hh - pad * 2, 3, '#5a3d24');
          const pal = ['#d94a3a', '#e8c24a', '#4aa3d9', '#6fbf68', '#c76fd9', '#f08a3a', '#eee'];
          const tiers = 2, th = (hh - pad * 2 - 6) / tiers, n = p.w * 3, iw = (ww - pad * 2 - 8) / n;
          for (let t = 0; t < tiers; t++) {
            const ty = y + pad + 3 + t * th;
            rect(x + pad + 3, ty, ww - pad * 2 - 6, th - 2, '#2e2014');
            for (let i = 0; i < n; i++) {
              const sd = p.x * 7 + i * 13 + t * 5 + p.y * 3, col = pal[sd % pal.length]!, ix = x + pad + 4 + i * iw, kd = sd % 4;
              if (kd === 0) { const bh = th * 0.72; rect(ix, ty + th - 3 - bh, iw - 1.5, bh, col); rect(ix, ty + th - 3 - bh, iw - 1.5, 2, 'rgba(255,255,255,.4)'); rect(ix + 1, ty + th - 3 - bh * 0.6, iw - 3.5, bh * 0.22, '#fffa'); }
              else if (kd === 1) { const bh = th * 0.55; rr(ix + 0.5, ty + th - 3 - bh, iw - 2.5, bh, 2, col); rect(ix + 0.5, ty + th - 3 - bh * 0.65, iw - 2.5, bh * 0.28, 'rgba(255,255,255,.55)'); ell(ix + iw / 2 - 0.7, ty + th - 3 - bh, (iw - 2.5) / 2, 1.2, '#c8ccd0'); }
              else if (kd === 2) { const bh = th * 0.8; rect(ix + iw * 0.25, ty + th - 3 - bh, iw * 0.45, bh, col); rect(ix + iw * 0.35, ty + th - 3 - bh - 2, iw * 0.25, 3, '#eee'); }
              else { const bh = th * 0.5; rect(ix, ty + th - 3 - bh, iw - 1.5, bh, col); rect(ix, ty + th - 3 - bh, iw - 1.5, 2, 'rgba(255,255,255,.35)'); }
            }
            rect(x + pad + 2, ty + th - 3, ww - pad * 2 - 4, 3, '#9a6e3e');
          }
          rect(x + pad, y + pad, ww - pad * 2, 2, '#b98a54');
          break;
        }
        case 'freezer': {
          shadow();
          rr(x + pad, y + pad, ww - pad * 2, hh - pad * 2, 4, '#cdd6dc');
          rr(x + pad + 3, y + pad + 3, ww - pad * 2 - 6, hh - pad * 2 - 6, 3, '#6fa9c6');
          const fc = ['#e87a8a', '#7ad07a', '#f0b04a', '#ffffff', '#6ab0f0', '#d4a06a'];
          for (let i = 0; i < p.w; i++) {
            const sx = x + i * s + pad + 4, sw = s - pad * 2 - 4;
            for (let k = 0; k < 4; k++) { const sd = i * 5 + k * 3 + p.x; rr(sx + (k % 2) * sw * 0.45 + 1, y + hh * (0.25 + (k >> 1) * 0.28), sw * 0.42, hh * 0.24, 2, fc[sd % fc.length]!); }
            rect(sx, y + pad + 3, sw, hh - pad * 2 - 6, 'rgba(225,244,255,.5)');
            ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx + sw * 0.2, y + hh * 0.72); ctx.lineTo(sx + sw * 0.55, y + hh * 0.22); ctx.moveTo(sx + sw * 0.5, y + hh * 0.78); ctx.lineTo(sx + sw * 0.8, y + hh * 0.32); ctx.stroke();
            rect(sx + sw + 1, y + pad, 3, hh - pad * 2, '#9fabb4');
            rr(sx + sw * 0.35, y + hh - pad - hh * 0.26, sw * 0.3, hh * 0.1, 2, '#3a4650');
          }
          rect(x + pad, y + hh - pad - hh * 0.12, ww - pad * 2, hh * 0.12, '#3b7ea6');
          rect(x + pad, y + pad, ww - pad * 2, 2, '#fff');
          break;
        }
        case 'fridge': {
          shadow();
          rr(x + pad, y + pad, ww - pad * 2, hh - pad * 2, 3, '#b8c4cb');
          const dr = ['#e0453a', '#3a8fe0', '#4cc46a', '#f0c030'];
          for (let d = 0; d < p.w; d++) {
            const dx = x + d * s + pad + 2, dw = s - pad * 2 - 4;
            rect(dx, y + pad + 2, dw, hh - pad * 2 - 4, '#1b2a36');
            rect(dx, y + pad + 2, dw, 3, '#eaf6ff');
            for (let r = 0; r < 3; r++) {
              const ry = y + pad + 6 + r * ((hh - pad * 2 - 12) / 3);
              for (let k = 0; k < 4; k++) rr(dx + 2 + k * (dw - 4) / 4, ry + 2, (dw - 4) / 4 - 1.5, (hh - pad * 2 - 12) / 3 - 5, 2, dr[(d + r + k) % dr.length]!);
              rect(dx, ry + (hh - pad * 2 - 12) / 3 - 2, dw, 1.5, 'rgba(255,255,255,.3)');
            }
            ctx.fillStyle = 'rgba(200,235,255,.22)'; ctx.beginPath(); ctx.moveTo(dx, y + hh * 0.9); ctx.lineTo(dx + dw * 0.55, y + pad); ctx.lineTo(dx + dw * 0.85, y + pad); ctx.lineTo(dx + dw * 0.3, y + hh * 0.9); ctx.fill();
            rect(dx + dw - 2, y + hh * 0.3, 2, hh * 0.4, '#5a6870');
          }
          break;
        }
        case 'counter': {
          const med = kind === 'hospital';
          body(med ? '#e4edf1' : '#7a5a3a', med ? '#f8fbfc' : '#b08a60');
          rect(x + pad, y + hh - pad - hh * 0.3, ww - pad * 2, hh * 0.3, med ? '#4f8fb3' : '#5a4028');
          if (med) {
            rr(x + ww * 0.18, y + hh * 0.05, s * 0.55, hh * 0.38, 2, '#1c2630'); rect(x + ww * 0.18 + 2, y + hh * 0.05 + 2, s * 0.55 - 4, hh * 0.38 - 5, '#4aa8e8');
            rect(x + ww * 0.62, y + hh * 0.2, s * 0.14, s * 0.05, '#d33'); rect(x + ww * 0.62 + s * 0.045, y + hh * 0.2 - s * 0.045, s * 0.05, s * 0.14, '#d33');
          } else {
            // máy tính tiền: thân + màn hình + phím + ngăn kéo
            rr(x + ww * 0.12, y + hh * 0.06, s * 0.78, hh * 0.46, 2, '#2a2f3a');
            rect(x + ww * 0.12 + 3, y + hh * 0.06 + 2, s * 0.78 - 6, hh * 0.16, '#7bd88f');
            for (let k = 0; k < 6; k++) rect(x + ww * 0.12 + 4 + (k % 3) * s * 0.22, y + hh * 0.3 + (k >> 2) * hh * 0.1, s * 0.15, hh * 0.07, '#9aa4b0');
            rect(x + ww * 0.12, y + hh * 0.52, s * 0.78, 2, '#c0392b');
            rr(x + ww * 0.62, y + hh * 0.12, s * 0.3, hh * 0.2, 2, '#e8c24a');
          }
          break;
        }
        case 'bed': {
          const hz = p.w >= p.h;
          shadow();
          rr(x + pad, y + pad, ww - pad * 2, hh - pad * 2, 4, '#9aa6ae');
          rr(x + pad + 2, y + pad + 2, ww - pad * 2 - 4, hh - pad * 2 - 4, 3, '#f3f6f8');
          const pw = s * 0.42;
          if (hz) {
            rr(x + pad + 4, y + pad + 5, pw, hh - pad * 2 - 10, 5, '#ffffff'); rect(x + pad + 4, y + pad + 5, pw, 2, 'rgba(0,0,0,.08)');
            const bx = x + pad + 4 + pw + 3; rr(bx, y + pad + 3, ww - (bx - x) - pad - 3, hh - pad * 2 - 6, 3, '#4d95c4');
            rect(bx + s * 0.12, y + pad + 3, 2, hh - pad * 2 - 6, 'rgba(255,255,255,.25)'); rect(bx + s * 0.34, y + pad + 3, 2, hh - pad * 2 - 6, 'rgba(0,0,0,.14)');
            rect(bx, y + pad + 3, s * 0.1, hh - pad * 2 - 6, '#e8f2f8');
          } else {
            rr(x + pad + 4, y + pad + 4, ww - pad * 2 - 8, pw, 5, '#ffffff');
            const by = y + pad + 4 + pw + 3; rr(x + pad + 3, by, ww - pad * 2 - 6, hh - (by - y) - pad - 3, 3, '#4d95c4');
            rect(x + pad + 3, by + s * 0.12, ww - pad * 2 - 6, 2, 'rgba(255,255,255,.25)'); rect(x + pad + 3, by + s * 0.34, ww - pad * 2 - 6, 2, 'rgba(0,0,0,.14)');
            rect(x + pad + 3, by, ww - pad * 2 - 6, s * 0.1, '#e8f2f8');
          }
          break;
        }
        case 'partition': {
          ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.fillRect(x + s * 0.4, y + s * 0.12, s * 0.4, hh);
          rr(x + s * 0.3, y, s * 0.4, hh, 2, '#cfe6ee'); rect(x + s * 0.3, y, s * 0.4, hh, 'rgba(255,255,255,.2)');
          rect(x + s * 0.3, y, 2, hh, '#6f93a4'); rect(x + s * 0.7 - 2, y, 2, hh, '#6f93a4');
          for (let i = 0; i < p.h; i++) {
            rect(x + s * 0.3, y + i * s + 2, s * 0.4, 2, '#8fb0be');
            const cx = x + s * 0.5, cy = y + i * s + s * 0.5, a = s * 0.15;
            if (i === Math.floor(p.h / 2) || p.h <= 2) { rect(cx - a * 0.35, cy - a, a * 0.7, a * 2, '#d83a3a'); rect(cx - a, cy - a * 0.35, a * 2, a * 0.7, '#d83a3a'); }
          }
          break;
        }
        case 'cabinet': {
          const med = kind === 'hospital';
          if (med) {
            body('#e8eef0', '#fbfdfd');
            rect(x + pad + 2, y + pad + 3, ww - pad * 2 - 4, hh - pad * 2 - 6, '#8fa6b0');
            const bc = ['#e0453a', '#3a8fe0', '#4cc46a', '#f0c030', '#c76fd9', '#ff9a3a'];
            const tiers = 2, th = (hh - pad * 2 - 8) / tiers, n = Math.max(2, Math.floor(ww / (s * 0.28)));
            for (let t = 0; t < tiers; t++) {
              const ty = y + pad + 4 + t * th;
              rect(x + pad + 3, ty, ww - pad * 2 - 6, th - 1, '#cfdde3');
              for (let k = 0; k < n; k++) {
                const bw = (ww - pad * 2 - 10) / n, bx = x + pad + 5 + k * bw, bh = th * (0.5 + ((k * 7 + t * 3) % 3) * 0.12);
                rr(bx, ty + th - 3 - bh, bw - 2, bh, 2, bc[(k + t * 2 + p.x) % bc.length]!); rect(bx + 1, ty + th - 3 - bh - 2, bw - 4, 3, '#fff'); rect(bx + 1, ty + th - 3 - bh * 0.6, bw - 4, bh * 0.2, 'rgba(255,255,255,.7)');
              }
              rect(x + pad + 3, ty + th - 3, ww - pad * 2 - 6, 2, '#8fa6b0');
            }
            ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.beginPath(); ctx.moveTo(x + pad + 3, y + hh * 0.9); ctx.lineTo(x + ww * 0.4, y + pad + 3); ctx.lineTo(x + ww * 0.55, y + pad + 3); ctx.lineTo(x + pad + 14, y + hh * 0.9); ctx.fill();
            rect(x + ww / 2 - 1, y + pad + 2, 2, hh - pad * 2 - 4, '#6f8792');
          } else {
            body('#a9b5bb', '#d9e2e5'); rect(x + ww / 2 - 1, y + hh * 0.12, 2, hh * 0.76, '#5f6d74');
            for (let k = 0; k < Math.max(3, Math.round(hh / s)); k++) rect(x + ww * 0.2, y + hh * (0.12 + k * 0.26), ww * 0.2, 3, '#7b8b93');
            rect(x + ww * 0.62, y + hh * 0.45, 3, hh * 0.1, '#3a444a');
          }
          break;
        }
        case 'supply': {
          body('#8b6b3a', '#a98650');
          ctx.strokeStyle = '#5a4222'; ctx.lineWidth = 1.5; ctx.strokeRect(x + pad + 3, y + pad + 3, ww - pad * 2 - 6, hh - pad * 2 - 6);
          rr(x + ww * 0.28, y + hh * 0.3, ww * 0.44, hh * 0.45, 3, '#f4f4f4'); rect(x + ww * 0.47, y + hh * 0.34, ww * 0.06, hh * 0.38, '#d33'); rect(x + ww * 0.34, y + hh * 0.5, ww * 0.32, hh * 0.08, '#d33');
          break;
        }
        case 'pump': body('#c8402a', '#e8604a'); rect(x + ww * 0.2, y + hh * 0.3, ww * 0.6, hh * 0.2, '#223'); rect(x + ww * 0.25, y + hh * 0.34, ww * 0.5, hh * 0.1, '#7bd88f'); break;
        case 'barrel': ell(x + ww / 2 + 3, y + hh * 0.92, ww * 0.42, hh * 0.14, 'rgba(0,0,0,.32)'); ctx.fillStyle = '#b0521e'; ctx.beginPath(); ctx.arc(x + ww / 2, y + hh / 2, ww * 0.4, 0, 7); ctx.fill(); ctx.strokeStyle = '#7a3510'; ctx.lineWidth = 2; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(x + ww / 2, y + hh / 2, ww * 0.25, 0, 7); ctx.stroke(); break;
        case 'car': { // xe cháy rụi: khung đen sạm, gỉ cam, kính vỡ, mất bánh
          shadow();
          rr(x + pad, y + pad, ww - pad * 2, hh - pad * 2, 5, '#2a2828');
          rr(x + pad + 2, y + pad + 2, ww - pad * 2 - 4, hh - pad * 2 - 4, 4, '#3a3532');
          rect(x + ww * 0.14, y + hh * 0.28, ww * 0.72, hh * 0.2, '#0c0e10'); rect(x + ww * 0.14, y + hh * 0.62, ww * 0.72, hh * 0.1, '#0c0e10');
          ctx.strokeStyle = 'rgba(200,220,230,.4)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + ww * 0.2, y + hh * 0.3); ctx.lineTo(x + ww * 0.45, y + hh * 0.46); ctx.moveTo(x + ww * 0.7, y + hh * 0.3); ctx.lineTo(x + ww * 0.55, y + hh * 0.45); ctx.stroke();
          ell(x + ww * 0.3, y + hh * 0.2, ww * 0.18, hh * 0.05, '#8a4a22'); ell(x + ww * 0.7, y + hh * 0.78, ww * 0.2, hh * 0.05, '#7a3a18'); ell(x + ww * 0.5, y + hh * 0.5, ww * 0.25, hh * 0.04, 'rgba(0,0,0,.35)');
          rect(x + pad, y + pad, ww - pad * 2, 2, '#5a504a');
          for (const k of [0.12, 0.86]) { ell(x + ww * 0.04, y + hh * k, ww * 0.05, hh * 0.06, '#111'); ell(x + ww * 0.96, y + hh * k, ww * 0.05, hh * 0.06, '#111'); }
          const fl = 0.6 + 0.4 * Math.sin(time * 11 + p.x); ctx.fillStyle = `rgba(255,${120 + Math.round(fl * 80)},30,${0.55 * fl})`; ctx.beginPath(); ctx.ellipse(x + ww * 0.5, y + hh * 0.22, ww * 0.12, hh * 0.05 + fl * 4, 0, 0, 7); ctx.fill();
          break;
        }
        case 'container': { // container hàng rỉ sét
          shadow();
          rr(x + pad, y + pad, ww - pad * 2, hh - pad * 2, 2, '#7a3a2a');
          ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 1.5; for (let k = 1; k < p.w * 4; k++) { ctx.beginPath(); ctx.moveTo(x + (k * ww) / (p.w * 4), y + pad + 2); ctx.lineTo(x + (k * ww) / (p.w * 4), y + hh - pad - 2); ctx.stroke(); }
          rect(x + pad, y + pad, ww - pad * 2, hh * 0.18, '#9a5a3c'); rect(x + pad, y + hh - pad - hh * 0.14, ww - pad * 2, hh * 0.14, 'rgba(0,0,0,.3)');
          rect(x + ww * 0.28, y + hh * 0.38, ww * 0.18, hh * 0.1, 'rgba(236,232,220,.55)'); ell(x + ww * 0.7, y + hh * 0.6, ww * 0.12, hh * 0.08, '#8a4a22'); ell(x + ww * 0.2, y + hh * 0.7, ww * 0.08, hh * 0.06, '#6a2e1c');
          break;
        }
        case 'crate': body('#8a6a3a', '#a98650'); ctx.strokeStyle = '#5a4222'; ctx.lineWidth = 2; ctx.strokeRect(x + pad + 2, y + pad + 2, ww - pad * 2 - 4, hh - pad * 2 - 4); ctx.beginPath(); ctx.moveTo(x + pad + 2, y + pad + 2); ctx.lineTo(x + ww - pad - 2, y + hh - pad - 2); ctx.stroke(); break;
        case 'machine': body('#4a5662', '#6a7886'); for (let i = 0; i < p.w; i++) { ctx.fillStyle = i % 2 ? '#6fbf68' : '#e8c24a'; ctx.beginPath(); ctx.arc(x + s * (i + 0.5), y + hh * 0.55, s * 0.18, 0, 7); ctx.fill(); } break;
        case 'conveyor': rect(x + 3, y + s * 0.26, ww, hh - s * 0.4, 'rgba(0,0,0,.25)'); rect(x, y + s * 0.2, ww, hh - s * 0.4, '#2a2d30'); ctx.strokeStyle = '#e8c24a'; ctx.lineWidth = 2; for (let i = 0; i < p.w * 2; i++) { const cx = x + s * (i * 0.5 + 0.25) + ((time * 20) % (s * 0.5)); if (cx > x + ww - 6) continue; ctx.beginPath(); ctx.moveTo(cx, y + s * 0.35); ctx.lineTo(cx + 5, y + s * 0.5); ctx.lineTo(cx, y + s * 0.65); ctx.stroke(); } break;
        case 'sofa': body('#7a3a3a', '#9a5050'); rect(x + ww * 0.15, y + hh * 0.3, ww * 0.7, hh * 0.4, 'rgba(255,255,255,.08)'); break;
        case 'table': body('#8a6a4a', '#b08a60'); break;
        case 'wardrobe': body('#6b4a30', '#8a6340'); rect(x + ww / 2 - 1, y + hh * 0.15, 2, hh * 0.75, '#3a2814'); break;
        case 'egg': ctx.fillStyle = 'rgba(160,230,100,.18)'; ctx.beginPath(); ctx.arc(x + ww / 2, y + hh / 2, Math.max(ww, hh) * 0.62, 0, 7); ctx.fill(); ell(x + ww / 2 + 3, y + hh * 0.92, ww * 0.38, hh * 0.1, 'rgba(0,0,0,.35)'); ctx.fillStyle = '#b9d98a'; ctx.beginPath(); ctx.ellipse(x + ww / 2, y + hh / 2, ww * 0.38, hh * 0.46, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#6a9a3a'; ctx.beginPath(); ctx.arc(x + ww * 0.4, y + hh * 0.4, s * 0.1, 0, 7); ctx.arc(x + ww * 0.6, y + hh * 0.6, s * 0.08, 0, 7); ctx.fill(); break;
        case 'web': ctx.strokeStyle = 'rgba(230,230,255,.35)'; ctx.lineWidth = 1; for (let i = 0; i <= p.w * 2; i++) { ctx.beginPath(); ctx.moveTo(x + (i * ww) / (p.w * 2), y); ctx.lineTo(x + ww / 2, y + hh * 0.5 + s * 0.4); ctx.stroke(); } break;
      }
      if (glow > 0) {
        const cx = x + ww / 2, cy = y + hh / 2, r = Math.max(ww, hh) * 0.8 + s * 0.4, pulse = 0.55 + 0.45 * Math.sin(time * 5);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, `rgba(255,226,122,${0.55 * pulse})`); g.addColorStop(1, 'rgba(255,226,122,0)');
        ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        ctx.strokeStyle = `rgba(255,226,122,${0.5 + 0.5 * pulse})`; ctx.lineWidth = 2; ctx.strokeRect(x, y, ww, hh);
      }
    };

    const drawWeapon = (type: WType, u: number) => {
      if (type === 'gun') { rr(0, -u * 0.08, u * 0.75, u * 0.16, 2, '#2a2d33'); rect(u * 0.05, 0, u * 0.13, u * 0.26, '#3a3d44'); rect(u * 0.4, -u * 0.08, u * 0.35, u * 0.04, '#5a5e66'); }
      else if (type === 'knife') { rect(-u * 0.1, -u * 0.05, u * 0.3, u * 0.1, '#3a2a1a'); ctx.fillStyle = '#d9e1e8'; ctx.beginPath(); ctx.moveTo(u * 0.2, -u * 0.08); ctx.lineTo(u * 0.75, 0); ctx.lineTo(u * 0.2, u * 0.08); ctx.fill(); }
      else if (type === 'club') { rr(-u * 0.1, -u * 0.07, u * 1.0, u * 0.14, 3, '#7a5230'); rr(u * 0.65, -u * 0.12, u * 0.3, u * 0.24, 4, '#5e3d20'); }
      else { rect(-u * 0.1, -u * 0.05, u * 0.3, u * 0.1, '#3a2a1a'); rect(u * 0.18, -u * 0.18, u * 0.08, u * 0.36, '#c8a040'); rect(u * 0.26, -u * 0.065, u * 0.95, u * 0.13, '#e3eaf0'); rect(u * 0.26, -u * 0.065, u * 0.95, u * 0.04, '#fff'); }
    };
    const drawPerson = (f: Fighter, s: number, ox: number, oy: number) => {
      const px = ox + f.x * s, py = oy + f.y * s, u = s * 0.36, cx = Math.cos(f.aim), sy = Math.sin(f.aim), sgn = cx >= 0 ? 1 : -1;
      const bob = f.moving ? Math.abs(Math.sin(time * 12 + f.idx)) * u * 0.14 : 0, front = sy > -0.35;
      const type: WType = f.me ? (wRef.current.type as WType) : 'gun';
      if (f.me && ofx) { const r = u * (2.1 + 0.15 * Math.sin(time * 3)), g = ctx.createRadialGradient(px, py, u * 0.2, px, py, r); g.addColorStop(0, `rgba(${ofx.aura},.34)`); g.addColorStop(1, `rgba(${ofx.aura},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); }
      ell(px + u * 0.12, py + u * 0.95, u * 0.78, u * 0.28, 'rgba(0,0,0,.38)');
      // chân
      ctx.strokeStyle = f.pal.legs; ctx.lineWidth = u * 0.3; ctx.lineCap = 'round';
      const sw = f.moving ? Math.sin(time * 12 + f.idx) * u * 0.32 : 0;
      ctx.beginPath(); ctx.moveTo(px - u * 0.18, py + u * 0.2 - bob); ctx.lineTo(px - u * 0.18 + sw, py + u * 0.88); ctx.moveTo(px + u * 0.18, py + u * 0.2 - bob); ctx.lineTo(px + u * 0.18 - sw, py + u * 0.88); ctx.stroke();
      ctx.strokeStyle = (f.me && outRef.current.boots) || '#1c1c20'; ctx.lineWidth = u * 0.3; ctx.beginPath(); ctx.moveTo(px - u * 0.18 + sw, py + u * 0.84); ctx.lineTo(px - u * 0.18 + sw + sgn * u * 0.08, py + u * 0.9); ctx.moveTo(px + u * 0.18 - sw, py + u * 0.84); ctx.lineTo(px + u * 0.18 - sw + sgn * u * 0.08, py + u * 0.9); ctx.stroke();
      // balo (sau lưng, ngược hướng ngắm)
      const O = f.me ? outRef.current : null;
      const pack = f.me ? (O?.accessory ?? f.pal.accent) : PACKS[f.idx % PACKS.length]!;
      rr(px - sgn * u * 0.62 - u * 0.2, py - u * 0.5 - bob, u * 0.42, u * 0.72, 4, pack); rect(px - sgn * u * 0.62 - u * 0.2, py - u * 0.2 - bob, u * 0.42, 2, 'rgba(0,0,0,.35)');
      if (!f.me) rr(px - sgn * u * 0.74, py - u * 0.15 - bob, u * 0.14, u * 0.3, 2, 'rgba(255,255,255,.2)');
      // thân
      rr(px - u * 0.4, py - u * 0.55 - bob, u * 0.8, u * 0.85, u * 0.18, (f.me && outRef.current.armor) || f.pal.body); rect(px - u * 0.4, py + u * 0.18 - bob, u * 0.8, u * 0.1, 'rgba(0,0,0,.28)'); rect(px - u * 0.4, py - u * 0.55 - bob, u * 0.8, u * 0.1, 'rgba(255,255,255,.18)');
      // đầu + tóc / nón
      const hx = px, hy = py - u * 0.88 - bob;
      ctx.fillStyle = f.pal.skin; ctx.beginPath(); ctx.arc(hx, hy, u * 0.4, 0, 7); ctx.fill();
      if (front) { ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(hx + cx * u * 0.2 - u * 0.12, hy + sy * u * 0.1 + u * 0.02, u * 0.05, 0, 7); ctx.arc(hx + cx * u * 0.2 + u * 0.12, hy + sy * u * 0.1 + u * 0.02, u * 0.05, 0, 7); ctx.fill(); }
      if (f.me) {
        ctx.fillStyle = f.pal.accent; ctx.beginPath(); ctx.arc(hx, hy - u * 0.04, u * 0.43, Math.PI, 0); ctx.fill();
        rr(hx + cx * u * 0.2 - u * 0.3, hy - u * 0.08, u * 0.6, u * 0.12, 3, f.pal.accent); rect(hx - u * 0.4, hy - u * 0.1, u * 0.8, 2, 'rgba(0,0,0,.25)');
      } else if (f.idx % 2) {
        ctx.fillStyle = f.pal.hair; ctx.beginPath(); ctx.arc(hx, hy - u * 0.06, u * 0.42, Math.PI, 0); ctx.fill(); rect(hx - u * 0.4, hy - u * 0.12, u * 0.8, u * 0.1, f.pal.accent);
      } else {
        ctx.fillStyle = f.pal.hair; ctx.beginPath(); ctx.arc(hx, hy - u * 0.06, u * 0.44, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); if (!front) ctx.fillRect(hx - u * 0.42, hy - u * 0.1, u * 0.84, u * 0.4);
      }
      if (f.me && outRef.current.helmet) { ctx.fillStyle = outRef.current.helmet; ctx.beginPath(); ctx.arc(hx, hy - u * 0.05, u * 0.46, Math.PI, 0); ctx.fill(); rect(hx - u * 0.46, hy - u * 0.08, u * 0.92, u * 0.1, 'rgba(0,0,0,.3)'); }
      if (f.me && outRef.current.side) { ctx.save(); ctx.translate(px - sgn * u * 0.3, py + u * 0.2 - bob); drawWeapon(outRef.current.side.type as WType, u * 0.5); ctx.restore(); }
      // tay + vũ khí xoay theo hướng ngắm
      const shx = px + sgn * u * 0.1, shy = py - u * 0.3 - bob, el = Math.min(1, (time - f.atk) / 0.2);
      let swing = 0, kick = 0;
      if (type !== 'gun' && el < 1) swing = -1.1 + el * 2.2; else if (type === 'gun' && time - f.atk < 0.12) kick = (1 - (time - f.atk) / 0.12) * u * 0.18;
      const ang = f.aim + swing, ax = shx + Math.cos(ang) * (u * 0.55 - kick), ay = shy + Math.sin(ang) * (u * 0.55 - kick);
      ctx.strokeStyle = f.pal.skin; ctx.lineWidth = u * 0.2; ctx.beginPath(); ctx.moveTo(shx, shy); ctx.lineTo(ax, ay); ctx.stroke();
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang); if (cx < 0) ctx.scale(1, -1); drawWeapon(type, u); ctx.restore();
      if (type === 'gun' && time - f.atk < 0.06) { ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(ax + Math.cos(f.aim) * u * 0.95, ay + Math.sin(f.aim) * u * 0.95, u * 0.26, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ax + Math.cos(f.aim) * u * 0.95, ay + Math.sin(f.aim) * u * 0.95, u * 0.12, 0, 7); ctx.fill(); }
      if (f.me) { ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(px, py + u * 0.92, u * 0.95, u * 0.36, 0, 0, 7); ctx.stroke(); }
      ctx.font = `bold ${Math.max(9, Math.round(s * 0.26))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.fillStyle = f.me ? '#ffd25a' : '#8fd4ff';
      ctx.strokeText(f.name, px, py - u * 1.6); ctx.fillText(f.name, px, py - u * 1.6);
    };

    const draw = () => {
      const { s, ox, oy } = geo();
      if (floorDirty) bake();
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
      ctx.drawImage(floor, 0, 0, w, h);
      // đồ vật + người + quái (sắp xếp theo y để che khuất đúng)
      for (const sc of scorches) { const g = ctx.createRadialGradient(ox + sc.x * s, oy + sc.y * s, 0, ox + sc.x * s, oy + sc.y * s, s * 1.3); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ox + sc.x * s, oy + sc.y * s, s * 1.3, s * 0.9, 0, 0, 7); ctx.fill(); }
      const spotOf = new Map(spotsRef.current.map((sp, i) => [sp.prop, i]));
      const items: { y: number; f: () => void }[] = [];
      for (const p of layout.props) items.push({ y: p.y + p.h - 0.01, f: () => { const i = spotOf.get(p); drawProp(p, s, ox, oy, i !== undefined && lootable(spotsRef.current[i]!) && !spotsRef.current[i]!.done ? 1 : 0); } });
      for (const f of fighters) items.push({ y: f.y, f: () => drawPerson(f, s, ox, oy) });
      for (const d of drums) if (!d.gone) items.push({ y: d.y + 0.4, f: () => drawDrum(ctx, ox + d.x * s, oy + d.y * s, s, time, d.wob * 4, d.hp / BALANCE.poi.drum.hits) });
      for (const m of mons) items.push({ y: m.y, f: () => {
        if (m.dead > 0.8) return;
        const px = ox + m.x * s, py = oy + m.y * s, a = m.dead ? Math.max(0, 1 - m.dead / 0.8) : 1;
        drawMonster(ctx, { sp: m.sp, seed: m.seed, poiKind: kind, px, py: py + s * (0.32 - 0.3168 * m.size), s, size: m.size, t: time, face: m.face, moving: m.mv, hpFrac: m.hp / m.max, hit: m.hit, dead: m.dead, atk: m.atkA, charge: m.charge });
        if (!m.dead) {
          const bw = s * 0.7 * Math.max(1, m.size * 0.9), by = py - s * (0.68 + (m.size - 1) * 0.5), bh = m.kind === 'boss' ? 7 : 4;
          ctx.globalAlpha = a; rect(px - bw / 2, by, bw, bh, '#000a'); rect(px - bw / 2, by, bw * Math.max(0, m.hp / m.max), bh, m.kind === 'boss' ? '#d63cff' : m.kind === 'tank' ? '#e0a03a' : m.kind === 'riot' ? '#6aa0d8' : m.kind === 'spit' ? '#8adb3a' : '#e0574a'); ctx.globalAlpha = 1;
        }
      } });
      items.sort((a, b) => a.y - b.y).forEach((o) => o.f());
      // đường ngắm
      const me = fighters[0]!;
      ctx.strokeStyle = 'rgba(255,226,122,.35)'; ctx.lineWidth = 2; ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.moveTo(ox + me.x * s + Math.cos(me.aim) * s * 0.7, oy + (me.y - 0.1) * s + Math.sin(me.aim) * s * 0.7); ctx.lineTo(ox + me.x * s + Math.cos(me.aim) * s * 1.8, oy + (me.y - 0.1) * s + Math.sin(me.aim) * s * 1.8); ctx.stroke(); ctx.setLineDash([]);
      for (const a of acids) {
        const ax = ox + a.x * s, ay = oy + a.y * s;
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(ax, ay, 0, ax, ay, s * 0.3); g.addColorStop(0, 'rgba(180,255,90,.9)'); g.addColorStop(1, 'rgba(80,200,30,0)'); ctx.fillStyle = g; ctx.fillRect(ax - s * 0.3, ay - s * 0.3, s * 0.6, s * 0.6); ctx.restore();
        ctx.fillStyle = '#b6ff5a'; ctx.beginPath(); ctx.arc(ax, ay, s * 0.09, 0, 7); ctx.fill(); ctx.fillStyle = '#4a9a1a'; ctx.beginPath(); ctx.arc(ax - s * 0.02, ay + s * 0.02, s * 0.05, 0, 7); ctx.fill();
      }
      // hiệu ứng đòn đánh
      for (const e of fx) {
        const k = e.t / e.life, px = ox + e.x * s, py = oy + e.y * s;
        if (e.k === 'boom') drawBoom(ctx, px, py, e.x2 * s, k);
        else if (e.k === 'puff') {
          const qx = px + Math.cos(e.a) * e.x2 * k * s, qy = py + Math.sin(e.a) * e.x2 * k * s - 0.25 * k * s, al = 1 - k, sh = ofx?.shape ?? 'dot', r = s * 0.07;
          ctx.fillStyle = ctx.strokeStyle = `rgba(${e.c},${al})`; ctx.lineWidth = 1.5;
          if (sh === 'ring') { ctx.beginPath(); ctx.arc(qx, qy, r * (1 + k * 2), 0, 7); ctx.stroke(); }
          else if (sh === 'flake') { ctx.fillRect(qx - r * 1.4, qy - 1, r * 2.8, 2); ctx.fillRect(qx - 1, qy - r * 1.4, 2, r * 2.8); }
          else if (sh === 'spark') ctx.fillRect(qx - r * 0.6, qy - r * 0.6, r * 1.2, r * 1.2);
          else { ctx.beginPath(); ctx.arc(qx, qy, r * al + 1, 0, 7); ctx.fill(); }
        }
        else if (e.k === 'slash') {
          ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; ctx.lineWidth = s * 0.16 * (1 - k * 0.5);
          ctx.beginPath(); ctx.arc(px, py, e.x2 * s * 0.8, e.a - 1.0 + k * 0.5, e.a + 1.0 + k * 0.3); ctx.stroke();
          ctx.strokeStyle = `rgba(160,220,255,${0.8 * (1 - k)})`; ctx.lineWidth = s * 0.06; ctx.beginPath(); ctx.arc(px, py, e.x2 * s * 0.9, e.a - 0.9 + k * 0.5, e.a + 0.9 + k * 0.3); ctx.stroke();
        } else if (e.k === 'tracer') {
          ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(255,236,160,${1 - k})`; ctx.lineWidth = 3 - k * 2;
          ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(ox + e.x2 * s, oy + e.y2 * s); ctx.stroke();
        } else {
          ctx.strokeStyle = `rgba(255,${150 + Math.round(80 * k)},60,${1 - k})`; ctx.lineWidth = 2;
          for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.4; ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * s * 0.08, py + Math.sin(a) * s * 0.08); ctx.lineTo(px + Math.cos(a) * s * (0.12 + 0.28 * k), py + Math.sin(a) * s * (0.12 + 0.28 * k)); ctx.stroke(); }
        }
      }
      // biểu tượng nhặt đồ nổi trên kệ
      for (const sp of spotsRef.current) {
        if (sp.done || !lootable(sp)) continue;
        const cx = ox + (sp.prop.x + sp.prop.w / 2) * s, cy = oy + sp.prop.y * s - s * 0.1 + Math.sin(time * 4 + sp.prop.x) * 3;
        ctx.fillStyle = 'rgba(10,14,10,.85)'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.36, 0, 7); ctx.fill(); ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2; ctx.stroke();
        ctx.font = `${Math.round(s * 0.4)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
        ctx.fillText(sp.items.length > 1 ? '🎁' : sp.items[0]!.icon, cx, cy + 1);
      }
      // chữ nổi (sát thương bay lên)
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const p of pops) {
        if (p.t < 0) continue;
        ctx.font = `bold ${Math.max(11, Math.round(s * (p.big ? 0.5 : 0.34)))}px system-ui, sans-serif`;
        ctx.globalAlpha = Math.max(0, 1 - p.t / 1.4); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.fillStyle = p.color;
        const px = ox + p.x * s, py = oy + (p.y - p.t * 0.8) * s; ctx.strokeText(p.text, px, py); ctx.fillText(p.text, px, py); ctx.globalAlpha = 1;
      }
      drawAmbience(ctx, kind, layout, s, ox, oy, time);
      // thanh máu lớn của Boss
      const bossM = mons.find((m) => m.kind === 'boss' && m.dead === 0);
      if (bossM) {
        const bw = Math.min(w * 0.6, 440), bx = (w - bw) / 2, by = h - 34, pulse = 0.5 + 0.5 * Math.sin(time * 4);
        rect(bx - 3, by - 3, bw + 6, 20, 'rgba(10,4,16,.85)'); rect(bx, by, bw, 14, '#2a1235');
        const g = ctx.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#8a1fd6'); g.addColorStop(1, '#ff3cc8'); ctx.fillStyle = g; ctx.fillRect(bx, by, bw * Math.max(0, bossM.hp / bossM.max), 14);
        ctx.strokeStyle = `rgba(230,130,255,${0.5 + pulse * 0.4})`; ctx.lineWidth = 2; ctx.strokeRect(bx - 3, by - 3, bw + 6, 20);
        ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,0,10,.95)'; ctx.fillStyle = '#f3c6ff';
        ctx.strokeText(`☠ ${BOSS_NAME}`, w / 2, by - 5); ctx.fillText(`☠ ${BOSS_NAME}`, w / 2, by - 5);
      }
      // tối góc cho có chiều sâu
      const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.4)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
      ctx.restore();
      // tâm ngắm (chuột) + joystick ảo (cảm ứng)
      if (!touchMode && mouse.has) {
        ctx.strokeStyle = 'rgba(255,226,122,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(mouse.px, mouse.py, 9, 0, 7); ctx.moveTo(mouse.px - 15, mouse.py); ctx.lineTo(mouse.px - 5, mouse.py); ctx.moveTo(mouse.px + 5, mouse.py); ctx.lineTo(mouse.px + 15, mouse.py); ctx.moveTo(mouse.px, mouse.py - 15); ctx.lineTo(mouse.px, mouse.py - 5); ctx.moveTo(mouse.px, mouse.py + 5); ctx.lineTo(mouse.px, mouse.py + 15); ctx.stroke();
      }
      if (joy.active) {
        ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(joy.ox, joy.oy, JR, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,226,122,.6)'; ctx.beginPath(); ctx.arc(joy.kx, joy.ky, JR * 0.42, 0, 7); ctx.fill();
      }
    };
    const loop = (t: number) => {
      if (hidden) { raf = 0; return; }
      const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; step(dt); draw(); raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    // Dừng hẳn vòng lặp khi ẩn tab (không tốn CPU/pin), chạy lại khi quay về.
    const onVis = () => {
      hidden = document.hidden;
      if (hidden) { cancelAnimationFrame(raf); raf = 0; keys.clear(); mouse.down = false; }
      else if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
    };
    document.addEventListener('visibilitychange', onVis);

    // ---------- Sự kiện ----------
    const local = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; };
    const toTile = (px: number, py: number) => { const { s, ox, oy } = geo(); return { tx: (px - ox) / s, ty: (py - oy) / s }; };
    const spotAt = (tx: number, ty: number) => {
      let best = -1, bd = 1.0;
      spotsRef.current.forEach((sp, i) => {
        if (sp.done || !lootable(sp)) return;
        const dx = Math.max(sp.prop.x - tx, 0, tx - (sp.prop.x + sp.prop.w)), dy = Math.max(sp.prop.y - 0.6 - ty, 0, ty - (sp.prop.y + sp.prop.h));
        const d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = i; }
      });
      return best;
    };
    const down = (e: PointerEvent) => {
      const { px, py } = local(e), { tx, ty } = toTile(px, py);
      { const i = spotAt(tx, ty); if (i >= 0) { collect(i); return; } }
      if (e.pointerType === 'mouse') {
        if (e.button !== 0) return;
        touchMode = false; mouse.down = true; mouse.has = true; mouse.x = tx; mouse.y = ty; mouse.px = px; mouse.py = py;
        try { canvas.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
      } else {
        touchMode = true;
        if (!joy.active && (useGameStore.getState().game.settings.leftHand ? px > w * 0.38 : px < w * 0.62)) {
          joy.id = e.pointerId; joy.active = true; joy.ox = joy.kx = px; joy.oy = joy.ky = py; joy.vx = joy.vy = 0;
          try { canvas.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
        }
      }
    };
    const moveEv = (e: PointerEvent) => {
      const { px, py } = local(e);
      if (e.pointerType === 'mouse') { const t = toTile(px, py); touchMode = false; mouse.has = true; mouse.x = t.tx; mouse.y = t.ty; mouse.px = px; mouse.py = py; }
      else if (joy.active && e.pointerId === joy.id) {
        let dx = px - joy.ox, dy = py - joy.oy; const d = Math.hypot(dx, dy);
        if (d > JR) { dx = (dx / d) * JR; dy = (dy / d) * JR; }
        joy.kx = joy.ox + dx; joy.ky = joy.oy + dy; joy.vx = Math.abs(dx) < 6 ? 0 : dx / JR; joy.vy = Math.abs(dy) < 6 ? 0 : dy / JR;
      }
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') mouse.down = false;
      else if (e.pointerId === joy.id) { joy.active = false; joy.vx = joy.vy = 0; joy.id = -1; }
    };
    const onKey = (e: KeyboardEvent, on: boolean) => {
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        const tg = e.target as HTMLElement | null;
        if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA')) return;
        e.preventDefault();
        if (on) keys.add(e.code); else keys.delete(e.code);
        if (on) touchMode = false;
      }
    };
    const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false);
    const blur = () => { keys.clear(); mouse.down = false; };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', moveEv);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', moveEv);
      canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur);
      setMusicContext(null, 'over');
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const secured = phase === 'loot';
  const forfeit = () => {
    const loot: Record<string, number> = {};
    let gold = 0;
    for (const it of carried) { if (it.res && it.n) loot[it.res] = (loot[it.res] ?? 0) + it.n; if (it.gold) gold += it.gold; }
    if (Object.keys(loot).length || gold) forfeitLoot(loot, gold);
  };
  const leave = () => {
    if (!secured && carried.length > 0 && !window.confirm(`Rời đi khi chưa dọn hết ải sẽ mất ${carried.length} món đồ vừa lục. Vẫn rời?`)) return;
    if (!secured) forfeit();
    else if (spotsRef.current.some((s) => !s.done)) toast('Đồ chưa nhặt đã được tự động bỏ vào kho');
    onLeave();
  };
  const giveUp = () => { forfeit(); toast(carried.length ? `Bạn đã mất ${carried.length} món đồ` : 'Bạn rút lui tay trắng', 'error'); onLeave(); };
  const watch = async (kind: 'heal' | 'revive') => {
    if (adBusy) return;
    setAdBusy(true); api.current.freeze(true);
    try {
      const ok = await showRewardedAd('heal');
      if (!ok) { toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error'); return; }
      if (kind === 'heal') { setHealUses((n) => n + 1); api.current.heal(0.5); }
      else { setReviveUsed(true); api.current.revive(0.7); }
    } finally { setAdBusy(false); if (kind === 'heal' || !dead) api.current.freeze(false); }
  };
  const def = POI_KIND[poi.kind];
  const fireOn = () => { inp.current.fire = true; };
  const fireOff = () => { inp.current.fire = false; };
  const pct = Math.max(0, Math.min(100, hp));
  return (
    <div className="scene">
      <div className="scene-top">
        <b>{poi.icon ?? def.icon} {poi.name}</b>
        <span className="muted small">
          {phase === 'fight'
            ? `⚔️ Ải ${wave}/${total} · Còn ${alive} quái · ${weapon.icon} ${weapon.name} · ${coarse ? 'kéo bên trái để đi, nút bên phải để đánh' : 'WASD di chuyển · chuột ngắm · click/Space để đánh'}`
            : spots.length ? `🔦 Đã dọn ${total}/${total} ải · đi sát ô phát sáng để lục đồ (${left} còn lại)` : 'Không còn gì để nhặt'}
        </span>
      </div>
      <div className="scene-view" ref={box}>
        <canvas ref={cv} />
        <div className="scene-hud">
          <div className="scene-wave">{phase === 'fight' ? `Ải ${wave}/${total} · Còn ${alive} quái` : `✅ ${total}/${total} ải`}</div>
          <div className={`scene-hp${pct < 35 ? ' low' : ''}`}><i style={{ width: `${pct}%` }} /><span>❤️ {pct}/{MAX_HP}</span></div>
          {carried.length > 0 && !secured && <div className="scene-bag">🎒 {carried.length} món chưa an toàn</div>}
          {pct < 35 && pct > 0 && healUses < 2 && !dead && phase === 'fight' && (
            <button className="scene-ad" disabled={adBusy} onClick={() => void watch('heal')}>📺 Xem QC: Hồi 50% máu ({2 - healUses})</button>
          )}
        </div>
        {banner && <div className="scene-banner">{banner}</div>}
        {coarse && !dead && (
          <button className="scene-fire" aria-label="Đánh" onPointerDown={(e) => { e.preventDefault(); fireOn(); }} onPointerUp={fireOff} onPointerLeave={fireOff} onPointerCancel={fireOff} onContextMenu={(e) => e.preventDefault()}>
            {weapon.icon}
          </button>
        )}
        {dead && (
          <div className="scene-dead">
            <div className="scene-dead-box">
              <h3>💀 Bạn đã gục!</h3>
              <p>{carried.length ? `Sẽ mất ${carried.length} món đồ vừa lục nếu rút lui.` : 'Chưa lục được món nào — rút lui là tay trắng.'}</p>
              <button className="btn primary" disabled={adBusy || reviveUsed} onClick={() => void watch('revive')}>{reviveUsed ? 'Đã hồi sinh 1 lần' : '📺 Xem QC để Hồi sinh ngay (70% máu)'}</button>
              <button className="btn" onClick={giveUp}>Chấp nhận mất đồ &amp; Rời đi</button>
            </div>
          </div>
        )}
      </div>
      <div className="scene-bar">
        {phase === 'loot' && left > 0 && <button className="btn" onClick={() => api.current.collect('all')}>🎒 Nhặt hết</button>}
        <button className="btn primary grow" onClick={leave}>🚪 Rời địa điểm</button>
      </div>
    </div>
  );
}

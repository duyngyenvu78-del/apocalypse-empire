import { useEffect, useMemo, useRef, useState } from 'react';
import { seededRng } from '@/core/rng';
import type { WorldReport } from '@/core/types';
import { characterOf } from '@/data/cosmetics';
import { RESOURCES } from '@/data/resources';
import { type Prop, SCENE_COLS as C, SCENE_LAYOUTS, SCENE_ROWS as R } from '@/data/poiLayouts';
import { getWeapon } from '@/data/weapons';
import { POI_KIND, type Poi } from '@/data/worldMap';
import type { Friend } from '@/services/remote/types';
import { useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { guardiansOf } from '@/systems/worldmap';

interface Item { icon: string; text: string }
interface Spot { prop: Prop; items: Item[]; done: boolean }
interface Fighter { name: string; pal: ReturnType<typeof characterOf>; me: boolean; x: number; y: number; path: [number, number][]; repath: number; atk: number; face: number }
interface Mon { icon: string; x: number; y: number; hp: number; lost: boolean; path: [number, number][]; repath: number; dead: number; hit: number }
interface Pop { x: number; y: number; text: string; color: string; t: number }

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** Cảnh "Bên trong địa điểm": sàn + nội thất vẽ bằng Canvas, đoàn chiến đấu với quái, rồi bấm vào kệ/tủ để lục đồ. */
export function PoiScene({ poi, report, squad, onLeave }: { poi: Poi; report: WorldReport; squad: Friend[]; onLeave: () => void }) {
  const day = useGame((g) => g.day);
  const profile = useGame((g) => g.profile);
  const cos = useGame((g) => g.cosmetics.equipped);
  const weapon = useGame((g) => getWeapon(g.equipped));
  const toast = useUiStore((s) => s.toast);
  const layout = SCENE_LAYOUTS[poi.kind];
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'fight' | 'loot'>('fight');
  const [left, setLeft] = useState(0);
  const [alive, setAlive] = useState(report.fights);
  const api = useRef<{ collect: (i: number | 'all') => void }>({ collect: () => {} });

  const spots = useMemo<Spot[]>(() => {
    const items: Item[] = Object.entries(report.loot).map(([id, n]) => ({ icon: RESOURCES[id as keyof typeof RESOURCES].icon, text: `+${n} ${RESOURCES[id as keyof typeof RESOURCES].name}` }));
    if (report.gold > 0) items.push({ icon: '🪙', text: `+${report.gold} Xu` });
    for (const id of report.weapons) items.push({ icon: getWeapon(id).icon, text: getWeapon(id).name });
    let h = 11;
    for (const ch of poi.id) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
    const rng = seededRng(h);
    const props = layout.props.filter((p) => p.loot).map((p) => ({ p, k: rng() })).sort((a, b) => a.k - b.k).map((o) => o.p);
    const out: Spot[] = props.slice(0, Math.min(items.length, props.length)).map((prop) => ({ prop, items: [], done: false }));
    items.forEach((it, i) => out[i % Math.max(1, out.length)]?.items.push(it));
    return out;
  }, [poi.id, report, layout]);
  const spotsRef = useRef(spots);
  spotsRef.current = spots;
  useEffect(() => setLeft(spots.filter((s) => !s.done).length), [spots]);

  useEffect(() => {
    const canvas = cv.current!, wrap = box.current!, ctx = canvas.getContext('2d')!;
    const rng = seededRng(poi.id.length * 977 + report.fights * 31 + day);
    // Lưới vật cản: tường viền trên/trái/phải + nội thất.
    const blocked = new Array<boolean>(C * R).fill(false);
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) if (x === 0 || x === C - 1 || y === 0) blocked[y * C + x] = true;
    for (const p of layout.props) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) blocked[y * C + x] = true;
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

    // Đội hình: bạn + đồng đội xuất hiện ở cửa.
    const doorX = 5.5;
    const fighters: Fighter[] = [
      { name: profile.name, pal: characterOf(cos.character), me: true, x: doorX, y: 14.6, path: [], repath: 0, atk: -9, face: 1 },
      ...squad.map((m, i) => ({ name: m.name, pal: characterOf(m.characterId ?? ''), me: false, x: doorX + (i % 2 ? 1 : -1) * (1 + Math.floor(i / 2)) * 0.8, y: 14.9, path: [] as [number, number][], repath: 0, atk: -9, face: 1 })),
    ];
    // Quái: đặt ở các ô đi tới được ở nửa trên.
    const reach = new Set<number>();
    { const q = [14 * C + 5]; reach.add(q[0]!); for (let i = 0; i < q.length; i++) { const k = q[i]!; for (const [dx, dy] of DIRS) { const nx = (k % C) + dx, ny = Math.floor(k / C) + dy; if (free(nx, ny) && !reach.has(ny * C + nx)) { reach.add(ny * C + nx); q.push(ny * C + nx); } } } }
    const cand = [...reach].filter((k) => Math.floor(k / C) <= 9);
    const guards = guardiansOf(poi, day).flatMap((g) => Array<string>(g.count).fill(g.icon));
    const lostN = report.fights - report.wins;
    const mons: Mon[] = Array.from({ length: report.fights }, (_, i) => {
      const k = cand.splice(Math.floor(rng() * cand.length), 1)[0] ?? 3 * C + 5;
      return { icon: guards[i] ?? '🧟', x: (k % C) + 0.5, y: Math.floor(k / C) + 0.5, hp: 1, lost: i >= report.fights - lostN, path: [], repath: rng(), dead: 0, hit: 0 };
    });
    const dmgEach = lostN > 0 ? Math.max(1, Math.round(report.hpLost / lostN)) : 0;
    const pops: Pop[] = [];
    let ph: 'fight' | 'loot' = 'fight', time = 0, shake = 0, raf = 0, last = 0, w = 1, h = 1, hitTimer = 0;

    const fit = () => {
      const r = wrap.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(wrap);
    const geo = () => { const s = Math.min(w / C, (h - 0) / R); return { s, ox: (w - s * C) / 2, oy: (h - s * R) / 2 }; };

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
        const s = sp[k]; if (!s || s.done) continue;
        s.done = true; n++;
        const cx = s.prop.x + s.prop.w / 2, cy = s.prop.y + s.prop.h / 2;
        s.items.forEach((it, j) => pops.push({ x: cx, y: cy - j * 0.55, text: `${it.icon} ${it.text}`, color: '#ffe27a', t: -j * 0.18 }));
      }
      if (n) setLeft(sp.filter((s) => !s.done).length);
    };
    api.current.collect = (i) => {
      collect(i);
    };

    const step = (dt: number) => {
      time += dt; shake = Math.max(0, shake - dt);
      const aliveM = mons.filter((m) => m.dead === 0);
      if (ph === 'fight' && aliveM.length === 0) { ph = 'loot'; setPhase('loot'); }
      // Người chơi: tiến tới quái gần nhất; hết quái thì tản quanh cửa.
      fighters.forEach((f, i) => {
        f.repath -= dt;
        let tgt: Mon | undefined, bd = 99;
        for (const m of aliveM) { const d = Math.hypot(m.x - f.x, m.y - f.y); if (d < bd) { bd = d; tgt = m; } }
        if (tgt && bd > 1.15) {
          if (f.repath <= 0 || f.path.length === 0) {
            const mx = tile(tgt.x, C), my = tile(tgt.y, R);
            f.path = bfs(tile(f.x, C), tile(f.y, R), (x, y) => Math.abs(x - mx) + Math.abs(y - my) <= 1);
            f.repath = 0.45;
          }
          if (move(f, 3.4, dt)) f.face = f.path[0] && f.path[0][0] < f.x ? -1 : 1;
        } else if (tgt) { f.atk = time; f.face = tgt.x < f.x ? -1 : 1; f.path = []; }
        else if (f.path.length) move(f, 3.2, dt);
        else if (!f.me && ph === 'loot' && f.repath <= 0) {
          f.repath = 2 + rng() * 3;
          const gx = 2 + Math.floor(rng() * 8), gy = 8 + Math.floor(rng() * 6);
          f.path = bfs(tile(f.x, C), tile(f.y, R), (x, y) => x === gx && y === gy);
        }
        void i;
      });
      // Quái: đuổi người chơi gần nhất; chạm trán thì bị trừ máu.
      let me = fighters[0]!;
      for (const m of mons) {
        m.hit = Math.max(0, m.hit - dt);
        if (m.dead > 0) { m.dead += dt; continue; }
        m.repath -= dt;
        let tgt: Fighter | undefined, bd = 99, near = 0;
        for (const f of fighters) { const d = Math.hypot(f.x - m.x, f.y - m.y); if (d < bd) { bd = d; tgt = f; } if (d < 1.5) near++; }
        if (tgt && bd < 7 && bd > 0.95) {
          if (m.repath <= 0 || m.path.length === 0) {
            const tx = tile(tgt.x, C), ty = tile(tgt.y, R);
            m.path = bfs(tile(m.x, C), tile(m.y, R), (x, y) => x === tx && y === ty);
            m.repath = 0.5;
          }
          move(m, 1.7, dt);
        }
        if (near > 0) {
          const kill = m.lost ? 3.4 : 1.7;
          m.hp -= (dt / kill) * (1 + (near - 1) * 0.45);
          m.hit = 0.15;
          if (m.lost && dmgEach > 0) {
            hitTimer += dt;
            if (hitTimer > 1.1) { hitTimer = 0; shake = 0.25; pops.push({ x: me.x, y: me.y - 0.9, text: `❤️ -${Math.max(1, Math.round(dmgEach / 2))}`, color: '#ff6a5a', t: 0 }); }
          }
          if (m.hp <= 0) { m.dead = 0.001; pops.push({ x: m.x, y: m.y - 0.6, text: '💀', color: '#fff', t: 0 }); setAlive(mons.filter((q) => q.dead === 0).length); }
        }
      }
      me = fighters[0]!;
      for (const p of pops) p.t += dt;
      while (pops.length && pops[0]!.t > 1.4) pops.shift();
    };

    // ---------- Vẽ ----------
    const rect = (x: number, y: number, ww: number, hh: number, fill: string) => { ctx.fillStyle = fill; ctx.fillRect(x, y, ww, hh); };
    const drawProp = (p: Prop, s: number, ox: number, oy: number, glow: number) => {
      const x = ox + p.x * s, y = oy + p.y * s, ww = p.w * s, hh = p.h * s, pad = s * 0.06;
      const body = (c: string, top: string) => { rect(x + 2, y + hh - 2, ww, 4, 'rgba(0,0,0,.28)'); rect(x + pad, y + pad, ww - pad * 2, hh - pad * 2, c); rect(x + pad, y + pad, ww - pad * 2, Math.min(hh, s) * 0.28, top); };
      switch (p.t) {
        case 'shelf': {
          body('#6b4a2b', '#8a6339');
          const cols = ['#d94a3a', '#e8c24a', '#4aa3d9', '#6fbf68', '#c76fd9'];
          for (let i = 0; i < p.w * 2; i++) { rect(x + pad + i * (ww / (p.w * 2)) + 1, y + hh * 0.38, ww / (p.w * 2) - 3, hh * 0.42, cols[(i + p.x) % cols.length]!); }
          break;
        }
        case 'freezer': body('#dfe8ee', '#f5fafc'); rect(x + ww * 0.05, y + hh * 0.3, ww * 0.9, hh * 0.45, '#8fd0ee'); ctx.fillStyle = '#ffffff55'; for (let i = 0; i < p.w; i++) ctx.fillRect(x + i * s + s * 0.15, y + hh * 0.35, s * 0.25, hh * 0.3); break;
        case 'fridge': body('#c9d3da', '#e5edf1'); rect(x + ww / 2 - 1, y + hh * 0.2, 2, hh * 0.6, '#7b8790'); rect(x + ww * 0.08, y + hh * 0.7, ww * 0.84, hh * 0.1, '#6ec6ff'); break;
        case 'counter': body('#7a5a3a', '#a9825a'); rect(x + ww * 0.1, y + hh * 0.12, s * 0.5, hh * 0.3, '#2a2f3a'); break;
        case 'bed': body('#dfe6ea', '#f4f7f8'); rect(x + pad, y + pad, p.w >= p.h ? s * 0.45 : ww - pad * 2, p.w >= p.h ? hh - pad * 2 : s * 0.45, '#fff'); rect(x + (p.w >= p.h ? s * 0.55 : pad), y + (p.w >= p.h ? pad : s * 0.55), p.w >= p.h ? ww - s * 0.55 - pad : ww - pad * 2, p.w >= p.h ? hh - pad * 2 : hh - s * 0.55 - pad, '#5aa0c8'); break;
        case 'partition': ctx.globalAlpha = 0.85; rect(x + s * 0.3, y, s * 0.4, hh, '#7fa6b8'); ctx.globalAlpha = 1; for (let i = 0; i < p.h; i++) rect(x + s * 0.3, y + i * s + 3, s * 0.4, 2, '#4a6c7c'); break;
        case 'cabinet': body('#b7c3c8', '#d9e2e5'); rect(x + ww / 2 - 1, y + hh * 0.2, 2, hh * 0.65, '#6f7d84'); ctx.fillStyle = '#3fa86a'; ctx.fillRect(x + ww * 0.25, y + hh * 0.45, ww * 0.12 + 3, 3); ctx.fillRect(x + ww * 0.25 + 1, y + hh * 0.45 - 2, 2, 7); break;
        case 'supply': body('#8b6b3a', '#a98650'); rect(x + ww * 0.3, y + hh * 0.35, ww * 0.4, hh * 0.4, '#f4f4f4'); rect(x + ww * 0.47, y + hh * 0.38, ww * 0.06, hh * 0.34, '#d33'); rect(x + ww * 0.36, y + hh * 0.52, ww * 0.28, hh * 0.06, '#d33'); break;
        case 'pump': body('#c8402a', '#e8604a'); rect(x + ww * 0.2, y + hh * 0.3, ww * 0.6, hh * 0.2, '#223'); break;
        case 'barrel': ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x + ww / 2, y + hh * 0.9, ww * 0.4, hh * 0.12, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#b0521e'; ctx.beginPath(); ctx.arc(x + ww / 2, y + hh / 2, ww * 0.4, 0, 7); ctx.fill(); ctx.strokeStyle = '#7a3510'; ctx.lineWidth = 2; ctx.stroke(); break;
        case 'car': body('#566676', '#7a8a9a'); rect(x + ww * 0.15, y + hh * 0.3, ww * 0.7, hh * 0.18, '#223a4a'); rect(x + ww * 0.15, y + hh * 0.62, ww * 0.7, hh * 0.1, '#223a4a'); rect(x + ww * 0.1, y + hh * 0.8, ww * 0.25, hh * 0.08, '#8a4a2a'); break;
        case 'crate': body('#8a6a3a', '#a98650'); ctx.strokeStyle = '#5a4222'; ctx.lineWidth = 2; ctx.strokeRect(x + pad + 2, y + pad + 2, ww - pad * 2 - 4, hh - pad * 2 - 4); ctx.beginPath(); ctx.moveTo(x + pad + 2, y + pad + 2); ctx.lineTo(x + ww - pad - 2, y + hh - pad - 2); ctx.stroke(); break;
        case 'machine': body('#4a5662', '#6a7886'); for (let i = 0; i < p.w; i++) { ctx.fillStyle = i % 2 ? '#6fbf68' : '#e8c24a'; ctx.beginPath(); ctx.arc(x + s * (i + 0.5), y + hh * 0.55, s * 0.18, 0, 7); ctx.fill(); } break;
        case 'conveyor': rect(x, y + s * 0.2, ww, hh - s * 0.4, '#2a2d30'); ctx.strokeStyle = '#e8c24a'; ctx.lineWidth = 2; for (let i = 0; i < p.w * 2; i++) { const cx = x + s * (i * 0.5 + 0.25) + ((time * 20) % (s * 0.5)); ctx.beginPath(); ctx.moveTo(cx, y + s * 0.35); ctx.lineTo(cx + 5, y + s * 0.5); ctx.lineTo(cx, y + s * 0.65); ctx.stroke(); } break;
        case 'sofa': body('#7a3a3a', '#9a5050'); break;
        case 'table': body('#8a6a4a', '#b08a60'); break;
        case 'wardrobe': body('#6b4a30', '#8a6340'); rect(x + ww / 2 - 1, y + hh * 0.15, 2, hh * 0.75, '#3a2814'); break;
        case 'egg': ctx.fillStyle = 'rgba(160,230,100,.18)'; ctx.beginPath(); ctx.arc(x + ww / 2, y + hh / 2, Math.max(ww, hh) * 0.62, 0, 7); ctx.fill(); ctx.fillStyle = '#b9d98a'; ctx.beginPath(); ctx.ellipse(x + ww / 2, y + hh / 2, ww * 0.38, hh * 0.46, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#6a9a3a'; ctx.beginPath(); ctx.arc(x + ww * 0.4, y + hh * 0.4, s * 0.1, 0, 7); ctx.arc(x + ww * 0.6, y + hh * 0.6, s * 0.08, 0, 7); ctx.fill(); break;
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
    const drawPerson = (f: Fighter, s: number, ox: number, oy: number) => {
      const px = ox + f.x * s, py = oy + f.y * s, u = s * 0.36, moving = f.path.length > 0, bob = moving ? Math.sin(time * 14 + f.x) * u * 0.12 : 0;
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(px, py + u * 0.9, u * 0.7, u * 0.25, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = f.pal.legs; ctx.lineWidth = u * 0.28; ctx.lineCap = 'round';
      const sw = moving ? Math.sin(time * 14) * u * 0.3 : 0;
      ctx.beginPath(); ctx.moveTo(px - u * 0.18, py + u * 0.2 + bob); ctx.lineTo(px - u * 0.18 + sw, py + u * 0.9); ctx.moveTo(px + u * 0.18, py + u * 0.2 + bob); ctx.lineTo(px + u * 0.18 - sw, py + u * 0.9); ctx.stroke();
      ctx.fillStyle = f.pal.body; ctx.fillRect(px - u * 0.4, py - u * 0.55 + bob, u * 0.8, u * 0.85);
      ctx.fillStyle = f.pal.skin; ctx.beginPath(); ctx.arc(px, py - u * 0.85 + bob, u * 0.4, 0, 7); ctx.fill();
      ctx.fillStyle = f.pal.hair; ctx.beginPath(); ctx.arc(px, py - u * 0.95 + bob, u * 0.42, Math.PI, 0); ctx.fill();
      const firing = time - f.atk < 0.25;
      ctx.strokeStyle = f.pal.accent; ctx.lineWidth = u * 0.16; ctx.beginPath(); ctx.moveTo(px, py - u * 0.2 + bob); ctx.lineTo(px + f.face * u * 0.9, py - u * 0.25 + bob); ctx.stroke();
      if (firing && Math.floor(time * 18) % 2 === 0) { ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(px + f.face * u * 1.15, py - u * 0.25 + bob, u * 0.22, 0, 7); ctx.fill(); }
      if (f.me) { ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(px, py + u * 0.9, u * 0.9, u * 0.35, 0, 0, 7); ctx.stroke(); }
      ctx.font = `bold ${Math.max(9, Math.round(s * 0.26))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.fillStyle = f.me ? '#ffd25a' : '#8fd4ff';
      ctx.strokeText(f.name, px, py - u * 1.5); ctx.fillText(f.name, px, py - u * 1.5);
    };

    const draw = () => {
      const { s, ox, oy } = geo();
      ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, h);
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
      // tường
      rect(ox, oy, C * s, R * s, layout.wall);
      rect(ox, oy, C * s, s, layout.wallTop);
      rect(ox, oy, s, R * s, layout.wallTop); rect(ox + (C - 1) * s, oy, s, R * s, layout.wallTop);
      // sàn
      for (let y = 1; y < R; y++) for (let x = 1; x < C - 1; x++) {
        const a = (x + y) % 2 === 0;
        if (layout.pattern === 'wood') { rect(ox + x * s, oy + y * s, s, s, y % 2 ? layout.floorA : layout.floorB); rect(ox + x * s, oy + y * s, s, 1, 'rgba(0,0,0,.18)'); }
        else if (layout.pattern === 'dirt') { rect(ox + x * s, oy + y * s, s, s, a ? layout.floorA : layout.floorB); }
        else { rect(ox + x * s, oy + y * s, s, s, a ? layout.floorA : layout.floorB); rect(ox + x * s, oy + y * s, s, 1, 'rgba(0,0,0,.08)'); rect(ox + x * s, oy + y * s, 1, s, 'rgba(0,0,0,.08)'); }
      }
      // thảm cửa
      rect(ox + 4 * s, oy + (R - 1) * s, 4 * s, s, 'rgba(60,40,20,.45)');
      ctx.font = `${Math.round(s * 0.34)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff8';
      ctx.fillText('⬇ Cửa ra', ox + 6 * s, oy + (R - 0.5) * s);
      ctx.font = `bold ${Math.round(s * 0.5)}px system-ui, sans-serif`; ctx.fillStyle = '#ffffffcc';
      ctx.fillText(layout.name, ox + (C * s) / 2, oy + s / 2);
      // đồ vật + đồ nhặt được (sắp xếp theo y để che khuất đúng)
      const spotOf = new Map(spotsRef.current.map((sp, i) => [sp.prop, i]));
      const items: { y: number; f: () => void }[] = [];
      for (const p of layout.props) items.push({ y: p.y + p.h - 0.01, f: () => { const i = spotOf.get(p); drawProp(p, s, ox, oy, i !== undefined && ph === 'loot' && !spotsRef.current[i]!.done ? 1 : 0); } });
      for (const f of fighters) items.push({ y: f.y, f: () => drawPerson(f, s, ox, oy) });
      for (const m of mons) items.push({ y: m.y, f: () => {
        const px = ox + m.x * s, py = oy + m.y * s, a = m.dead ? Math.max(0, 1 - m.dead / 0.8) : 1; if (a <= 0) return;
        ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(px, py + s * 0.3, s * 0.3, s * 0.1, 0, 0, 7); ctx.fill();
        ctx.font = `${Math.round(s * 0.85)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const jig = m.hit > 0 ? (Math.random() - 0.5) * 4 : 0;
        ctx.fillText(m.icon, px + jig, py - s * 0.1 + Math.sin(time * 6 + m.x) * 2);
        if (!m.dead) { rect(px - s * 0.35, py - s * 0.68, s * 0.7, 4, '#000a'); rect(px - s * 0.35, py - s * 0.68, s * 0.7 * Math.max(0, m.hp), 4, '#e0574a'); }
        ctx.globalAlpha = 1;
      } });
      items.sort((a, b) => a.y - b.y).forEach((o) => o.f());
      // biểu tượng nhặt đồ nổi trên kệ
      if (ph === 'loot') for (const sp of spotsRef.current) {
        if (sp.done) continue;
        const cx = ox + (sp.prop.x + sp.prop.w / 2) * s, cy = oy + sp.prop.y * s - s * 0.1 + Math.sin(time * 4 + sp.prop.x) * 3;
        ctx.fillStyle = 'rgba(10,14,10,.85)'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.36, 0, 7); ctx.fill(); ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2; ctx.stroke();
        ctx.font = `${Math.round(s * 0.4)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
        ctx.fillText(sp.items.length > 1 ? '🎁' : sp.items[0]!.icon, cx, cy + 1);
      }
      // chữ nổi
      ctx.font = `bold ${Math.max(11, Math.round(s * 0.34))}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const p of pops) {
        if (p.t < 0) continue;
        ctx.globalAlpha = Math.max(0, 1 - p.t / 1.4); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.fillStyle = p.color;
        const px = ox + p.x * s, py = oy + (p.y - p.t * 0.8) * s; ctx.strokeText(p.text, px, py); ctx.fillText(p.text, px, py); ctx.globalAlpha = 1;
      }
      ctx.restore();
    };
    const loop = (t: number) => { const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; step(dt); draw(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);

    const click = (e: PointerEvent) => {
      if (ph !== 'loot') return;
      const r = canvas.getBoundingClientRect(), { s, ox, oy } = geo();
      const tx = (e.clientX - r.left - ox) / s, ty = (e.clientY - r.top - oy) / s;
      let best = -1, bd = 1.1;
      spotsRef.current.forEach((sp, i) => {
        if (sp.done) return;
        const dx = Math.max(sp.prop.x - tx, 0, tx - (sp.prop.x + sp.prop.w)), dy = Math.max(sp.prop.y - 0.6 - ty, 0, ty - (sp.prop.y + sp.prop.h));
        const d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = i; }
      });
      if (best < 0) {
        // Bấm vào sàn: nhân vật của bạn đi tới đó.
        const gx = tile(tx, C), gy = tile(ty, R); if (free(gx, gy)) fighters[0]!.path = bfs(tile(fighters[0]!.x, C), tile(fighters[0]!.y, R), (x, y) => x === gx && y === gy);
        return;
      }
      const sp = spotsRef.current[best]!, me = fighters[0]!;
      me.path = bfs(tile(me.x, C), tile(me.y, R), (x, y) => free(x, y) && x >= sp.prop.x - 1 && x <= sp.prop.x + sp.prop.w && y >= sp.prop.y - 1 && y <= sp.prop.y + sp.prop.h);
      collect(best);
    };
    canvas.addEventListener('pointerdown', click);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener('pointerdown', click); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leave = () => {
    const n = spotsRef.current.filter((s) => !s.done).length;
    if (n > 0) toast('Đồ chưa nhặt đã được tự động bỏ vào kho', 'info');
    onLeave();
  };
  const def = POI_KIND[poi.kind];
  return (
    <div className="scene">
      <div className="scene-top">
        <b>{poi.icon ?? def.icon} {poi.name}</b>
        <span className="muted small">
          {phase === 'fight' ? `⚔️ Đang giao tranh · còn ${alive} quái · ${weapon.icon} ${weapon.name}` : spots.length ? `🔦 Bấm vào ô phát sáng để lục đồ (${left} còn lại)` : 'Không còn gì để nhặt'}
        </span>
      </div>
      <div className="scene-view" ref={box}><canvas ref={cv} /></div>
      <div className="scene-bar">
        {phase === 'loot' && left > 0 && <button className="btn" onClick={() => api.current.collect('all')}>🎒 Nhặt hết</button>}
        <button className="btn primary grow" onClick={leave}>🚪 Rời địa điểm</button>
      </div>
    </div>
  );
}

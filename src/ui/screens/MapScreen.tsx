import { useEffect, useRef, useState } from 'react';
import { RESOURCES } from '@/data/resources';
import { getWeapon } from '@/data/weapons';
import { BALANCE, ZONES } from '@/core/balance';
import { POI_KIND, type Poi, TERRAIN, TERRITORIES, TERRITORY_MAP, WORLD, ZONE_MAP, idx, zoneAt } from '@/data/worldMap';
import { TERRITORY } from '@/core/balance';
import { PoiInterior } from '@/ui/components/PoiInterior';
import { PoiScene } from '@/ui/components/PoiScene';
import { SquadPicker } from '@/ui/components/SquadPicker';
import type { Friend } from '@/services/remote/types';
import { StrategicSheet, TerritoryPanel } from '@/ui/components/TerritoryPanel';
import { inMyTerritory, myAllianceName } from '@/systems/territory';
import { chatService, worldMapService } from '@/services';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { fxRadioTrip } from '@/systems/buildings';
import { dangerOf, distanceOf, isExplored, skullsOf, stockOf, tripEnergy, tripSec } from '@/systems/worldmap';
import type { WorldState } from '@/core/types';

const TERRAIN_COLOR = ['#1d2a1f', '#2a2c2a', '#15321b', '#12283a'];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

interface View { cx: number; cy: number; zoom: number; vx: number; vy: number }
const MIN_ZOOM = 8, MAX_ZOOM = 90, MINI = 112;
interface Live { squadSize: number; pois: readonly Poi[]; world: WorldState; selId: string | null; myAlliance: string | null; myName: string; onHome: () => void; onSelect: (id: string | null) => void }

/** Bản đồ thế giới 2D vẽ bằng Canvas: kéo để di chuyển, chụm/lăn chuột để zoom, bấm để chọn. */
export function MapScreen() {
  const world = useGame((g) => g.world);
  const day = useGame((g) => g.day);
  const energy = useGame((g) => g.energy);
  const act = useActions();
  const terr = useGame((g) => g.territory);
  const [panel, setPanel] = useState(false);
  const [scoutOpen, setScoutOpen] = useState(false);
  const setTab = useUiStore((s) => s.setTab);
  const [pois, setPois] = useState<readonly Poi[]>([]);
  const [selId, setSelId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ cx: WORLD.home.x + 0.5, cy: WORLD.home.y + 0.5, zoom: 38, vx: 0, vy: 0 });
  const live = useRef<Live>(null!);
  live.current = { squadSize: 1 + (world.march?.squad?.length ?? 0), pois, world, selId, myAlliance: terr.allianceId, myName: myAllianceName(terr), onHome: () => setTab('base'), onSelect: setSelId };

  useEffect(() => {
    let alive = true;
    void worldMapService.getPois().then((p) => alive && setPois(p));
    const t = setInterval(() => setNow(Date.now()), 500);
    void act.syncTerritory();
    const t2 = setInterval(() => void act.syncTerritory(), 60_000);
    return () => { alive = false; clearInterval(t); clearInterval(t2); };
  }, [act]);

  // Đến nơi thì tự nhận kết quả.
  const march = world.march;
  const target = march ? pois.find((p) => p.id === march.poiId) : undefined;
  // Tới nơi: hiện bảng "Bên trong địa điểm", người chơi bấm "Vào trong" mới giao tranh.
  const arrived = !!march && !!target && now >= march.endsAt;
  const [peek, setPeek] = useState<Poi | null>(null);
  const [hideArrival, setHideArrival] = useState(false);
  const [scene, setScene] = useState<{ poi: Poi; squad: Friend[] } | null>(null);
  const [pick, setPick] = useState<Poi | null>(null);
  const allianceId = terr.allianceId;
  const enter = (p: Poi) => {
    const ids = march?.squad ?? [];
    void (ids.length && allianceId ? chatService.allianceRoster(allianceId) : Promise.resolve([] as Friend[])).then((r) => {
      act.finishTrip(p);
      setScene({ poi: p, squad: r.filter((m) => ids.includes(m.id)) });
    });
  };
  useEffect(() => { if (!march) setHideArrival(false); }, [march]);

  useEffect(() => {
    const canvas = cv.current!, box = wrap.current!, ctx = canvas.getContext('2d')!, mc = mini.current!, mctx = mc.getContext('2d')!;
    const v = view.current;
    let w = 1, h = 1, raf = 0;
    const fit = () => {
      const r = box.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Chặn cứng: không bao giờ để canvas vượt 4096px mỗi chiều, và chỉ đặt lại khi kích thước thật sự đổi.
      w = Math.min(r.width, 4096 / dpr); h = Math.min(r.height, 4096 / dpr);
      const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== cw) canvas.width = cw;
      if (canvas.height !== ch) canvas.height = ch;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box);
    const clamp = () => {
      v.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, v.zoom));
      v.cx = Math.max(0, Math.min(WORLD.cols, v.cx)); v.cy = Math.max(0, Math.min(WORLD.rows, v.cy));
    };
    const toScreen = (x: number, y: number) => [(x - v.cx) * v.zoom + w / 2, (y - v.cy) * v.zoom + h / 2] as const;
    const toWorld = (sx: number, sy: number) => [(sx - w / 2) / v.zoom + v.cx, (sy - h / 2) / v.zoom + v.cy] as const;

    // Minimap: vẽ sẵn ra canvas phụ, chỉ vẽ lại khi vùng khám phá đổi.
    mc.width = MINI; mc.height = MINI;
    const off = document.createElement('canvas'); off.width = WORLD.cols; off.height = WORLD.rows;
    const octx = off.getContext('2d')!;
    let offFor: readonly number[] | null = null;
    const buildMini = (explored: readonly number[]) => {
      const set = new Set(explored);
      for (let y = 0; y < WORLD.rows; y++) for (let x = 0; x < WORLD.cols; x++) {
        octx.fillStyle = ZONES[ZONE_MAP[idx(x, y)]].color; octx.globalAlpha = set.has(idx(x, y)) ? 0.85 : 0.18;
        octx.fillRect(x, y, 1, 1);
        const o = TERRITORY_MAP[idx(x, y)];
        if (o >= 0 && set.has(idx(x, y))) { octx.fillStyle = TERRITORIES[o].color; octx.globalAlpha = 0.55; octx.fillRect(x, y, 1, 1); }
      }
      octx.globalAlpha = 1; offFor = explored;
    };
    const drawMini = () => {
      const L = live.current;
      if (offFor !== L.world.explored) buildMini(L.world.explored);
      const k = MINI / WORLD.cols;
      mctx.imageSmoothingEnabled = false;
      mctx.clearRect(0, 0, MINI, MINI); mctx.drawImage(off, 0, 0, MINI, MINI);
      const [a, b] = toWorld(0, 0), [c, d] = toWorld(w, h);
      mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5; mctx.strokeRect(a * k, b * k, (c - a) * k, (d - b) * k);
      mctx.fillStyle = '#ffd25a'; mctx.beginPath(); mctx.arc((WORLD.home.x + 0.5) * k, (WORLD.home.y + 0.5) * k, 3, 0, 7); mctx.fill();
    };
    const miniGo = (e: PointerEvent) => {
      const r = mc.getBoundingClientRect();
      v.cx = ((e.clientX - r.left) / r.width) * WORLD.cols; v.cy = ((e.clientY - r.top) / r.height) * WORLD.rows; v.vx = v.vy = 0; clamp();
    };
    const miniDown = (e: PointerEvent) => { e.stopPropagation(); mc.setPointerCapture(e.pointerId); miniGo(e); };
    const miniMove = (e: PointerEvent) => { if (mc.hasPointerCapture(e.pointerId)) miniGo(e); };
    mc.addEventListener('pointerdown', miniDown); mc.addEventListener('pointermove', miniMove);

    let seenFor: readonly number[] | null = null, seen = new Set<number>(), sigFor: readonly number[] | null = null, sig = new Set<number>(), lastT = 0;
    const draw = (t: number) => {
      const L = live.current, z = v.zoom;
      // Quán tính khi thả tay kéo
      const dt = Math.min(50, t - lastT || 16); lastT = t;
      if (Math.abs(v.vx) + Math.abs(v.vy) > 0.0005 && ptr.size === 0) {
        v.cx += v.vx * dt; v.cy += v.vy * dt; const f = Math.pow(0.992, dt); v.vx *= f; v.vy *= f; clamp();
      }
      ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, h);
      if (seenFor !== L.world.explored) { seen = new Set(L.world.explored); seenFor = L.world.explored; }
      if (sigFor !== L.world.seen) { sig = new Set(L.world.seen); sigFor = L.world.seen; }
      const [x0, y0] = toWorld(0, 0), [x1, y1] = toWorld(w, h);
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(WORLD.rows - 1, Math.ceil(y1)); y++)
        for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(WORLD.cols - 1, Math.ceil(x1)); x++) {
          const [sx, sy] = toScreen(x, y);
          if (seen.has(idx(x, y))) {
            ctx.fillStyle = TERRAIN_COLOR[TERRAIN[idx(x, y)]];
            ctx.fillRect(sx, sy, z + 0.5, z + 0.5);
            ctx.globalAlpha = 0.16; ctx.fillStyle = ZONES[ZONE_MAP[idx(x, y)]].color;
            ctx.fillRect(sx, sy, z + 0.5, z + 0.5); ctx.globalAlpha = 1;
            if (z > 20) { ctx.strokeStyle = 'rgba(255,255,255,.04)'; ctx.strokeRect(sx, sy, z, z); }
            const o = TERRITORY_MAP[idx(x, y)];
            if (o >= 0) {
              const col = TERRITORIES[o].color, same = (nx: number, ny: number) => nx >= 0 && ny >= 0 && nx < WORLD.cols && ny < WORLD.rows && TERRITORY_MAP[idx(nx, ny)] === o;
              ctx.globalAlpha = 0.2; ctx.fillStyle = col; ctx.fillRect(sx, sy, z + 0.5, z + 0.5); ctx.globalAlpha = 0.95;
              ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
              if (!same(x - 1, y)) { ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + z); }
              if (!same(x + 1, y)) { ctx.moveTo(sx + z, sy); ctx.lineTo(sx + z, sy + z); }
              if (!same(x, y - 1)) { ctx.moveTo(sx, sy); ctx.lineTo(sx + z, sy); }
              if (!same(x, y + 1)) { ctx.moveTo(sx, sy + z); ctx.lineTo(sx + z, sy + z); }
              ctx.stroke(); ctx.globalAlpha = 1;
            }
          } else if (sig.has(idx(x, y))) {
            // Lớp tín hiệu: địa hình mờ, chưa rõ chi tiết.
            ctx.fillStyle = '#0d1114'; ctx.fillRect(sx, sy, z + 0.5, z + 0.5);
            ctx.globalAlpha = 0.22; ctx.fillStyle = TERRAIN_COLOR[TERRAIN[idx(x, y)]]; ctx.fillRect(sx, sy, z + 0.5, z + 0.5); ctx.globalAlpha = 1;
          } else {
            ctx.fillStyle = (x + y) % 2 ? '#0a0d10' : '#080b0e';
            ctx.fillRect(sx, sy, z + 0.5, z + 0.5);
          }
        }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const badge = (x: number, y: number, icon: string, color: string, sel: boolean, dim = false, lv = 0) => {
        const [sx, sy] = toScreen(x + 0.5, y + 0.5), r = Math.max(7, z * 0.38);
        ctx.globalAlpha = dim ? 0.35 : 1;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fillStyle = 'rgba(10,14,10,.85)'; ctx.fill();
        ctx.lineWidth = sel ? 3 : 1.5; ctx.strokeStyle = sel ? '#fff' : color; ctx.stroke();
        ctx.font = `${Math.round(r * 1.1)}px system-ui, sans-serif`; ctx.fillStyle = '#fff'; ctx.fillText(icon, sx, sy + 1);
        if (lv > 0 && z >= 22) { ctx.font = `bold ${Math.round(r * 0.6)}px system-ui, sans-serif`; ctx.fillStyle = '#ffd25a'; ctx.fillText(`Lv${lv}`, sx, sy + r + r * 0.45); }
        ctx.globalAlpha = 1;
      };
      const home = WORLD.home;
      // Đường đi tới đích
      const m = L.world.march, dest = m && L.pois.find((p) => p.id === m.poiId);
      if (m && dest) {
        const [ax, ay] = toScreen(home.x + 0.5, home.y + 0.5), [bx, by] = toScreen(dest.x + 0.5, dest.y + 0.5);
        const f = Math.max(0, Math.min(1, (Date.now() - m.startedAt) / (m.endsAt - m.startedAt)));
        ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(232,201,96,.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
        // Đoàn hành quân: solo hoặc cùng đồng đội liên minh đã rủ, nối đuôi nhau dọc đường đi.
        const size = L.squadSize, len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
        const gap = Math.max(12, z * 0.4), s = Math.max(5, Math.min(9, z * 0.2));
        for (let i = size - 1; i >= 0; i--) {
          const back = i * gap, cx = ax + (bx - ax) * f - ux * back, cy = ay + (by - ay) * f - uy * back + Math.sin(t / 110 + i * 2) * 1.2;
          const col = i === 0 ? '#ffd25a' : ['#8fd4ff', '#9be58a', '#f2a0d8', '#ffb070'][(i - 1) % 4]!;
          ctx.fillStyle = col; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(cx, cy - s * 1.1, s * 0.6, 0, 7); ctx.fill(); ctx.stroke(); // đầu
          ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.5); ctx.lineTo(cx, cy + s * 0.7); ctx.moveTo(cx - s * 0.7, cy); ctx.lineTo(cx + s * 0.7, cy);
          ctx.moveTo(cx, cy + s * 0.7); ctx.lineTo(cx - s * 0.5, cy + s * 1.6); ctx.moveTo(cx, cy + s * 0.7); ctx.lineTo(cx + s * 0.5, cy + s * 1.6);
          ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); // thân + tay chân
        }
        const lx = ax + (bx - ax) * f, ly = ay + (by - ay) * f - s * 3.2, label = size > 1 ? `${size} người` : 'Solo';
        ctx.font = 'bold 11px system-ui, sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.fillStyle = '#ffd25a';
        ctx.strokeText(label, lx, ly); ctx.fillText(label, lx, ly);
      }
      const nowMs = Date.now();
      for (const p of L.pois) {
        if (!sig.has(idx(p.x, p.y)) && !seen.has(idx(p.x, p.y))) continue;
        if (!seen.has(idx(p.x, p.y))) { // chỉ có tín hiệu: "?" mờ
          badge(p.x, p.y, '?', '#8a93a0', p.id === L.selId, true);
          continue;
        }
        const def = POI_KIND[p.kind];
        const tr = p.kind === 'alliance' ? TERRITORIES.find((q) => q.flag.id === p.id) : undefined;
        const shield = inMyTerritory(p.x, p.y, L.myAlliance);
        badge(p.x, p.y, p.icon ?? def.icon, tr?.color ?? def.color, p.id === L.selId, def.attackable && stockOf(L.world, p, nowMs).left <= 0, def.attackable ? p.level : 0);
        const [bx, by] = toScreen(p.x + 0.5, p.y + 0.5);
        if (shield && z >= 14) { ctx.font = `${Math.round(Math.max(9, z * 0.3))}px system-ui, sans-serif`; ctx.fillText('🛡️', bx + z * 0.38, by - z * 0.38); }
        if (tr && z >= 12) {
          ctx.font = `bold ${Math.round(Math.max(9, Math.min(14, z * 0.32)))}px system-ui, sans-serif`;
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.fillStyle = tr.color;
          const label = tr.allianceId === 'mine' ? L.myName : p.name;
          ctx.strokeText(label, bx, by - z * 0.75); ctx.fillText(label, bx, by - z * 0.75);
        }
      }
      // Nhà: điểm sáng nhấp nháy
      const [hx, hy] = toScreen(home.x + 0.5, home.y + 0.5), pulse = 0.5 + 0.5 * Math.sin(t / 380);
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, z * (1.1 + pulse * 0.5));
      g.addColorStop(0, 'rgba(255,225,120,.9)'); g.addColorStop(1, 'rgba(255,225,120,0)');
      ctx.fillStyle = g; ctx.fillRect(hx - z * 2, hy - z * 2, z * 4, z * 4);
      badge(home.x, home.y, '🏠', '#ffd25a', false);
      drawMini();
    };
    const loop = (t: number) => { draw(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);

    // Chuột + cảm ứng qua Pointer Events
    const ptr = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0, lastMove = 0;
    const zoomAt = (sx: number, sy: number, f: number) => {
      const [wx, wy] = toWorld(sx, sy);
      v.zoom *= f; clamp();
      v.cx = wx - (sx - w / 2) / v.zoom; v.cy = wy - (sy - h / 2) / v.zoom; clamp();
    };
    const pos = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const spread = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const down = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, pos(e));
      v.vx = v.vy = 0;
      if (ptr.size === 1) moved = 0;
      if (ptr.size === 2) { pinch = spread(); moved = 99; }
    };
    const move = (e: PointerEvent) => {
      const prev = ptr.get(e.pointerId); if (!prev) return;
      const cur = pos(e); ptr.set(e.pointerId, cur);
      if (ptr.size === 1) {
        moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
        if (moved > 8) {
          const dx = -(cur.x - prev.x) / v.zoom, dy = -(cur.y - prev.y) / v.zoom;
          v.cx += dx; v.cy += dy; clamp();
          const dt = Math.max(1, e.timeStamp - lastMove); lastMove = e.timeStamp;
          v.vx = v.vx * 0.5 + (dx / dt) * 0.5; v.vy = v.vy * 0.5 + (dy / dt) * 0.5;
        }
      } else if (ptr.size === 2) {
        const [a, b] = [...ptr.values()], s = spread();
        if (pinch > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, s / pinch);
        pinch = s;
      }
    };
    const up = (e: PointerEvent) => {
      const was = ptr.size, p = ptr.get(e.pointerId); ptr.delete(e.pointerId);
      if (was !== 1 || !p) return;
      if (moved > 8) { if (e.timeStamp - lastMove > 80) v.vx = v.vy = 0; return; }
      const L = live.current, [wx, wy] = toWorld(p.x, p.y), reach = Math.max(0.7, 22 / v.zoom);
      if (Math.hypot(wx - WORLD.home.x - 0.5, wy - WORLD.home.y - 0.5) < reach) return L.onHome();
      const seen = new Set(L.world.seen);
      let best: Poi | null = null, bd = reach;
      for (const q of L.pois) {
        const d = Math.hypot(wx - q.x - 0.5, wy - q.y - 0.5);
        if (d < bd && seen.has(idx(q.x, q.y))) { best = q; bd = d; }
      }
      L.onSelect(best ? best.id : null);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015)); };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', (e) => ptr.delete(e.pointerId));
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('wheel', wheel); mc.removeEventListener('pointerdown', miniDown); mc.removeEventListener('pointermove', miniMove); };
  }, []);

  const zoomBy = (f: number) => { view.current.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, view.current.zoom * f)); };
  const sel = pois.find((p) => p.id === selId);
  const report = world.report;

  return (
    <div className="wm" ref={wrap}>
      <canvas ref={cv} className="wm-canvas" />
      <div className="wm-tools">
        <button className="btn primary" onClick={() => setTab('base')}>🏠 Về nhà</button>
        <span className="grow" />
        <button className="btn" aria-label="Trinh sát" onClick={() => setScoutOpen((v) => !v)}>🔭</button>
        <button className="btn" aria-label="Lãnh thổ liên minh" onClick={() => { setPanel((v) => !v); setSelId(null); }}>🏛️</button>
        <button className="btn" aria-label="Phóng to" onClick={() => zoomBy(1.3)}>＋</button>
        <button className="btn" aria-label="Thu nhỏ" onClick={() => zoomBy(1 / 1.3)}>－</button>
        <button className="btn" aria-label="Về vị trí nhà" onClick={() => { view.current.cx = WORLD.home.x + 0.5; view.current.cy = WORLD.home.y + 0.5; view.current.vx = view.current.vy = 0; }}>🎯</button>
      </div>

      <canvas ref={mini} className="wm-mini" aria-label="Minimap" />
      {scoutOpen && !march && (
        <div className="wm-sheet">
          <div className="row between"><b>🔭 Trinh sát · ⚡{BALANCE.world.scoutEnergy}</b><button className="btn" aria-label="Đóng" onClick={() => setScoutOpen(false)}>✕</button></div>
          <p className="muted small">Chọn hướng để mở thêm vùng sương mù ở rìa khu đã biết.</p>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {['⬆️ Bắc', '↗️ Đông Bắc', '➡️ Đông', '↘️ Đông Nam', '⬇️ Nam', '↙️ Tây Nam', '⬅️ Tây', '↖️ Tây Bắc'].map((l, i) => (
              <button key={l} className="btn sm" disabled={energy < BALANCE.world.scoutEnergy} onClick={() => act.scout(i)}>{l}</button>
            ))}
          </div>
        </div>
      )}
      <div className="wm-contrib" title="Điểm đóng góp liên minh">🚩 {world.contrib}</div>

      {march && !arrived && (
        <div className="wm-sheet wm-march">
          🚶 Đang đi tới <b>{target?.name ?? '...'}</b> · còn <b>{mmss(Math.max(0, Math.ceil((march.endsAt - now) / 1000)))}</b>
        </div>
      )}
      {arrived && target && (hideArrival
        ? <div className="wm-sheet wm-march">📍 Đã tới <b>{target.name}</b> <button className="btn primary sm" onClick={() => setHideArrival(false)}>Vào trong</button></div>
        : <PoiInterior poi={target} arrived onEnter={() => enter(target)} onClose={() => setHideArrival(true)} />)}
      {peek && <PoiInterior poi={peek} onClose={() => setPeek(null)} />}

      {panel && !sel && !report && !march && (
        <TerritoryPanel
          onClose={() => setPanel(false)}
          onPick={(id) => {
            const p = pois.find((q) => q.id === id);
            if (p) { view.current.cx = p.x + 0.5; view.current.cy = p.y + 0.5; view.current.vx = view.current.vy = 0; }
            setSelId(id); setPanel(false);
          }}
        />
      )}
      {sel && !report && !march && !isExplored(world, sel.x, sel.y) && (
        <UnknownSheet poi={sel} energy={energy} boost={inMyTerritory(sel.x, sel.y, terr.allianceId)} onGo={() => setPick(sel)} onClose={() => setSelId(null)} />
      )}
      {sel && !report && !march && isExplored(world, sel.x, sel.y) && (sel.kind === 'strategic'
        ? <StrategicSheet poi={sel} explored={isExplored(world, sel.x, sel.y)} onClose={() => setSelId(null)} />
        : <PoiSheet poi={sel} day={day} energy={energy} world={world} now={now} boost={inMyTerritory(sel.x, sel.y, terr.allianceId)} onGo={() => setPick(sel)} onPeek={() => setPeek(sel)} onClose={() => setSelId(null)} />)}

      {scene && report && <PoiScene poi={scene.poi} report={report} squad={scene.squad} onLeave={() => { setScene(null); act.dismissReport(); }} />}
      {pick && <SquadPicker poi={pick} onCancel={() => setPick(null)} onGo={(ids) => { act.startTrip(pick, ids); setPick(null); setSelId(null); }} />}

      {report && !scene && (
        <div className="wm-sheet">
          <div className="row between"><b>{report.icon} {report.poiName}</b><span className="muted">{report.zoneName ?? 'Kết quả'}</span></div>
          <p>⚔️ Giao tranh: thắng {report.wins}/{report.fights}</p>
          <p>{report.hpLost > 0 ? `❤️ Mất ${report.hpLost} máu` : '❤️ Không bị thương'}</p>
          <p>
            {Object.entries(report.loot).map(([id, n]) => `${RESOURCES[id as keyof typeof RESOURCES].icon}${n}`).join(' ') || 'Không nhặt được gì'}
            {report.gold > 0 && ` · 🪙${report.gold}`}
            {report.weapons.map((id) => ` · ${getWeapon(id).icon}${getWeapon(id).name}`).join('')}
          </p>
          {(report.contrib ?? 0) > 0 && <p>🚩 Dọn tổ thành công: +{report.contrib} điểm đóng góp liên minh</p>}
          {(report.strategic ?? 0) > 0 && <p>🏛️ Góp +{report.strategic} điểm cho điểm chiến lược gần đó</p>}
          <button className="btn primary block" onClick={act.dismissReport}>Xong</button>
        </div>
      )}
    </div>
  );
}

function UnknownSheet({ poi, energy, boost, onGo, onClose }: { poi: Poi; energy: number; boost: boolean; onGo: () => void; onClose: () => void }) {
  const radio = useGame(fxRadioTrip), go = POI_KIND[poi.kind].attackable, cost = tripEnergy(poi);
  return (
    <div className="wm-sheet">
      <div className="row between"><b>❓ Tín hiệu chưa rõ</b><button className="btn" aria-label="Đóng" onClick={onClose}>✕</button></div>
      <p className="muted">Cấp và phần thưởng chỉ hiện sau khi bạn đến khám phá.</p>
      <p>Khoảng cách: <b>{Math.round(distanceOf(poi))} ô</b>{go && <> · Thời gian đi: <b>{mmss(tripSec(poi, boost, radio))}</b> · Tốn <b>⚡{cost}</b></>}</p>
      {go ? <button className="btn primary block" disabled={energy < cost} onClick={onGo}>{energy < cost ? 'Hết năng lượng' : `Chọn đoàn & xuất phát  ⚡−${cost}`}</button> : <p className="small" style={{ color: 'var(--warn)' }}>Cần đến gần để khám phá.</p>}
    </div>
  );
}

function PoiSheet({ poi, day, energy, world, now, boost, onGo, onPeek, onClose }: { poi: Poi; onPeek: () => void; boost: boolean; day: number; energy: number; world: WorldState; now: number; onGo: () => void; onClose: () => void }) {
  const radio = useGame(fxRadioTrip);
  const def = POI_KIND[poi.kind];
  const danger = dangerOf(poi, day);
  const cost = tripEnergy(poi);
  const icons = [...new Set(def.loot.map((l) => RESOURCES[l.resource].icon))].join(' ');
  const locked = day < def.minDay;
  const zone = zoneAt(poi.x, poi.y);
  const stock = stockOf(world, poi, now);
  const empty = stock.left <= 0;
  return (
    <div className="wm-sheet">
      <div className="row between">
        <b>{def.icon} {poi.name}{def.attackable && <span className="muted"> · Lv{poi.level}</span>}</b>
        <button className="btn" aria-label="Đóng" onClick={onClose}>✕</button>
      </div>
      <p className="muted">{def.desc}</p>
      {boost && <p className="small">🛡️ Lãnh thổ liên minh: đi nhanh hơn {Math.round(TERRITORY.tripCut * 100)}%, điểm hồi nhanh hơn {Math.round(TERRITORY.respawnCut * 100)}%.</p>}
      <p><span style={{ color: zone.color }}>■</span> {zone.name} · Cấp khu {zone.level}</p>
      {def.attackable ? (
        <>
          <p>Độ nguy hiểm (Ngày {day}): <span className="danger-skulls">{'☠'.repeat(skullsOf(danger))}</span></p>
          <p>Phần thưởng: {icons}{def.gold[1] > 0 && ' 🪙 🚩'}{def.weaponDropChance >= 0.08 && ' ⚔️'}</p>
          <p>{poi.kind === 'nest' ? 'Tổ quái' : 'Còn lại'}: <b>{stock.left}/{stock.max}</b>{empty && <> · hồi sau <b>{mmss(Math.max(0, Math.ceil((stock.readyAt - now) / 1000)))}</b></>}</p>
          <p>Thời gian đi: <b>{mmss(tripSec(poi, boost, radio))}</b> · Tốn <b>⚡{cost}</b></p>
          <button className="btn block" onClick={onPeek}>🔍 Xem bên trong · Rủ liên minh</button>
          {locked ? (
            <div className="small" style={{ color: 'var(--warn)' }}>🔒 Mở khóa ở Ngày {def.minDay}</div>
          ) : (
            <button className="btn primary block" disabled={empty || energy < cost} onClick={onGo}>
              {empty ? 'Đã cạn' : energy < cost ? 'Hết năng lượng' : `Chọn đoàn & xuất phát  ⚡−${cost}`}
            </button>
          )}
        </>
      ) : null}
    </div>
  );
}

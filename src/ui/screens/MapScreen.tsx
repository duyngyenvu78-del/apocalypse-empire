import { useEffect, useRef, useState } from 'react';
import { RESOURCES } from '@/data/resources';
import { getWeapon } from '@/data/weapons';
import { POI_KIND, type Poi, TERRAIN, WORLD, idx } from '@/data/worldMap';
import { worldMapService } from '@/services';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { dangerOf, isExplored, skullsOf, tripEnergy, tripSec } from '@/systems/worldmap';
import type { WorldState } from '@/core/types';

const TERRAIN_COLOR = ['#1d2a1f', '#2a2c2a', '#15321b', '#12283a'];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

interface View { cx: number; cy: number; zoom: number }
interface Live { pois: readonly Poi[]; world: WorldState; selId: string | null; onHome: () => void; onSelect: (id: string | null) => void }

/** Bản đồ thế giới 2D vẽ bằng Canvas: kéo để di chuyển, chụm/lăn chuột để zoom, bấm để chọn. */
export function MapScreen() {
  const world = useGame((g) => g.world);
  const day = useGame((g) => g.day);
  const energy = useGame((g) => g.energy);
  const act = useActions();
  const setTab = useUiStore((s) => s.setTab);
  const [pois, setPois] = useState<readonly Poi[]>([]);
  const [selId, setSelId] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ cx: WORLD.home.x + 0.5, cy: WORLD.home.y + 0.5, zoom: 38 });
  const live = useRef<Live>(null!);
  live.current = { pois, world, selId, onHome: () => setTab('base'), onSelect: setSelId };

  useEffect(() => {
    let alive = true;
    void worldMapService.getPois().then((p) => alive && setPois(p));
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => { alive = false; clearInterval(t); };
  }, []);

  // Đến nơi thì tự nhận kết quả.
  const march = world.march;
  const target = march ? pois.find((p) => p.id === march.poiId) : undefined;
  useEffect(() => {
    if (march && target && now >= march.endsAt) act.finishTrip(target);
  }, [now, march, target, act]);

  useEffect(() => {
    const canvas = cv.current!, box = wrap.current!, ctx = canvas.getContext('2d')!;
    const v = view.current;
    let w = 1, h = 1, raf = 0;
    const fit = () => {
      const r = box.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      w = r.width; h = r.height;
      canvas.width = Math.max(1, Math.round(w * dpr)); canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box);
    const clamp = () => {
      v.zoom = Math.max(16, Math.min(90, v.zoom));
      v.cx = Math.max(0, Math.min(WORLD.cols, v.cx)); v.cy = Math.max(0, Math.min(WORLD.rows, v.cy));
    };
    const toScreen = (x: number, y: number) => [(x - v.cx) * v.zoom + w / 2, (y - v.cy) * v.zoom + h / 2] as const;
    const toWorld = (sx: number, sy: number) => [(sx - w / 2) / v.zoom + v.cx, (sy - h / 2) / v.zoom + v.cy] as const;

    const draw = (t: number) => {
      const L = live.current, z = v.zoom;
      ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, h);
      const seen = new Set(L.world.explored);
      const [x0, y0] = toWorld(0, 0), [x1, y1] = toWorld(w, h);
      for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(WORLD.rows - 1, Math.ceil(y1)); y++)
        for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(WORLD.cols - 1, Math.ceil(x1)); x++) {
          const [sx, sy] = toScreen(x, y);
          if (seen.has(idx(x, y))) {
            ctx.fillStyle = TERRAIN_COLOR[TERRAIN[idx(x, y)]];
            ctx.fillRect(sx, sy, z + 0.5, z + 0.5);
            ctx.strokeStyle = 'rgba(255,255,255,.04)'; ctx.strokeRect(sx, sy, z, z);
          } else {
            ctx.fillStyle = (x + y) % 2 ? '#0a0d10' : '#080b0e';
            ctx.fillRect(sx, sy, z + 0.5, z + 0.5);
          }
        }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const badge = (x: number, y: number, icon: string, color: string, sel: boolean) => {
        const [sx, sy] = toScreen(x + 0.5, y + 0.5), r = z * 0.38;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fillStyle = 'rgba(10,14,10,.85)'; ctx.fill();
        ctx.lineWidth = sel ? 3 : 1.5; ctx.strokeStyle = sel ? '#fff' : color; ctx.stroke();
        ctx.font = `${Math.round(r * 1.1)}px system-ui, sans-serif`; ctx.fillStyle = '#fff'; ctx.fillText(icon, sx, sy + 1);
      };
      const home = WORLD.home;
      // Đường đi tới đích
      const m = L.world.march, dest = m && L.pois.find((p) => p.id === m.poiId);
      if (m && dest) {
        const [ax, ay] = toScreen(home.x + 0.5, home.y + 0.5), [bx, by] = toScreen(dest.x + 0.5, dest.y + 0.5);
        const f = Math.max(0, Math.min(1, (Date.now() - m.startedAt) / (m.endsAt - m.startedAt)));
        ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(232,201,96,.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(ax + (bx - ax) * f, ay + (by - ay) * f, 5, 0, 7); ctx.fillStyle = '#ffd25a'; ctx.fill();
      }
      for (const p of L.pois) {
        if (!seen.has(idx(p.x, p.y))) continue;
        const def = POI_KIND[p.kind];
        if (p.kind === 'alliance') {
          const [sx, sy] = toScreen(p.x + 0.5, p.y + 0.5);
          ctx.beginPath(); ctx.arc(sx, sy, z * 2, 0, 7); ctx.fillStyle = 'rgba(138,123,224,.14)'; ctx.fill();
          ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(138,123,224,.6)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
        }
        badge(p.x, p.y, def.icon, def.color, p.id === L.selId);
      }
      // Nhà: điểm sáng nhấp nháy
      const [hx, hy] = toScreen(home.x + 0.5, home.y + 0.5), pulse = 0.5 + 0.5 * Math.sin(t / 380);
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, z * (1.1 + pulse * 0.5));
      g.addColorStop(0, 'rgba(255,225,120,.9)'); g.addColorStop(1, 'rgba(255,225,120,0)');
      ctx.fillStyle = g; ctx.fillRect(hx - z * 2, hy - z * 2, z * 4, z * 4);
      badge(home.x, home.y, '🏠', '#ffd25a', false);
    };
    const loop = (t: number) => { draw(t); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);

    // Chuột + cảm ứng qua Pointer Events
    const ptr = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0;
    const pos = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const spread = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const down = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, pos(e));
      if (ptr.size === 1) moved = 0;
      if (ptr.size === 2) { pinch = spread(); moved = 99; }
    };
    const move = (e: PointerEvent) => {
      const prev = ptr.get(e.pointerId); if (!prev) return;
      const cur = pos(e); ptr.set(e.pointerId, cur);
      if (ptr.size === 1) {
        moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
        if (moved > 8) { v.cx -= (cur.x - prev.x) / v.zoom; v.cy -= (cur.y - prev.y) / v.zoom; clamp(); }
      } else if (ptr.size === 2) {
        const s = spread(); if (pinch > 0) v.zoom *= s / pinch; pinch = s; clamp();
      }
    };
    const up = (e: PointerEvent) => {
      const was = ptr.size, p = ptr.get(e.pointerId); ptr.delete(e.pointerId);
      if (was !== 1 || moved > 8 || !p) return;
      const L = live.current, [wx, wy] = toWorld(p.x, p.y), reach = Math.max(0.7, 22 / v.zoom);
      if (Math.hypot(wx - WORLD.home.x - 0.5, wy - WORLD.home.y - 0.5) < reach) return L.onHome();
      const seen = new Set(L.world.explored);
      let best: Poi | null = null, bd = reach;
      for (const q of L.pois) {
        const d = Math.hypot(wx - q.x - 0.5, wy - q.y - 0.5);
        if (d < bd && seen.has(idx(q.x, q.y))) { best = q; bd = d; }
      }
      L.onSelect(best ? best.id : null);
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); v.zoom *= Math.exp(-e.deltaY * 0.0015); clamp(); };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', (e) => ptr.delete(e.pointerId));
    canvas.addEventListener('wheel', wheel, { passive: false });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('wheel', wheel); };
  }, []);

  const zoomBy = (f: number) => { view.current.zoom = Math.max(16, Math.min(90, view.current.zoom * f)); };
  const sel = pois.find((p) => p.id === selId);
  const report = world.report;

  return (
    <div className="wm" ref={wrap}>
      <canvas ref={cv} className="wm-canvas" />
      <div className="wm-tools">
        <button className="btn primary" onClick={() => setTab('base')}>🏠 Về nhà</button>
        <span className="grow" />
        <button className="btn" aria-label="Phóng to" onClick={() => zoomBy(1.3)}>＋</button>
        <button className="btn" aria-label="Thu nhỏ" onClick={() => zoomBy(1 / 1.3)}>－</button>
        <button className="btn" aria-label="Về vị trí nhà" onClick={() => { view.current.cx = WORLD.home.x + 0.5; view.current.cy = WORLD.home.y + 0.5; }}>🎯</button>
      </div>

      {march && (
        <div className="wm-sheet wm-march">
          🚶 Đang đi tới <b>{target?.name ?? '...'}</b> · còn <b>{mmss(Math.max(0, Math.ceil((march.endsAt - now) / 1000)))}</b>
        </div>
      )}

      {sel && !report && !march && <PoiSheet poi={sel} day={day} energy={energy} world={world} onGo={() => act.startTrip(sel)} onClose={() => setSelId(null)} />}

      {report && (
        <div className="wm-sheet">
          <div className="row between"><b>{report.icon} {report.poiName}</b><span className="muted">Kết quả</span></div>
          <p>⚔️ Giao tranh: thắng {report.wins}/{report.fights}</p>
          <p>{report.hpLost > 0 ? `❤️ Mất ${report.hpLost} máu` : '❤️ Không bị thương'}</p>
          <p>
            {Object.entries(report.loot).map(([id, n]) => `${RESOURCES[id as keyof typeof RESOURCES].icon}${n}`).join(' ') || 'Không nhặt được gì'}
            {report.gold > 0 && ` · 🪙${report.gold}`}
            {report.weapons.map((id) => ` · ${getWeapon(id).icon}${getWeapon(id).name}`).join('')}
          </p>
          <button className="btn primary block" onClick={act.dismissReport}>Xong</button>
        </div>
      )}
    </div>
  );
}

function PoiSheet({ poi, day, energy, world, onGo, onClose }: { poi: Poi; day: number; energy: number; world: WorldState; onGo: () => void; onClose: () => void }) {
  const def = POI_KIND[poi.kind];
  const danger = dangerOf(poi, day);
  const cost = tripEnergy(poi);
  const icons = [...new Set(def.loot.map((l) => RESOURCES[l.resource].icon))].join(' ');
  const locked = day < def.minDay;
  return (
    <div className="wm-sheet">
      <div className="row between">
        <b>{def.icon} {poi.name}</b>
        <button className="btn" aria-label="Đóng" onClick={onClose}>✕</button>
      </div>
      <p className="muted">{def.desc}</p>
      {def.attackable ? (
        <>
          <p>Độ nguy hiểm (Ngày {day}): <span className="danger-skulls">{'☠'.repeat(skullsOf(danger))}</span></p>
          <p>Phần thưởng: {icons}{def.gold[1] > 0 && ' 🪙'}{def.weaponDropChance >= 0.08 && ' ⚔️'}</p>
          <p>Thời gian đi: <b>{mmss(tripSec(poi))}</b> · Tốn <b>⚡{cost}</b></p>
          {locked ? (
            <div className="small" style={{ color: 'var(--warn)' }}>🔒 Mở khóa ở Ngày {def.minDay}</div>
          ) : (
            <button className="btn primary block" disabled={energy < cost || !isExplored(world, poi.x, poi.y)} onClick={onGo}>
              {energy < cost ? 'Hết năng lượng' : `Xuất phát  ⚡−${cost}`}
            </button>
          )}
        </>
      ) : null}
    </div>
  );
}

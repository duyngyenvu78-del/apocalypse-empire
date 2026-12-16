import { getOutfit } from '@/data/characters';
import { appearanceOf, type Appearance } from '@/systems/appearance';
import { drawCharacter } from '@/game/characterRenderer';
import { useEffect, useRef, useState } from 'react';
import { playSfx } from '@/audio/audio';
import { RESOURCES } from '@/data/resources';
import { getWeapon } from '@/data/weapons';
import { BALANCE, RAID, ZONES } from '@/core/balance';
import { BLOCK, OFFLINE_POIS, POI_KIND, type Poi, ROAD, TERRAIN, TERRITORIES, TERRITORY_MAP, WORLD, ZONE_MAP, cellHash, idx, routeFrom, routeTo, zoneAt } from '@/data/worldMap';
import { lightAt } from '@/systems/clock';
import { TERRITORY } from '@/core/balance';
import { PoiInterior } from '@/ui/components/PoiInterior';
import { PoiScene } from '@/ui/components/PoiScene';
import { RaidPrep } from '@/ui/components/RaidPrep';
import { RaidScene } from '@/ui/components/RaidScene';
import { hasRaid, type RaidKind } from '@/data/raids';
import { SquadPicker } from '@/ui/components/SquadPicker';
import type { Friend } from '@/services/remote/types';
import { StrategicSheet, TerritoryPanel } from '@/ui/components/TerritoryPanel';
import { inMyTerritory, myAllianceName } from '@/systems/territory';
import { chatService, worldMapService } from '@/services';
import { useActions, useGame, useGameStore } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { fxRadioTrip } from '@/systems/buildings';
import { HOME_ID, dangerOf, distanceOf, isAtHome, isExplored, parseCell, partyOf, skullsOf, stockOf, tripEnergy, tripSec } from '@/systems/worldmap';
import type { WorldState } from '@/core/types';
import { getDpr, isWeakDevice } from '../format';
import type { PlanetHandle } from '@/ui/three/planet';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

interface View { cx: number; cy: number; zoom: number; vx: number; vy: number }
const MINI = 112;
interface Live { me: { col: string; aura: string | null; A: Appearance }; day: number; cell: { x: number; y: number } | null; onPick: (id: string | null, cell: { x: number; y: number } | null) => void; squadSize: number; pois: readonly Poi[]; world: WorldState; selId: string | null; myAlliance: string | null; myName: string; onHome: () => void }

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
  const [cell, setCell] = useState<{ x: number; y: number } | null>(null);
  const tipEl = useRef<HTMLDivElement>(null);
  const endedRef = useRef(false);
  const [now, setNow] = useState(Date.now());
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ cx: WORLD.home.x + 0.5, cy: WORLD.home.y + 0.5, zoom: BALANCE.mapFx.zoomStart, vx: 0, vy: 0 });
  const live = useRef<Live>(null!);
  // Chế độ hành tinh (Three.js, nạp lười): 'on' → 'fade' (crossfade) → 'off' (bản đồ phẳng). Đồ họa Thấp/không WebGL → luôn phẳng.
  // Mặc định (và hiện chỉ có) bản đồ phẳng 2D toàn màn hình; quả cầu 3D đã được ẩn. Mã hành tinh giữ lại nhưng không bao giờ bật.
  const [pl, setPl] = useState<'on' | 'fade' | 'off'>('off');
  const planetEl = useRef<HTMLDivElement>(null);
  const planetH = useRef<PlanetHandle | null>(null);
  const planetOn = useRef(false); planetOn.current = pl === 'on';
  const planetStart = useRef<{ x: number; y: number; mode: 'space' | 'out' }>({ x: WORLD.home.x + 0.5, y: WORLD.home.y + 0.5, mode: 'space' });
  const fadeT = useRef(0);
  const planetUp = pl !== 'off';
  useEffect(() => {
    if (!planetUp) return;
    let dead = false;
    void import('@/ui/three/planet').then((m) => {
      if (dead || !planetEl.current) return;
      try {
        planetH.current = m.createPlanet({
          container: planetEl.current, mode: planetStart.current.mode, start: planetStart.current, weak: isWeakDevice(),
          getData: () => { const L = live.current; return { explored: L.world.explored, seen: L.world.seen, pois: L.pois, party: partyOf(L.world), allianceId: L.myAlliance, cycleT: useGameStore.getState().game.cycle.t }; },
          onPick: (id) => { playSfx('select'); live.current.onPick(id, null); },
          onHome: () => live.current.onHome(),
          onNear: (c) => {
            const v = view.current; v.cx = c.x; v.cy = c.y; v.zoom = Math.max(BALANCE.mapFx.zoomMin, Math.min(BALANCE.mapFx.zoomMax, c.zoom)); v.vx = v.vy = 0;
            setPl('fade'); fadeT.current = window.setTimeout(() => setPl('off'), 650);
          },
        });
      } catch { setPl('off'); }
    }, () => setPl('off'));
    return () => { dead = true; planetH.current?.dispose(); planetH.current = null; };
  }, [planetUp]);
  useEffect(() => () => clearTimeout(fadeT.current), []);
  const heroA = useGame((g) => g);
  const A = appearanceOf(heroA), ofId = A.outfitId;
  live.current = { me: { col: A.pal.accent, aura: getOutfit(ofId)?.fx.aura ?? null, A }, squadSize: 1 + (world.march?.squad?.length ?? 0), pois, world, selId, myAlliance: terr.allianceId, myName: myAllianceName(terr), onHome: () => setTab('base'), day, cell, onPick: (id, c) => { setSelId(id); setCell(c); } };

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
  const returning = march?.poiId === HOME_ID;
  const walkCell = march ? parseCell(march.poiId) : null;
  const target = march ? pois.find((p) => p.id === march.poiId) : undefined;
  useEffect(() => {
    if (march && (walkCell || returning) && now >= march.endsAt && !endedRef.current) { endedRef.current = true; act.endWalk(); }
    if (!march) endedRef.current = false;
  }, [march, walkCell, returning, now, act]);
  // Tới nơi: hiện bảng "Bên trong địa điểm", người chơi bấm "Vào trong" mới giao tranh.
  const arrived = !!march && !!target && now >= march.endsAt;
  const [peek, setPeek] = useState<Poi | null>(null);
  const [hideArrival, setHideArrival] = useState(false);
  const [scene, setScene] = useState<{ poi: Poi; squad: Friend[] } | null>(null);
  const [pick, setPick] = useState<Poi | null>(null);
  /** Chế độ Tiêu diệt Zombie: `items` = null khi đang ở màn chuẩn bị, mảng vật phẩm khi đang chơi. */
  const [raid, setRaid] = useState<{ poi: Poi; items: string[] | null } | null>(null);
  const allianceId = terr.allianceId;
  const enter = (p: Poi) => {
    const ids = march?.squad ?? [];
    void (ids.length && allianceId ? chatService.allianceRoster(allianceId) : Promise.resolve([] as Friend[])).then((r) => {
      act.finishTrip(p);
      setScene({ poi: p, squad: r.filter((m) => ids.includes(m.id)) });
    });
  };
  useEffect(() => { if (!march) setHideArrival(false); }, [march]);
  // Đội đang đi: bước chân đều; tới nơi: tiếng đến nơi (một lần mỗi chuyến).
  const walking = !!march && now < march.endsAt;
  useEffect(() => {
    if (!walking) return;
    const id = setInterval(() => playSfx('step'), 420);
    return () => clearInterval(id);
  }, [walking]);
  const marchKey = march ? `${march.poiId}@${march.startedAt}` : '';
  const arrivedFor = useRef('');
  useEffect(() => {
    if (arrived && arrivedFor.current !== marchKey) { arrivedFor.current = marchKey; playSfx('arrive'); }
  }, [arrived, marchKey]);
  // Công trình có chế độ Tiêu diệt Zombie: tới nơi là vào thẳng màn chuẩn bị (không qua bảng "Bên trong địa điểm").
  const raidDoor = arrived && !!target && hasRaid(target.kind) && day >= POI_KIND[target.kind].minDay;
  const raidDoorFor = useRef('');
  useEffect(() => {
    if (!raidDoor || !target || raidDoorFor.current === marchKey) return;
    raidDoorFor.current = marchKey;
    act.arrivePoi(target);
    setRaid({ poi: target, items: null });
  }, [raidDoor, target, marchKey, act]);
  // Bấm vào công trình đang đứng → mở thẳng màn chuẩn bị.
  useEffect(() => {
    const p = selId ? pois.find((q) => q.id === selId) : undefined;
    if (!p || march || raid || !hasRaid(p.kind) || day < POI_KIND[p.kind].minDay) return;
    const at = partyOf(world);
    if (at.x === p.x && at.y === p.y && isExplored(world, p.x, p.y)) { setRaid({ poi: p, items: null }); setSelId(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId]);
  // Báo cho AppShell (đánh dấu tab Bản đồ, khóa tab khác khi đang trong trận).
  const setRaidUi = useUiStore((s) => s.setRaid);
  useEffect(() => { setRaidUi(raid ? (raid.items ? 'play' : 'prep') : null); }, [raid, setRaidUi]);
  useEffect(() => () => setRaidUi(null), [setRaidUi]);

  useEffect(() => {
    const canvas = cv.current!, box = wrap.current!, ctx = canvas.getContext('2d')!, mc = mini.current!, mctx = mc.getContext('2d')!, tip = tipEl.current!;
    const v = view.current, FX = BALANCE.mapFx, CH = FX.chunk, CPX = FX.chunkPx, CELLS = WORLD.cols * WORLD.rows;
    let w = 1, h = 1, raf = 0, need = true, lastDraw = 0, goal: { x: number; y: number } | null = null;
    const ripples: { x: number; y: number; t0: number }[] = [];
    const fit = () => {
      const r = box.getBoundingClientRect(), dpr = getDpr();
      w = Math.min(r.width, 4096 / dpr); h = Math.min(r.height, 4096 / dpr);
      const cw = Math.max(1, Math.round(w * dpr)), ch = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== cw) canvas.width = cw;
      if (canvas.height !== ch) canvas.height = ch;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); need = true;
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box);
    /** Giữ khung nhìn trong biên bản đồ (bản đồ nhỏ hơn màn hình thì căn giữa). */
    const clamp = () => {
      v.zoom = Math.max(FX.zoomMin, Math.min(FX.zoomMax, v.zoom));
      const hw = w / 2 / v.zoom, hh = h / 2 / v.zoom;
      v.cx = hw * 2 >= WORLD.cols ? WORLD.cols / 2 : Math.max(hw, Math.min(WORLD.cols - hw, v.cx));
      v.cy = hh * 2 >= WORLD.rows ? WORLD.rows / 2 : Math.max(hh, Math.min(WORLD.rows - hh, v.cy));
    };
    const toScreen = (x: number, y: number) => [(x - v.cx) * v.zoom + w / 2, (y - v.cy) * v.zoom + h / 2] as const;
    const toWorld = (sx: number, sy: number) => [(sx - w / 2) / v.zoom + v.cx, (sy - h / 2) / v.zoom + v.cy] as const;

    /* ---------- Cache địa hình theo khối (chunk): chỉ vẽ một lần ---------- */
    const chunks = new Map<number, HTMLCanvasElement>();
    const roadAt = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD.cols && y < WORLD.rows && ROAD[idx(x, y)] === 1;
    const buildChunk = (cxk: number, cyk: number): HTMLCanvasElement => {
      const c = document.createElement('canvas'); c.width = c.height = CH * CPX;
      const g = c.getContext('2d')!, x0 = cxk * CH, y0 = cyk * CH;
      g.imageSmoothingEnabled = true;
      for (let y = y0; y < Math.min(WORLD.rows, y0 + CH); y++) for (let x = x0; x < Math.min(WORLD.cols, x0 + CH); x++) {
        const i = idx(x, y), t = TERRAIN[i], px = (x - x0) * CPX, py = (y - y0) * CPX, j = cellHash(x, y, 1), j2 = cellHash(x, y, 2);
        let col: string;
        if (t === 3) col = `hsl(205 ${42 + j * 10}% ${17 + j2 * 6}%)`;
        else if (t === 2) col = `hsl(${128 + j * 14} ${34 + j2 * 10}% ${13 + j * 6}%)`;
        else if (t === 1) col = `hsl(${40 + j * 10} 5% ${19 + j2 * 7}%)`;
        else col = j > 0.55 ? `hsl(${92 + j2 * 20} ${26 + j * 10}% ${17 + j2 * 6}%)` : `hsl(${34 + j2 * 10} ${20 + j * 8}% ${17 + j * 6}%)`;
        g.fillStyle = col; g.fillRect(px, py, CPX + 1, CPX + 1);
        g.globalAlpha = 0.16; g.fillStyle = ZONES[ZONE_MAP[i]].color; g.fillRect(px, py, CPX + 1, CPX + 1); g.globalAlpha = 1;
        if (t === 3) { // gợn nước tĩnh
          g.strokeStyle = 'rgba(160,210,255,.16)'; g.lineWidth = 1.2; g.beginPath();
          for (let k = 0; k < 2; k++) { const wx = px + CPX * (0.15 + 0.5 * cellHash(x, y, 10 + k)), wy = py + CPX * (0.2 + 0.6 * cellHash(x, y, 20 + k)); g.moveTo(wx, wy); g.quadraticCurveTo(wx + 7, wy - 3, wx + 14, wy); }
          g.stroke();
        } else {
          // đốm nhiễu địa hình
          for (let k = 0; k < 3; k++) { g.globalAlpha = 0.07; g.fillStyle = cellHash(x, y, 30 + k) > 0.5 ? '#fff' : '#000'; g.fillRect(px + cellHash(x, y, 40 + k) * CPX, py + cellHash(x, y, 50 + k) * CPX, 3 + 6 * cellHash(x, y, 60 + k), 3 + 5 * cellHash(x, y, 70 + k)); }
          g.globalAlpha = 1;
        }
      }
      // đường nhựa: nối tâm ô đường với 4 ô tiếp theo (vẽ cả ô lân cận khối để liền nét qua biên)
      const seg = (x: number, y: number, nx: number, ny: number, style: string, lw: number, dash: number[]) => {
        g.strokeStyle = style; g.lineWidth = lw; g.setLineDash(dash); g.beginPath();
        g.moveTo((x - x0 + 0.5) * CPX, (y - y0 + 0.5) * CPX); g.lineTo((nx - x0 + 0.5) * CPX, (ny - y0 + 0.5) * CPX); g.stroke();
      };
      g.lineCap = 'round';
      for (const pass of [0, 1]) for (let y = y0 - 1; y <= y0 + CH; y++) for (let x = x0 - 1; x <= x0 + CH; x++) {
        if (!roadAt(x, y)) continue;
        const ns: [number, number][] = [[1, 0], [0, 1], [1, 1], [-1, 1]].filter(([dx, dy]) => roadAt(x + dx, y + dy)) as [number, number][];
        if (!ns.length && !pass) { g.fillStyle = '#2b2d30'; g.beginPath(); g.arc((x - x0 + 0.5) * CPX, (y - y0 + 0.5) * CPX, CPX * 0.2, 0, 7); g.fill(); }
        for (const [dx, dy] of ns) pass ? seg(x, y, x + dx, y + dy, 'rgba(230,200,90,.35)', 1.5, [6, 8]) : seg(x, y, x + dx, y + dy, '#2b2d30', CPX * 0.36, []);
      }
      g.setLineDash([]);
      // vật trang trí rải theo seed: cây, đá, xác xe, đổ nát
      for (let y = y0; y < Math.min(WORLD.rows, y0 + CH); y++) for (let x = x0; x < Math.min(WORLD.cols, x0 + CH); x++) {
        const i = idx(x, y), t = TERRAIN[i], px = (x - x0) * CPX, py = (y - y0) * CPX, r = cellHash(x, y, 80);
        const at = (a: number, b: number) => [px + CPX * (0.15 + 0.7 * cellHash(x, y, a)), py + CPX * (0.15 + 0.7 * cellHash(x, y, b))] as const;
        if (BLOCK[i]) {
          for (let k = 0; k < 4; k++) { const [a, b] = at(90 + k, 95 + k); g.fillStyle = k % 2 ? '#4a4742' : '#3a3834'; g.save(); g.translate(a, b); g.rotate(cellHash(x, y, 100 + k) * 3); g.fillRect(-5, -4, 10 + 4 * k % 3, 8); g.restore(); }
        } else if (t === 2) {
          for (let k = 0; k < 3; k++) { const [a, b] = at(110 + k, 115 + k), s = 6 + 5 * cellHash(x, y, 120 + k);
            g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(a, b + s * 0.8, s, s * 0.35, 0, 0, 7); g.fill();
            g.fillStyle = '#4b3524'; g.fillRect(a - 1.2, b, 2.4, s * 0.8);
            g.fillStyle = `hsl(${120 + 20 * cellHash(x, y, 130 + k)} 40% ${20 + 8 * cellHash(x, y, 140 + k)}%)`; g.beginPath(); g.arc(a, b - s * 0.1, s * 0.75, 0, 7); g.fill(); }
        } else if (t !== 3 && !ROAD[i]) {
          if (r < 0.1) { const [a, b] = at(150, 151); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(a, b + 4, 7, 3, 0, 0, 7); g.fill(); g.fillStyle = '#5b5c58'; g.beginPath(); g.ellipse(a, b, 6, 4.5, 0, 0, 7); g.fill(); g.fillStyle = '#7a7b76'; g.beginPath(); g.ellipse(a - 1.5, b - 1.5, 3, 2, 0, 0, 7); g.fill(); }
          else if (r > 0.965) { const [a, b] = at(160, 161); g.save(); g.translate(a, b); g.rotate((cellHash(x, y, 162) - 0.5) * 1.2); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-9, -2, 20, 12); g.fillStyle = `hsl(${cellHash(x, y, 163) * 30} 25% 28%)`; g.fillRect(-10, -5, 20, 10); g.fillStyle = '#12161a'; g.fillRect(-5, -4, 8, 8); g.fillStyle = '#6a3a2a'; g.fillRect(-10, -5, 4, 2); g.restore(); }
          else if (t === 1 && r < 0.3) { const [a, b] = at(170, 171); g.fillStyle = '#2f2d2a'; g.fillRect(a - 6, b - 5, 12, 10); g.fillStyle = '#44413c'; g.fillRect(a - 6, b - 5, 12, 3); }
        }
      }
      return c;
    };
    const chunkAt = (cxk: number, cyk: number, budget: { n: number }) => {
      const k = cyk * 100 + cxk; let c = chunks.get(k);
      if (!c && budget.n > 0) { budget.n--; c = buildChunk(cxk, cyk); chunks.set(k, c); }
      if (!c) need = true;
      return c;
    };

    /* ---------- Mặt nạ sương mù 3 lớp: chưa biết / tín hiệu / đã khám phá ---------- */
    const fogC = document.createElement('canvas'); fogC.width = WORLD.cols; fogC.height = WORLD.rows;
    const fogX = fogC.getContext('2d')!;
    let seenFor: readonly number[] | null = null, sigFor: readonly number[] | null = null, seen = new Set<number>(), sig = new Set<number>();
    const buildFog = () => {
      const im = fogX.createImageData(WORLD.cols, WORLD.rows);
      for (let i = 0; i < CELLS; i++) { const o = i * 4; im.data[o] = 7; im.data[o + 1] = 10; im.data[o + 2] = 14; im.data[o + 3] = seen.has(i) ? 0 : sig.has(i) ? 190 : 252; }
      fogX.putImageData(im, 0, 0);
    };
    // Mây/sương trôi: sprite tròn mờ vẽ sẵn
    const cloud = document.createElement('canvas'); cloud.width = cloud.height = 128;
    { const g = cloud.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(190,205,215,.5)'); gr.addColorStop(1, 'rgba(190,205,215,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
    const CLOUDS = Array.from({ length: 14 }, (_, i) => ({ x: cellHash(i, 1, 300) * WORLD.cols, y: cellHash(i, 2, 300) * WORLD.rows, s: 6 + cellHash(i, 3, 300) * 9, sp: 0.6 + cellHash(i, 4, 300) }));
    const ZLABEL = ZONES.map((zn, zi) => { let y = 0; for (let yy = 0; yy < WORLD.rows; yy++) if (ZONE_MAP[idx(WORLD.cols >> 1, yy)] === zi) { y = yy; break; } return { name: zn.name, y: y + 1.5, color: zn.color }; });
    const nests = OFFLINE_POIS.filter((p) => p.kind === 'nest');

    /* ---------- Minimap ---------- */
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
      v.cx = ((e.clientX - r.left) / r.width) * WORLD.cols; v.cy = ((e.clientY - r.top) / r.height) * WORLD.rows; v.vx = v.vy = 0; goal = null; clamp(); need = true;
    };
    const miniDown = (e: PointerEvent) => { e.stopPropagation(); mc.setPointerCapture(e.pointerId); miniGo(e); };
    const miniMove = (e: PointerEvent) => { if (mc.hasPointerCapture(e.pointerId)) miniGo(e); };
    mc.addEventListener('pointerdown', miniDown); mc.addEventListener('pointermove', miniMove);

    /* ---------- Vẽ khung hình ---------- */
    let lastT = 0, prevSig = '';
    const polyline = (path: readonly (readonly [number, number])[], from: number) => {
      ctx.beginPath();
      path.forEach(([px, py], i) => { if (i < from) return; const [sx, sy] = toScreen(px + 0.5, py + 0.5); i === from ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy); });
    };
    const figure = (cx: number, cy: number, s: number, col: string, hero?: Appearance) => {
      if (hero) { ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(cx, cy + s * 1.6, s * 0.8, s * 0.25, 0, 0, 7); ctx.fill(); drawCharacter(ctx, hero, cx, cy + s * 1.6, s * 3.4, { pose: 'idle', t: performance.now() / 1000, view: 'side', dir: 1 }); return; }
      ctx.fillStyle = col; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy - s * 1.1, s * 0.6, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.5); ctx.lineTo(cx, cy + s * 0.7); ctx.moveTo(cx - s * 0.7, cy); ctx.lineTo(cx + s * 0.7, cy);
      ctx.moveTo(cx, cy + s * 0.7); ctx.lineTo(cx - s * 0.5, cy + s * 1.6); ctx.moveTo(cx, cy + s * 0.7); ctx.lineTo(cx + s * 0.5, cy + s * 1.6);
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    };
    /** Vị trí trên lộ trình theo tiến độ thời gian f (0–1), có tính chi phí địa hình. */
    const along = (r: NonNullable<ReturnType<typeof routeTo>>, f: number) => {
      const target = r.cost * Math.max(0, Math.min(1, f)); let i = 1;
      while (i < r.cum.length - 1 && r.cum[i] < target) i++;
      const a = r.path[Math.max(0, i - 1)], b = r.path[Math.min(r.path.length - 1, i)], span = r.cum[i] - r.cum[i - 1] || 1;
      const u = r.path.length < 2 ? 1 : Math.max(0, Math.min(1, (target - r.cum[i - 1]) / span));
      return { x: a[0] + 0.5 + (b[0] - a[0]) * u, y: a[1] + 0.5 + (b[1] - a[1]) * u, i };
    };

    const draw = (t: number) => {
      const L = live.current, z = v.zoom, nowMs = Date.now();
      if (seenFor !== L.world.explored || sigFor !== L.world.seen) { seen = new Set(L.world.explored); sig = new Set(L.world.seen); seenFor = L.world.explored; sigFor = L.world.seen; buildFog(); }
      ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, w, h);
      const [x0, y0] = toWorld(0, 0), [x1, y1] = toWorld(w, h);
      const cMin = Math.max(0, Math.floor(x0 / CH)), cMax = Math.min(Math.floor((WORLD.cols - 1) / CH), Math.floor(x1 / CH));
      const rMin = Math.max(0, Math.floor(y0 / CH)), rMax = Math.min(Math.floor((WORLD.rows - 1) / CH), Math.floor(y1 / CH));
      const budget = { n: 3 };
      ctx.imageSmoothingEnabled = true;
      for (let ry = rMin; ry <= rMax; ry++) for (let rx = cMin; rx <= cMax; rx++) {
        const c = chunkAt(rx, ry, budget), [sx, sy] = toScreen(rx * CH, ry * CH), size = CH * z;
        if (c) ctx.drawImage(c, 0, 0, Math.min(CH, WORLD.cols - rx * CH) * CPX, Math.min(CH, WORLD.rows - ry * CH) * CPX, sx, sy, Math.min(CH, WORLD.cols - rx * CH) * z, Math.min(CH, WORLD.rows - ry * CH) * z);
        else { ctx.fillStyle = '#10161a'; ctx.fillRect(sx, sy, size, size); }
      }
      const vx0 = Math.max(0, Math.floor(x0)), vx1 = Math.min(WORLD.cols - 1, Math.ceil(x1)), vy0 = Math.max(0, Math.floor(y0)), vy1 = Math.min(WORLD.rows - 1, Math.ceil(y1));
      // nước lấp lánh + biên lãnh thổ (chỉ ô trong tầm nhìn)
      for (let y = vy0; y <= vy1; y++) for (let x = vx0; x <= vx1; x++) {
        const i = idx(x, y);
        if (!seen.has(i)) continue;
        const [sx, sy] = toScreen(x, y);
        if (TERRAIN[i] === 3 && z >= FX.shadowZoom) {
          const k = (t * 0.0009 + cellHash(x, y, 3) * 6) % 6.283; ctx.strokeStyle = `rgba(200,230,255,${0.12 + 0.1 * Math.sin(k)})`; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(sx + z * 0.2, sy + z * (0.4 + 0.08 * Math.sin(k))); ctx.quadraticCurveTo(sx + z * 0.5, sy + z * (0.3 + 0.1 * Math.cos(k)), sx + z * 0.8, sy + z * (0.4 + 0.08 * Math.sin(k))); ctx.stroke();
        }
        const o = TERRITORY_MAP[i];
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
      }
      // ô đang chọn + lộ trình xem trước
      const m = L.world.march, mCell = m ? parseCell(m.poiId) : null;
      const dest = m ? (m.poiId === HOME_ID ? WORLD.home : mCell ?? L.pois.find((p) => p.id === m.poiId)) : undefined;
      const selPt = L.cell ?? (L.selId ? L.pois.find((p) => p.id === L.selId) : undefined);
      if (selPt && !m) {
        const pp = partyOf(L.world), r = routeFrom(pp.x, pp.y, selPt.x, selPt.y);
        if (r) { ctx.setLineDash([3, 7]); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2.5; polyline(r.path, 0); ctx.stroke(); ctx.setLineDash([]); }
      }
      if (L.cell) { const [sx, sy] = toScreen(L.cell.x, L.cell.y); ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 2; ctx.strokeRect(sx + 1, sy + 1, z - 2, z - 2); }
      // sương mù (3 lớp) – lớp dưới biểu tượng
      const [fx, fy] = toScreen(0, 0);
      ctx.drawImage(fogC, fx, fy, WORLD.cols * z, WORLD.rows * z);
      // mây trôi chậm
      ctx.globalAlpha = 0.5;
      for (const c of CLOUDS) {
        const cx = ((c.x + t * FX.fogSpeed * c.sp) % (WORLD.cols + 24)) - 12, cy = c.y + Math.sin(t * 0.0002 * c.sp + c.x) * 0.8, [sx, sy] = toScreen(cx, cy), s = c.s * z;
        if (sx + s < 0 || sy + s < 0 || sx - s > w || sy - s > h) continue;
        ctx.drawImage(cloud, sx - s, sy - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1;
      // đường chấm của chuyến đang đi
      let party: { x: number; y: number } | null = null, route = m && dest ? routeFrom((m.from ?? WORLD.home).x, (m.from ?? WORLD.home).y, dest.x, dest.y) : null;
      let f = 0;
      if (m && dest && route) {
        f = Math.max(0, Math.min(1, (nowMs - m.startedAt) / Math.max(1, m.endsAt - m.startedAt)));
        const p = along(route, f); party = p;
        ctx.setLineDash([2, 8]); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,210,90,.95)'; ctx.lineWidth = 3;
        ctx.beginPath(); const [px, py] = toScreen(p.x, p.y); ctx.moveTo(px, py); route.path.forEach(([qx, qy], i) => { if (i >= p.i) { const [sx, sy] = toScreen(qx + 0.5, qy + 0.5); ctx.lineTo(sx, sy); } }); ctx.stroke(); ctx.setLineDash([]);
      }
      // điểm
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const shadow = (sx: number, sy: number, r: number) => {
        if (z < FX.shadowZoom) return;
        ctx.save(); ctx.translate(sx, sy + r * 0.95); ctx.scale(1, 0.35);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.3); g.addColorStop(0, 'rgba(0,0,0,.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(-r * 1.4, -r * 1.4, r * 2.8, r * 2.8); ctx.restore();
      };
      const badge = (x: number, y: number, icon: string, color: string, sel: boolean, dim = false, lv = 0, live2 = false) => {
        const [sx, sy] = toScreen(x + 0.5, y + 0.5), r = Math.max(7, z * 0.38);
        if (sx < -r * 2 || sy < -r * 2 || sx > w + r * 2 || sy > h + r * 2) return;
        shadow(sx, sy, r);
        ctx.globalAlpha = dim ? 0.35 : 1;
        if (live2) { const p = 0.5 + 0.5 * Math.sin(t / 420 + x * 1.7 + y); ctx.globalAlpha = 0.18 + 0.2 * p; ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(sx, sy, r + 3 + p * 3, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
        ctx.globalAlpha = dim ? 0.35 : 1;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fillStyle = 'rgba(10,14,10,.85)'; ctx.fill();
        ctx.lineWidth = sel ? 3 : 1.5; ctx.strokeStyle = sel ? '#fff' : color; ctx.stroke();
        ctx.font = `${Math.round(r * 1.1)}px system-ui, sans-serif`; ctx.fillStyle = '#fff'; ctx.fillText(icon, sx, sy + 1);
        if (lv > 0 && z >= 22) { ctx.font = `bold ${Math.round(r * 0.6)}px system-ui, sans-serif`; ctx.fillStyle = '#ffd25a'; ctx.fillText(`Lv${lv}`, sx, sy + r + r * 0.45); }
        ctx.globalAlpha = 1;
      };
      for (const p of L.pois) {
        const i = idx(p.x, p.y);
        if (p.x < x0 - 2 || p.x > x1 + 1 || p.y < y0 - 2 || p.y > y1 + 1) continue;
        if (!sig.has(i) && !seen.has(i)) continue;
        if (!seen.has(i)) { badge(p.x, p.y, '?', '#8a93a0', p.id === L.selId, true); continue; }
        const def = POI_KIND[p.kind];
        const tr = p.kind === 'alliance' ? TERRITORIES.find((q) => q.flag.id === p.id) : undefined;
        const shield = inMyTerritory(p.x, p.y, L.myAlliance), empty = def.attackable && stockOf(L.world, p, nowMs).left <= 0;
        const [bx, by] = toScreen(p.x + 0.5, p.y + 0.5);
        if (p.kind === 'nest' && z >= 10) { // khói bốc lên từ tổ
          for (let k = 0; k < 4; k++) {
            const ph = (t / 2800 + k / 4 + cellHash(p.x, p.y, 7)) % 1;
            ctx.globalAlpha = (1 - ph) * 0.4; ctx.fillStyle = '#5a4a66';
            ctx.beginPath(); ctx.arc(bx + Math.sin(ph * 6 + k) * z * 0.1, by - z * 0.35 - ph * z * 1.0, z * (0.06 + ph * 0.16), 0, 7); ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
        badge(p.x, p.y, p.icon ?? def.icon, tr?.color ?? def.color, p.id === L.selId, empty, def.attackable ? p.level : 0, def.attackable && !empty && L.day >= def.minDay);
        if (shield && z >= 14) { ctx.font = `${Math.round(Math.max(9, z * 0.3))}px system-ui, sans-serif`; ctx.fillText('🛡️', bx + z * 0.38, by - z * 0.38); }
        if (tr && z >= 12) {
          ctx.font = `bold ${Math.round(Math.max(9, Math.min(14, z * 0.32)))}px system-ui, sans-serif`;
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.fillStyle = tr.color;
          const label = tr.allianceId === 'mine' ? L.myName : p.name;
          ctx.strokeText(label, bx, by - z * 0.75); ctx.fillText(label, bx, by - z * 0.75);
        }
      }
      // đàn quái bóng đen lảng vảng quanh tổ
      if (z >= 10) for (const p of nests) {
        if (!seen.has(idx(p.x, p.y)) || p.x < x0 - 3 || p.x > x1 + 2 || p.y < y0 - 3 || p.y > y1 + 2) continue;
        const [bx, by] = toScreen(p.x + 0.5, p.y + 0.5);
        for (let k = 0; k < FX.monstersPerNest; k++) {
          const a = t * 0.00045 * (1 + k * 0.35) * (k % 2 ? -1 : 1) + k * 2.1 + cellHash(p.x, p.y, 9) * 6, rr = z * (0.75 + 0.2 * Math.sin(t * 0.0011 + k * 1.3));
          const mx = bx + Math.cos(a) * rr, my = by + Math.sin(a) * rr * 0.7 + Math.sin(t * 0.006 + k) * 1.2, s = Math.max(4, z * 0.13);
          ctx.fillStyle = 'rgba(8,4,14,.82)'; ctx.beginPath(); ctx.ellipse(mx, my, s, s * 0.8, 0, Math.PI, 0); ctx.lineTo(mx + s, my + s * 0.7); ctx.lineTo(mx - s, my + s * 0.7); ctx.fill();
          ctx.fillStyle = '#ff4b4b'; ctx.fillRect(mx - s * 0.45, my - s * 0.25, s * 0.28, s * 0.28); ctx.fillRect(mx + s * 0.17, my - s * 0.25, s * 0.28, s * 0.28);
        }
      }
      // nhà
      const home = WORLD.home, [hx, hy] = toScreen(home.x + 0.5, home.y + 0.5), pulse = 0.5 + 0.5 * Math.sin(t / 380);
      const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, z * (1.1 + pulse * 0.5));
      g.addColorStop(0, 'rgba(255,225,120,.9)'); g.addColorStop(1, 'rgba(255,225,120,0)');
      ctx.fillStyle = g; ctx.fillRect(hx - z * 2, hy - z * 2, z * 4, z * 4);
      badge(home.x, home.y, '🏠', '#ffd25a', false);
      // đội đang đi (có đồng đội nối đuôi theo lộ trình)
      if (party && route && m) {
        const s = Math.max(5, Math.min(9, z * 0.2)), size = L.squadSize;
        for (let i = size - 1; i >= 0; i--) {
          const q = i === 0 ? party : along(route, f - (i * Math.max(0.012, 0.35 / Math.max(1, route.cost)))), [qx, qy] = toScreen(q.x, q.y);
          figure(qx, qy - s * 0.4 + Math.abs(Math.sin(t / 130 + i)) * -2, s, i === 0 ? L.me.col : ['#8fd4ff', '#9be58a', '#f2a0d8', '#ffb070'][(i - 1) % 4]!, i === 0 ? L.me.A : undefined);
        }
        const [px, py] = toScreen(party.x, party.y), left = Math.max(0, Math.ceil((m.endsAt - nowMs) / 1000)), label = `${size > 1 ? `${size} người` : 'Solo'} · ${mmss(left)}`;
        ctx.font = 'bold 11px system-ui, sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,7,10,.9)'; ctx.fillStyle = '#ffd25a';
        ctx.strokeText(label, px, py - s * 3.4); ctx.fillText(label, px, py - s * 3.4);
      }
      // đội đứng chờ tại vị trí hiện tại
      if (!m) {
        const pp = partyOf(L.world), [qx, qy] = toScreen(pp.x + 0.5, pp.y + 0.5), s = Math.max(5, Math.min(9, z * 0.2));
        ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t / 300); ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(qx, qy, s * 2.2, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
        if (L.me.aura) { const ag = ctx.createRadialGradient(qx, qy, 0, qx, qy, s * 3); ag.addColorStop(0, `rgba(${L.me.aura},.5)`); ag.addColorStop(1, `rgba(${L.me.aura},0)`); ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(qx, qy, s * 3, 0, 7); ctx.fill(); }
        figure(qx, qy - s * 0.4, s, L.me.col, L.me.A);
      }
      // nhãn khu khi zoom xa
      if (z < FX.labelZoom) {
        ctx.font = `bold ${Math.round(Math.max(11, Math.min(17, z * 0.9)))}px system-ui, sans-serif`; ctx.lineWidth = 4; ctx.globalAlpha = 0.85;
        for (const zl of ZLABEL) {
          const cx = WORLD.cols >> 1, i = idx(cx, Math.min(WORLD.rows - 1, Math.round(zl.y)));
          if (!seen.has(i) && !sig.has(i)) continue;
          const [sx, sy] = toScreen(WORLD.cols / 2, zl.y);
          ctx.strokeStyle = 'rgba(5,7,10,.85)'; ctx.fillStyle = zl.color === '#000' ? '#fff' : '#e8efe2'; ctx.strokeText(zl.name, sx, sy); ctx.fillText(zl.name, sx, sy);
        }
        ctx.globalAlpha = 1;
      }
      // gợn sóng khi bấm
      for (let k = ripples.length - 1; k >= 0; k--) {
        const rp = ripples[k], a = (nowMs - rp.t0) / FX.rippleMs;
        if (a >= 1) { ripples.splice(k, 1); continue; }
        const [sx, sy] = toScreen(rp.x, rp.y); ctx.strokeStyle = `rgba(255,236,160,${0.8 * (1 - a)})`; ctx.lineWidth = 2.5 * (1 - a) + 0.5; ctx.beginPath(); ctx.arc(sx, sy, 6 + a * z * 0.9, 0, 7); ctx.stroke();
      }
      // màu theo giờ ngày-đêm
      const light = lightAt(useGameStore.getState().game.cycle.t);
      if (light < 0.98) { ctx.fillStyle = `rgba(8,14,44,${(1 - light) * 0.5})`; ctx.fillRect(0, 0, w, h); if (light > 0.3 && light < 0.8) { ctx.fillStyle = `rgba(255,130,50,${0.07 * (1 - Math.abs(light - 0.55) * 4)})`; ctx.fillRect(0, 0, w, h); } }
      drawMini();
    };

    /** Vòng lặp: chỉ vẽ khi tab hiện; đang tương tác/đi bộ thì mượt, rảnh thì ~15fps cho hiệu ứng nền. */
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || planetOn.current) return;
      const L = live.current, dt = Math.min(50, t - lastT || 16); lastT = t;
      let moving = ptr.size > 0 || ripples.length > 0 || !!L.world.march || !isAtHome(L.world);
      if (Math.abs(v.vx) + Math.abs(v.vy) > 0.0005 && ptr.size === 0) { v.cx += v.vx * dt; v.cy += v.vy * dt; const k = Math.pow(FX.friction, dt); v.vx *= k; v.vy *= k; clamp(); moving = true; }
      if (goal) { const k = Math.min(1, dt * 0.012); v.cx += (goal.x - v.cx) * k; v.cy += (goal.y - v.cy) * k; clamp(); moving = true; if (Math.hypot(goal.x - v.cx, goal.y - v.cy) < 0.02) goal = null; }
      const sg = `${L.selId}|${L.cell?.x},${L.cell?.y}|${L.world.march?.endsAt}|${L.pois.length}`;
      if (sg !== prevSig || L.world.explored !== seenFor || L.world.seen !== sigFor || L.world.poi !== lastPoi) { prevSig = sg; lastPoi = L.world.poi; need = true; }
      if (need || moving || t - lastDraw > 66) { lastDraw = t; need = false; draw(t); }
    };
    let lastPoi: unknown = null;
    raf = requestAnimationFrame(loop);
    const vis = () => { need = true; };
    document.addEventListener('visibilitychange', vis);

    /* ---------- Chuột + cảm ứng (Pointer Events) ---------- */
    const ptr = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0, lastMove = 0, lastTap = { t: 0, x: 0, y: 0 };
    const zoomAt = (sx: number, sy: number, k: number) => {
      const [wx, wy] = toWorld(sx, sy);
      v.zoom *= k; clamp(); playSfx('zoom');
      v.cx = wx - (sx - w / 2) / v.zoom; v.cy = wy - (sy - h / 2) / v.zoom; clamp(); need = true;
    };
    const pos = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const spread = () => { const [a, b] = [...ptr.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    /** Thứ nằm dưới điểm (wx,wy): nhà / điểm đã thấy / ô đã khám phá đi được. */
    const hit = (wx: number, wy: number) => {
      const L = live.current, reach = Math.max(0.7, 22 / v.zoom);
      if (Math.hypot(wx - WORLD.home.x - 0.5, wy - WORLD.home.y - 0.5) < reach) return { home: true as const };
      let best: Poi | null = null, bd = reach;
      for (const q of L.pois) { const d = Math.hypot(wx - q.x - 0.5, wy - q.y - 0.5); if (d < bd && sig.has(idx(q.x, q.y))) { best = q; bd = d; } }
      if (best) return { poi: best };
      const cx = Math.floor(wx), cy = Math.floor(wy);
      if (cx >= 0 && cy >= 0 && cx < WORLD.cols && cy < WORLD.rows && seen.has(idx(cx, cy)) && routeTo(cx, cy)) return { cell: { x: cx, y: cy } };
      return {};
    };
    const hover = (e: PointerEvent) => {
      const p = pos(e), [wx, wy] = toWorld(p.x, p.y), r = hit(wx, wy);
      canvas.style.cursor = ptr.size ? 'grabbing' : r.home || r.poi || r.cell ? 'pointer' : 'grab';
      if (e.pointerType !== 'mouse' || ptr.size) { tip.style.display = 'none'; return; }
      let txt = '';
      if (r.home) txt = '🏠 Căn cứ của bạn';
      else if (r.poi) txt = seen.has(idx(r.poi.x, r.poi.y)) ? `${r.poi.icon ?? POI_KIND[r.poi.kind].icon} ${r.poi.name}` : '❓ Tín hiệu chưa rõ';
      else if (r.cell) txt = `${['Đất trống', 'Phế tích', 'Rừng', 'Nước'][TERRAIN[idx(r.cell.x, r.cell.y)]]}${ROAD[idx(r.cell.x, r.cell.y)] ? ' · đường nhựa' : ''} · bấm để đi`;
      tip.style.display = txt ? 'block' : 'none'; tip.textContent = txt; tip.style.transform = `translate(${p.x + 14}px, ${p.y + 14}px)`;
    };
    const down = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, pos(e));
      v.vx = v.vy = 0; goal = null; tip.style.display = 'none';
      if (ptr.size === 1) { moved = 0; canvas.style.cursor = 'grabbing'; }
      if (ptr.size === 2) { pinch = spread(); moved = 99; }
    };
    const move = (e: PointerEvent) => {
      const prev = ptr.get(e.pointerId);
      if (!prev) return hover(e);
      const cur = pos(e); ptr.set(e.pointerId, cur);
      if (ptr.size === 1) {
        moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
        if (moved > FX.dragPx) {
          const dx = -(cur.x - prev.x) / v.zoom, dy = -(cur.y - prev.y) / v.zoom;
          v.cx += dx; v.cy += dy; clamp(); playSfx('drag');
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
      if (e.pointerType === 'mouse') hover(e);
      if (was !== 1 || !p) return;
      if (moved > FX.dragPx) { if (e.timeStamp - lastMove > 80) v.vx = v.vy = 0; return; }
      const L = live.current, [wx, wy] = toWorld(p.x, p.y);
      ripples.push({ x: wx, y: wy, t0: Date.now() }); need = true;
      if (e.timeStamp - lastTap.t < FX.dblMs && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 24) { goal = { x: wx, y: wy }; lastTap.t = 0; return; }
      lastTap = { t: e.timeStamp, x: p.x, y: p.y };
      const r = hit(wx, wy);
      if (r.home) return L.onHome();
      if (r.poi) { playSfx('select'); return L.onPick(r.poi.id, null); }
      playSfx('select'); L.onPick(null, r.cell ?? null);
    };
    const leave = () => { tip.style.display = 'none'; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = canvas.getBoundingClientRect(); goal = null; zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015)); };
    const cancel = (e: PointerEvent) => { ptr.delete(e.pointerId); };
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', cancel); canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('wheel', wheel, { passive: false });
    const zoomEv = () => { need = true; };
    box.addEventListener('wm-redraw', zoomEv);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis); box.removeEventListener('wm-redraw', zoomEv);
      canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', cancel); canvas.removeEventListener('pointerleave', leave); canvas.removeEventListener('wheel', wheel);
      mc.removeEventListener('pointerdown', miniDown); mc.removeEventListener('pointermove', miniMove); chunks.clear();
    };
  }, []);

  const zoomBy = (f: number) => { playSfx('zoom'); if (pl === 'on' && planetH.current) return planetH.current.zoom(f); view.current.zoom = Math.max(BALANCE.mapFx.zoomMin, Math.min(BALANCE.mapFx.zoomMax, view.current.zoom * f)); };
  const sel = pois.find((p) => p.id === selId);
  const report = world.report;

  return (
    <div className="wm" ref={wrap}>
      <canvas ref={cv} className="wm-canvas" />
      {pl !== 'off' && <div ref={planetEl} className={`wm-planet${pl === 'fade' ? ' fade' : ''}`} />}
      <div className="wm-tip" ref={tipEl} />
      <div className="wm-tools">
        <button className="btn primary" onClick={() => setTab('base')}>🏠 Về nhà</button>
        {!isAtHome(world) && !march && <button className="btn" onClick={act.callHome}>🚩 Gọi đội về nhà</button>}
        <span className="grow" />
        <button className="btn" aria-label="Trinh sát" onClick={() => setScoutOpen((v) => !v)}>🔭</button>
        <button className="btn" aria-label="Lãnh thổ liên minh" onClick={() => { setPanel((v) => !v); setSelId(null); setCell(null); }}>🏛️</button>
        <button className="btn" aria-label="Phóng to" onClick={() => zoomBy(1.3)}>＋</button>
        <button className="btn" aria-label="Thu nhỏ" onClick={() => zoomBy(1 / 1.3)}>－</button>
        <button className="btn" aria-label="Về vị trí nhà" onClick={() => { if (pl === 'on' && planetH.current) return planetH.current.flyHome(); view.current.cx = WORLD.home.x + 0.5; view.current.cy = WORLD.home.y + 0.5; view.current.vx = view.current.vy = 0; }}>🎯</button>
      </div>

      <canvas ref={mini} className={`wm-mini${pl === 'on' ? ' hide' : ''}`} aria-label="Minimap" />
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

      {march && !arrived && !((walkCell || returning) && now >= march.endsAt) && (
        <div className="wm-sheet wm-march">
          {returning ? '🏠 Đội đang về Căn cứ' : '🚶 Đang đi tới'} <b>{returning ? '' : walkCell ? `ô (${walkCell.x}, ${walkCell.y})` : target?.name ?? '...'}</b> · còn <b>{mmss(Math.max(0, Math.ceil((march.endsAt - now) / 1000)))}</b>
          <button className="btn sm" style={{ marginLeft: 8 }} onClick={() => { if (confirm('Hủy chuyến đi? Năng lượng đã tốn sẽ không được hoàn lại.')) act.endWalk(); }}>✕ Hủy</button>
        </div>
      )}
      {arrived && target && !raidDoor && (hideArrival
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
      {cell && !sel && !report && !march && <CellSheet x={cell.x} y={cell.y} energy={energy} onGo={() => { act.walkTo(cell.x, cell.y); setCell(null); }} onClose={() => setCell(null)} />}
      {sel && !report && !march && !isExplored(world, sel.x, sel.y) && (
        <UnknownSheet poi={sel} energy={energy} boost={inMyTerritory(sel.x, sel.y, terr.allianceId)} onGo={() => setPick(sel)} onClose={() => setSelId(null)} />
      )}
      {sel && !report && !march && isExplored(world, sel.x, sel.y) && (sel.kind === 'strategic'
        ? <StrategicSheet poi={sel} explored={isExplored(world, sel.x, sel.y)} onClose={() => setSelId(null)} />
        : <PoiSheet poi={sel} day={day} energy={energy} world={world} now={now} boost={inMyTerritory(sel.x, sel.y, terr.allianceId)} onGo={() => setPick(sel)} onPeek={() => setPeek(sel)} onRaid={() => setRaid({ poi: sel, items: null })} onClose={() => setSelId(null)} />)}

      {scene && report && <PoiScene poi={scene.poi} report={report} squad={scene.squad} onLeave={() => { setScene(null); act.dismissReport(); }} />}
      {raid && raid.items === null && <RaidPrep poi={raid.poi} onCancel={() => setRaid(null)} onStart={(items) => setRaid({ poi: raid.poi, items })} />}
      {raid && raid.items && <RaidScene loc={raid.poi.kind as RaidKind} items={raid.items} onEnd={() => { setRaid(null); setSelId(null); }} />}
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

function CellSheet({ x, y, energy, onGo, onClose }: { x: number; y: number; energy: number; onGo: () => void; onClose: () => void }) {
  const radio = useGame(fxRadioTrip), from = useGame((g) => partyOf(g.world)), cost = tripEnergy({ x, y }, from), boost = useGame((g) => inMyTerritory(x, y, g.territory.allianceId));
  return (
    <div className="wm-sheet">
      <div className="row between"><b>📍 Ô ({x}, {y}) · {zoneAt(x, y).name}</b><button className="btn" aria-label="Đóng" onClick={onClose}>✕</button></div>
      <p>Thời gian đi: <b>{mmss(tripSec({ x, y }, boost, radio, from))}</b> · Tốn <b>⚡{cost}</b></p>
      <button className="btn primary block" disabled={energy < cost} onClick={onGo}>{energy < cost ? 'Hết năng lượng' : `🚶 Đi tới đây  ⚡−${cost}`}</button>
    </div>
  );
}

function UnknownSheet({ poi, energy, boost, onGo, onClose }: { poi: Poi; energy: number; boost: boolean; onGo: () => void; onClose: () => void }) {
  const radio = useGame(fxRadioTrip), go = POI_KIND[poi.kind].attackable, from = useGame((g) => partyOf(g.world)), cost = tripEnergy(poi, from);
  return (
    <div className="wm-sheet">
      <div className="row between"><b>❓ Tín hiệu chưa rõ</b><button className="btn" aria-label="Đóng" onClick={onClose}>✕</button></div>
      <p className="muted">Cấp và phần thưởng chỉ hiện sau khi bạn đến khám phá.</p>
      <p>Khoảng cách: <b>{Math.round(distanceOf(poi))} ô</b>{go && <> · Thời gian đi: <b>{mmss(tripSec(poi, boost, radio, from))}</b> · Tốn <b>⚡{cost}</b></>}</p>
      {go ? <button className="btn primary block" disabled={energy < cost} onClick={onGo}>{energy < cost ? 'Hết năng lượng' : `Đi · chọn đoàn  ⚡−${cost}`}</button> : <p className="small" style={{ color: 'var(--warn)' }}>Cần đến gần để khám phá.</p>}
    </div>
  );
}

function PoiSheet({ poi, day, energy, world, now, boost, onGo, onPeek, onRaid, onClose }: { poi: Poi; onPeek: () => void; onRaid: () => void; boost: boolean; day: number; energy: number; world: WorldState; now: number; onGo: () => void; onClose: () => void }) {
  const radio = useGame(fxRadioTrip);
  const def = POI_KIND[poi.kind];
  const danger = dangerOf(poi, day);
  const from = useGame((g) => partyOf(g.world)), cost = tripEnergy(poi, from);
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
          <p>Thời gian đi: <b>{mmss(tripSec(poi, boost, radio, from))}</b> · Tốn <b>⚡{cost}</b></p>
          <button className="btn block" onClick={onPeek}>🔍 Xem bên trong · Rủ liên minh</button>
          {hasRaid(poi.kind) && !locked && <button className="btn gold block" style={{ marginTop: 6 }} onClick={onRaid}>🧟 Tiêu diệt Zombie · ⚡−{RAID.energy}</button>}
          {locked ? (
            <div className="small" style={{ color: 'var(--warn)' }}>🔒 Mở khóa ở Ngày {def.minDay}</div>
          ) : (
            <button className="btn primary block" disabled={empty || energy < cost} onClick={onGo}>
              {empty ? 'Đã cạn' : energy < cost ? 'Hết năng lượng' : `🚶 Đi · chọn đoàn  ⚡−${cost}`}
            </button>
          )}
        </>
      ) : null}
    </div>
  );
}

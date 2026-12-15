import { BALANCE, MOCK, TERRITORY, ZONES, ZONE_RING, type ZoneDef } from '@/core/balance';
import { seededRng } from '@/core/rng';
import type { LootEntry } from '@/core/types';
import { LOCATIONS } from './locations';

/** Cấu hình bản đồ thế giới: seed, kích thước, nhà người chơi, số lượng điểm. Đổi ở đây là đổi bản đồ. */
export const WORLD = {
  seed: 20240607,
  cols: 60,
  rows: 60,
  home: { x: 30, y: 57 },
} as const;

export type PoiKind = 'supermarket' | 'store' | 'hospital' | 'gas' | 'factory' | 'nest' | 'player' | 'alliance' | 'strategic';

export interface Poi {
  id: string;
  kind: PoiKind;
  name: string;
  x: number;
  y: number;
  /** Cấp điểm (1–5): cấp cao thưởng nhiều, tồn kho nhiều. Tổ quái: bằng cấp khu. */
  level: number;
  /** Biểu tượng riêng (ghi đè icon của loại). */
  icon?: string;
  /** Cờ lãnh thổ: id liên minh sở hữu ('mine' = liên minh của người chơi). */
  allianceId?: string;
}

export interface PoiKindDef {
  icon: string;
  label: string;
  color: string;
  minDay: number;
  /** Độ nguy hiểm gốc (nhân với hệ số theo ngày sinh tồn). */
  danger: number;
  rewardMult: number;
  /** Vàng nhận được mỗi trận thắng [min, max]. */
  gold: [number, number];
  weaponDropChance: number;
  /** Cách nhà tối thiểu (ô) khi sinh bản đồ. */
  minHome: number;
  attackable: boolean;
  desc: string;
  loot: readonly LootEntry[];
}

export const POI_KIND: Record<PoiKind, PoiKindDef> = {
  supermarket: { icon: '🛒', label: 'Siêu thị', color: '#6fbf68', minDay: LOCATIONS.supermarket.minDay, danger: LOCATIONS.supermarket.danger, rewardMult: LOCATIONS.supermarket.rewardMult, gold: [0, 0], weaponDropChance: LOCATIONS.supermarket.weaponDropChance, minHome: 3, attackable: true, desc: 'Nhiều thực phẩm, gỗ và vải.', loot: LOCATIONS.supermarket.loot },
  store: { icon: '🏪', label: 'Cửa hàng', color: '#e0b84a', minDay: LOCATIONS.store.minDay, danger: LOCATIONS.store.danger, rewardMult: LOCATIONS.store.rewardMult, gold: [0, 0], weaponDropChance: LOCATIONS.store.weaponDropChance, minHome: 3, attackable: true, desc: 'Phế liệu, đạn dược, đôi khi có vũ khí.', loot: LOCATIONS.store.loot },
  hospital: { icon: '🏥', label: 'Bệnh viện', color: '#e0574a', minDay: LOCATIONS.hospital.minDay, danger: LOCATIONS.hospital.danger, rewardMult: LOCATIONS.hospital.rewardMult, gold: [0, 0], weaponDropChance: LOCATIONS.hospital.weaponDropChance, minHome: 5, attackable: true, desc: 'Thuốc và hóa chất quý. Rất nguy hiểm.', loot: LOCATIONS.hospital.loot },
  gas: {
    icon: '⛽', label: 'Trạm xăng', color: '#e8893a', minDay: 1, danger: 1.2, rewardMult: 1.1, gold: [0, 0], weaponDropChance: 0.02, minHome: 3, attackable: true,
    desc: 'Nhiên liệu, đạn và phế liệu.',
    loot: [
      { resource: 'fuel', weight: 10, min: 2, max: 4 },
      { resource: 'scrap', weight: 5, min: 1, max: 3 },
      { resource: 'ammo', weight: 3, min: 1, max: 3 },
      { resource: 'chemical', weight: 1, min: 1, max: 2 },
    ],
  },
  factory: {
    icon: '🏭', label: 'Nhà máy', color: '#9aa6b2', minDay: 1, danger: 1.4, rewardMult: 1.2, gold: [0, 0], weaponDropChance: 0.03, minHome: 3, attackable: true,
    desc: 'Sắt vụn, linh kiện và hóa chất công nghiệp.',
    loot: [
      { resource: 'scrap', weight: 10, min: 3, max: 6 },
      { resource: 'chemical', weight: 3, min: 1, max: 2 },
      { resource: 'ammo', weight: 3, min: 1, max: 3 },
      { resource: 'fuel', weight: 2, min: 1, max: 2 },
    ],
  },
  nest: {
    icon: '🕸️', label: 'Tổ quái', color: '#b04ad0', minDay: 2, danger: 2.2, rewardMult: 1.8, gold: [8, 20], weaponDropChance: 0.18, minHome: 7, attackable: true,
    desc: 'Rất nhiều quái. Phần thưởng lớn, có thể rớt vũ khí.',
    loot: [
      { resource: 'chemical', weight: 6, min: 1, max: 3 },
      { resource: 'scrap', weight: 6, min: 2, max: 4 },
      { resource: 'ammo', weight: 4, min: 2, max: 4 },
      { resource: 'medicine', weight: 3, min: 1, max: 2 },
    ],
  },
  player: {
    icon: '🏚️', label: 'Căn cứ người chơi', color: '#4ab0e0', minDay: 3, danger: 1.6, rewardMult: 1.4, gold: [5, 14], weaponDropChance: 0.06, minHome: 5, attackable: true,
    desc: 'Căn cứ người sống sót khác (dữ liệu giả). Có phòng thủ.',
    loot: [
      { resource: 'food', weight: 6, min: 2, max: 4 },
      { resource: 'wood', weight: 5, min: 2, max: 4 },
      { resource: 'cloth', weight: 4, min: 1, max: 3 },
      { resource: 'scrap', weight: 4, min: 1, max: 3 },
    ],
  },
  alliance: {
    icon: '🚩', label: 'Lãnh thổ liên minh', color: '#8a7be0', minDay: 1, danger: 0, rewardMult: 0, gold: [0, 0], weaponDropChance: 0, minHome: 6, attackable: false,
    desc: 'Lãnh thổ của một liên minh (dữ liệu giả). Không thể tấn công.',
    loot: [],
  },
  strategic: {
    icon: '🏛️', label: 'Điểm chiến lược', color: '#ffd25a', minDay: 1, danger: 0, rewardMult: 0, gold: [0, 0], weaponDropChance: 0, minHome: 0, attackable: false,
    desc: 'Liên minh đóng góp nhiều nhất trong tuần sẽ chiếm giữ. Dọn tổ quái gần đây và tiếp tế để góp điểm.',
    loot: [],
  },
};

/* ------------------------- sinh bản đồ từ seed ------------------------- */

/** 0 đất · 1 phế tích · 2 rừng · 3 nước */
export type Terrain = 0 | 1 | 2 | 3;
export const idx = (x: number, y: number): number => y * WORLD.cols + x;

function genTerrain(): Terrain[] {
  const { cols, rows, home } = WORLD;
  const rng = seededRng(WORLD.seed);
  let v = Array.from({ length: cols * rows }, () => rng());
  for (let pass = 0; pass < 3; pass++) {
    v = v.map((_, i) => {
      const x = i % cols, y = Math.floor(i / cols);
      let sum = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) { sum += v[idx(nx, ny)]; n++; }
      }
      return sum / n;
    });
  }
  const sorted = [...v].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.floor(p * (sorted.length - 1))];
  const [water, forest, ruin] = [q(0.12), q(0.3), q(0.8)];
  return v.map((t, i) => {
    const x = i % cols, y = Math.floor(i / cols);
    if (Math.abs(x - home.x) <= 2 && Math.abs(y - home.y) <= 2) return 0;
    return (t < water ? 3 : t < forest ? 2 : t > ruin ? 1 : 0) as Terrain;
  });
}
export const TERRAIN: readonly Terrain[] = genTerrain();

const PLAYER_NAMES = ['Kẻ Lang Thang', 'Sói Đơn Độc', 'Thợ Săn Đêm', 'Lão Thép', 'Mèo Hoang', 'Bác Sĩ Điên', 'Đại Bàng Xám'];

/** Khu của một ô: vòng ngoài cùng = 0 (Ngoại ô) … tâm = 5 (Trung tâm). */
export function zoneIndexAt(x: number, y: number): number {
  const cx = (WORLD.cols - 1) / 2, cy = (WORLD.rows - 1) / 2;
  const depth = Math.floor(Math.min(cx, cy) + 0.5 - Math.max(Math.abs(x - cx), Math.abs(y - cy)));
  return Math.max(0, Math.min(ZONES.length - 1, Math.floor(depth / ZONE_RING)));
}
export const zoneAt = (x: number, y: number): ZoneDef => ZONES[zoneIndexAt(x, y)];
export const ZONE_MAP: readonly number[] = Array.from({ length: WORLD.cols * WORLD.rows }, (_, i) => zoneIndexAt(i % WORLD.cols, Math.floor(i / WORLD.cols)));

function genPois(): Poi[] {
  const rng = seededRng(WORLD.seed + 1);
  const out: Poi[] = [];
  const seq: Partial<Record<PoiKind, number>> = {};
  ZONES.forEach((zone, zi) => {
    const cells: [number, number][] = [];
    for (let y = 1; y < WORLD.rows - 1; y++) for (let x = 1; x < WORLD.cols - 1; x++)
      if (ZONE_MAP[idx(x, y)] === zi && TERRAIN[idx(x, y)] !== 3) cells.push([x, y]);
    for (const [k, count] of Object.entries(zone.counts)) {
      const kind = k as PoiKind, def = POI_KIND[kind];
      for (let n = 0; n < count; n++) {
        for (let tries = 0; tries < 300; tries++) {
          const [x, y] = cells[Math.floor(rng() * cells.length)];
          if (Math.hypot(x - WORLD.home.x, y - WORLD.home.y) < def.minHome) continue;
          if (out.some((p) => Math.hypot(p.x - x, p.y - y) < (kind === 'alliance' || p.kind === 'alliance' ? 5 : 3))) continue;
          const no = (seq[kind] = (seq[kind] ?? 0) + 1);
          const name =
            kind === 'player' ? `Căn cứ ${PLAYER_NAMES[(no - 1) % PLAYER_NAMES.length]}`
            : kind === 'alliance' ? MOCK.alliances[(no - 1) % MOCK.alliances.length].name
            : `${def.label} #${no}`;
          const level = kind === 'nest' ? zone.level : Math.min(5, 1 + Math.floor(rng() * (1 + zi * 0.7)));
          out.push({ id: `${kind}-${no}`, kind, name, x, y, level, ...(kind === 'alliance' ? { allianceId: MOCK.alliances[(no - 1) % MOCK.alliances.length].id } : {}) });
          break;
        }
      }
    }
  });
  // Thêm cờ liên minh bot còn thiếu, cờ của người chơi và các điểm chiến lược (đặt vào ô trống gần nhất; không dùng rng nên không đổi bản đồ cũ).
  const free = (x: number, y: number, gap: number) => TERRAIN[idx(x, y)] !== 3 && x > 0 && y > 0 && x < WORLD.cols - 1 && y < WORLD.rows - 1
    && Math.hypot(x - WORLD.home.x, y - WORLD.home.y) >= 4 && !out.some((p) => Math.hypot(p.x - x, p.y - y) < gap);
  const nearestFree = (tx: number, ty: number, gap: number): [number, number] => {
    for (let r = 0; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && free(tx + dx, ty + dy, gap)) return [tx + dx, ty + dy];
    return [tx, ty];
  };
  for (const b of TERRITORY.bots) {
    if (out.some((p) => p.allianceId === b.id) || !b.target) continue;
    const [x, y] = nearestFree(b.target[0], b.target[1], 5);
    const a = MOCK.alliances.find((m) => m.id === b.id)!;
    out.push({ id: `alliance-${b.id}`, kind: 'alliance', name: a.name, x, y, level: 1, allianceId: b.id });
  }
  const [mx, my] = nearestFree(TERRITORY.mine.target[0], TERRITORY.mine.target[1], 5);
  out.push({ id: 'alliance-mine', kind: 'alliance', name: TERRITORY.mine.name, x: mx, y: my, level: 1, allianceId: 'mine' });
  for (const sp of TERRITORY.points) {
    const [x, y] = nearestFree(sp.at[0], sp.at[1], 2);
    out.push({ id: sp.id, kind: 'strategic', name: sp.name, icon: sp.icon, x, y, level: 6 });
  }
  return out;
}
export const OFFLINE_POIS: readonly Poi[] = genPois();
export const STRATEGIC_POINTS: readonly Poi[] = OFFLINE_POIS.filter((p) => p.kind === 'strategic');

/* ------------------------- lãnh thổ liên minh ------------------------- */
export interface Territory { allianceId: string; color: string; flag: Poi }
export const TERRITORIES: readonly Territory[] = OFFLINE_POIS.filter((p) => p.kind === 'alliance').map((flag) => ({
  allianceId: flag.allianceId!,
  color: flag.allianceId === 'mine' ? TERRITORY.mine.color : TERRITORY.bots.find((b) => b.id === flag.allianceId)?.color ?? '#8a7be0',
  flag,
}));
/** Chủ sở hữu từng ô: chỉ số trong TERRITORIES (cờ gần nhất trong bán kính, liền vùng), -1 = vô chủ. */
export const TERRITORY_MAP: readonly number[] = Array.from({ length: WORLD.cols * WORLD.rows }, (_, i) => {
  const x = i % WORLD.cols, y = Math.floor(i / WORLD.cols);
  if (TERRAIN[i] === 3) return -1;
  let best = -1, bd: number = TERRITORY.radius;
  TERRITORIES.forEach((t, k) => { const d = Math.hypot(x - t.flag.x, y - t.flag.y); if (d <= bd) { bd = d; best = k; } });
  return best;
});
export const territoryAt = (x: number, y: number): Territory | null => TERRITORIES[TERRITORY_MAP[idx(x, y)]] ?? null;

/* ------------------------- đường đi, đường nhựa, vật cản ------------------------- */
const hash = (x: number, y: number, salt = 0): number => {
  let h = (Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(WORLD.seed + salt, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const cellHash = hash;
const inb = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD.cols && y < WORLD.rows;
const NB: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Đường nhựa nối các điểm (sinh từ seed, đồng nhất mọi máy). 1 = đường. */
export const ROAD: Uint8Array = new Uint8Array(WORLD.cols * WORLD.rows);
/** Đổ nát chắn đường (không đi qua được). 1 = chặn. */
export const BLOCK: Uint8Array = new Uint8Array(WORLD.cols * WORLD.rows);

const MULT = BALANCE.world;
const stepMult = (i: number): number => {
  const t = TERRAIN[i];
  if (t === 3 || BLOCK[i]) return Infinity;
  if (ROAD[i]) return MULT.roadMult;
  return t === 1 ? MULT.ruinMult : t === 2 ? MULT.forestMult : 1;
};

/** A* 8 hướng. Trả về danh sách ô [x,y] từ ô đầu tới ô cuối và tổng "chi phí ô" (đã nhân địa hình), hoặc null nếu bị chặn. */
export function findPath(sx: number, sy: number, tx: number, ty: number): { path: [number, number][]; cost: number; cum: number[] } | null {
  if (!inb(sx, sy) || !inb(tx, ty)) return null;
  const N = WORLD.cols * WORLD.rows, g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const open: number[] = [], f = new Float32Array(N);
  const h = (x: number, y: number) => Math.max(Math.abs(x - tx), Math.abs(y - ty)) * MULT.roadMult * 0.95 + (Math.SQRT2 - 1) * Math.min(Math.abs(x - tx), Math.abs(y - ty)) * MULT.roadMult * 0.95;
  const s = idx(sx, sy), t = idx(tx, ty);
  g[s] = 0; f[s] = h(sx, sy); open.push(s);
  while (open.length) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (f[open[k]] < f[open[bi]]) bi = k;
    const c = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (c === t) break;
    if (closed[c]) continue;
    closed[c] = 1;
    const cx = c % WORLD.cols, cy = (c - cx) / WORLD.cols;
    for (const [dx, dy] of NB) {
      const nx = cx + dx, ny = cy + dy;
      if (!inb(nx, ny)) continue;
      const n = idx(nx, ny), m = n === t || n === s ? 1 : stepMult(n);
      if (m === Infinity || closed[n]) continue;
      if (dx && dy && (stepMult(idx(cx + dx, cy)) === Infinity || stepMult(idx(cx, cy + dy)) === Infinity)) continue; // không cắt góc vật cản
      const ng = g[c] + (dx && dy ? Math.SQRT2 : 1) * m;
      if (ng < g[n]) { g[n] = ng; from[n] = c; f[n] = ng + h(nx, ny); open.push(n); }
    }
  }
  if (g[t] === Infinity) return null;
  const path: [number, number][] = [];
  for (let c = t; c !== -1; c = from[c]) path.push([c % WORLD.cols, Math.floor(c / WORLD.cols)]);
  path.reverse();
  return { path, cost: g[t], cum: path.map(([x, y]) => g[idx(x, y)]) };
}

(function buildRoads() {
  const hubs: { x: number; y: number }[] = [{ x: WORLD.home.x, y: WORLD.home.y }, ...OFFLINE_POIS.map((p) => ({ x: p.x, y: p.y }))];
  // Nối từng điểm với điểm gần nhất đã nằm trong mạng (kiểu cây khung), bắt đầu từ nhà.
  const inNet = [hubs[0]], rest = hubs.slice(1);
  while (rest.length) {
    let bi = 0, bj = 0, bd = Infinity;
    rest.forEach((r, i) => inNet.forEach((n, j) => { const d = Math.hypot(r.x - n.x, r.y - n.y); if (d < bd) { bd = d; bi = i; bj = j; } }));
    const a = rest.splice(bi, 1)[0], b = inNet[bj];
    if (bd <= 22) { const r = findPath(a.x, a.y, b.x, b.y); if (r) for (const [x, y] of r.path) ROAD[idx(x, y)] = 1; }
    inNet.push(a);
  }
  const keep = new Set<number>([idx(WORLD.home.x, WORLD.home.y), ...OFFLINE_POIS.map((p) => idx(p.x, p.y))]);
  for (let y = 0; y < WORLD.rows; y++) for (let x = 0; x < WORLD.cols; x++) {
    const i = idx(x, y);
    if (TERRAIN[i] === 1 && !ROAD[i] && hash(x, y, 5) < MULT.rubbleChance && !keep.has(i)
      && !OFFLINE_POIS.some((p) => Math.abs(p.x - x) <= 1 && Math.abs(p.y - y) <= 1) && Math.abs(x - WORLD.home.x) + Math.abs(y - WORLD.home.y) > 4) BLOCK[i] = 1;
  }
})();

const routeCache = new Map<number, ReturnType<typeof findPath>>();
/** Lộ trình từ nhà tới (x,y), có cache. */
export function routeFrom(fx: number, fy: number, x: number, y: number): ReturnType<typeof findPath> {
  if (fx === WORLD.home.x && fy === WORLD.home.y) return routeTo(x, y);
  const k = `${idx(fx, fy)}>${idx(x, y)}`;
  if (!fromCache.has(k)) { if (fromCache.size > 64) fromCache.clear(); fromCache.set(k, findPath(fx, fy, x, y)); }
  return fromCache.get(k) ?? null;
}
const fromCache = new Map<string, ReturnType<typeof findPath>>();
export function routeTo(x: number, y: number): ReturnType<typeof findPath> {
  const k = idx(x, y);
  if (!routeCache.has(k)) routeCache.set(k, findPath(WORLD.home.x, WORLD.home.y, x, y));
  return routeCache.get(k) ?? null;
}

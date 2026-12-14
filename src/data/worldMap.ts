import { seededRng } from '@/core/rng';
import type { LootEntry } from '@/core/types';
import { LOCATIONS } from './locations';

/** Cấu hình bản đồ thế giới: seed, kích thước, nhà người chơi, số lượng điểm. Đổi ở đây là đổi bản đồ. */
export const WORLD = {
  seed: 20240607,
  cols: 36,
  rows: 36,
  home: { x: 18, y: 18 },
  counts: { supermarket: 6, store: 6, hospital: 4, gas: 5, nest: 6, player: 5, alliance: 3 },
} as const;

export type PoiKind = 'supermarket' | 'store' | 'hospital' | 'gas' | 'nest' | 'player' | 'alliance';

export interface Poi {
  id: string;
  kind: PoiKind;
  name: string;
  x: number;
  y: number;
}

export interface PoiKindDef {
  icon: string;
  label: string;
  color: string;
  minDay: number;
  /** Độ nguy hiểm gốc (nhân với hệ số theo ngày sinh tồn). */
  danger: number;
  rewardMult: number;
  /** Xu nhận được mỗi trận thắng [min, max]. */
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
const ALLIANCE_NAMES = ['Sói Xám', 'Tàn Dư', 'Rạng Đông', 'Pháo Đài'];

function genPois(): Poi[] {
  const rng = seededRng(WORLD.seed + 1);
  const out: Poi[] = [];
  for (const kind of Object.keys(WORLD.counts) as PoiKind[]) {
    const def = POI_KIND[kind];
    for (let n = 1; n <= WORLD.counts[kind]; n++) {
      for (let tries = 0; tries < 300; tries++) {
        const x = 1 + Math.floor(rng() * (WORLD.cols - 2));
        const y = 1 + Math.floor(rng() * (WORLD.rows - 2));
        if (TERRAIN[idx(x, y)] === 3) continue;
        if (Math.hypot(x - WORLD.home.x, y - WORLD.home.y) < def.minHome) continue;
        if (out.some((p) => Math.hypot(p.x - x, p.y - y) < (kind === 'alliance' || p.kind === 'alliance' ? 5 : 3))) continue;
        const name =
          kind === 'player' ? `Căn cứ ${PLAYER_NAMES[(n - 1) % PLAYER_NAMES.length]}`
          : kind === 'alliance' ? `Liên minh ${ALLIANCE_NAMES[(n - 1) % ALLIANCE_NAMES.length]}`
          : `${def.label} #${n}`;
        out.push({ id: `${kind}-${n}`, kind, name, x, y });
        break;
      }
    }
  }
  return out;
}
export const OFFLINE_POIS: readonly Poi[] = genPois();

import type { LocationId, LootEntry } from '@/core/types';
import { RAID } from '@/core/balance';
import { randInt, type Rng, weightedPick } from '@/core/rng';

/**
 * Dữ liệu chế độ Tiêu diệt Zombie. Thêm công trình mới (bệnh viện, trạm xăng, nhà máy…) = thêm một mục vào RAIDS:
 * chỉ cần khai báo các phòng (mẫu), loại tủ/kệ, bảng loot và gợi ý điểm yếu. Boss cuối luôn do combat.ts xử lý.
 * Số liệu cân bằng chung nằm ở balance.ts → RAID.
 */
export type ContainerKind = 'shelf' | 'crate' | 'cabinet';
export type HeadPart = keyof typeof RAID.parts.head;
export type BodyPart = keyof typeof RAID.parts.body;
export type LegPart = keyof typeof RAID.parts.legs;

export interface ContainerDef { icon: string; name: string; /** Số lần quay loot mỗi lần mở. */ rolls: [number, number]; loot: LootEntry[] }
export interface RaidRoomDef {
  name: string; cols: number; rows: number;
  /** Số zombie của phòng (xếp hàng, sinh dần theo trần RAID.maxAlive). */
  zombies: number;
  containers: Partial<Record<ContainerKind, number>>;
  /** Số dãy kệ chắn (vật cản). */
  shelves: number;
  /** Trọng số bộ phận ghép zombie (thiếu = đều). */
  mix?: { head?: Partial<Record<HeadPart, number>>; body?: Partial<Record<BodyPart, number>>; legs?: Partial<Record<LegPart, number>> };
}
export interface RaidDef {
  id: LocationId;
  rooms: RaidRoomDef[];
  containers: Record<ContainerKind, ContainerDef>;
  /** Gợi ý điểm yếu hiện ở màn chuẩn bị. */
  weakness: string[];
}

const SHELF_LOOT: LootEntry[] = [
  { resource: 'food', weight: 10, min: 2, max: 4 }, { resource: 'wood', weight: 3, min: 1, max: 3 }, { resource: 'cloth', weight: 3, min: 1, max: 2 },
];
const CRATE_LOOT: LootEntry[] = [
  { resource: 'scrap', weight: 8, min: 2, max: 4 }, { resource: 'wood', weight: 5, min: 2, max: 4 }, { resource: 'ammo', weight: 4, min: 2, max: 4 }, { resource: 'fuel', weight: 2, min: 1, max: 2 },
];
const CABINET_LOOT: LootEntry[] = [
  { resource: 'medicine', weight: 6, min: 1, max: 2 }, { resource: 'cloth', weight: 5, min: 1, max: 3 }, { resource: 'food', weight: 4, min: 1, max: 3 }, { resource: 'chemical', weight: 1, min: 1, max: 2 },
];

export const RAIDS: Partial<Record<LocationId, RaidDef>> = {
  supermarket: {
    id: 'supermarket',
    rooms: [
      { name: 'Sảnh thu ngân', cols: 11, rows: 15, zombies: 7, shelves: 2, containers: { shelf: 3, crate: 1 }, mix: { legs: { walk: 6, sprint: 1 } } },
      { name: 'Khu thực phẩm', cols: 12, rows: 17, zombies: 10, shelves: 4, containers: { shelf: 4, cabinet: 2, crate: 1 }, mix: { body: { normal: 4, fat: 2, thin: 2 } } },
      { name: 'Kho hàng', cols: 12, rows: 17, zombies: 13, shelves: 5, containers: { crate: 4, shelf: 2, cabinet: 1 }, mix: { head: { plain: 4, helmet: 3, big: 1 }, legs: { walk: 3, sprint: 2, crawl: 2 } } },
    ],
    containers: {
      shelf: { icon: '🛒', name: 'Kệ hàng', rolls: [1, 2], loot: SHELF_LOOT },
      crate: { icon: '📦', name: 'Thùng hàng', rolls: [1, 2], loot: CRATE_LOOT },
      cabinet: { icon: '🗄️', name: 'Tủ', rolls: [1, 2], loot: CABINET_LOOT },
    },
    weakness: ['Kho hàng nhiều zombie đội mũ bảo hộ → ưu tiên súng/vũ khí xuyên giáp.', 'Zombie chân nhanh dễ áp sát → mang băng gạc và lựu đạn.', 'Boss cuối tự động giao tranh theo lượt: mang máu đầy và giáp tốt.'],
  },
};

export const hasRaid = (id: string): id is LocationId => id in RAIDS;

/* ---------- Dựng phòng từ mẫu ---------- */
export interface Rect { x: number; y: number; w: number; h: number }
export interface RoomLayout {
  cols: number; rows: number;
  solids: Rect[];
  containers: { kind: ContainerKind; x: number; y: number }[];
  start: { x: number; y: number };
  exit: { x: number; y: number };
}

export function buildRoom(def: RaidRoomDef, rng: Rng): RoomLayout {
  const { cols, rows } = def;
  const solids: Rect[] = [];
  const start = { x: cols / 2, y: rows - 1.6 }, exit = { x: cols / 2, y: 1.2 };
  // Các dãy kệ: ngang, so le, chừa lối đi hai bên và giữa.
  const lanes = Math.max(1, def.shelves);
  for (let i = 0; i < lanes; i++) {
    const y = 3.5 + ((rows - 8) * (i + 0.5)) / lanes;
    const w = randInt(rng, 3, 4), left = i % 2 === 0;
    solids.push({ x: left ? 1.5 : cols - 1.5 - w, y: Math.round(y), w, h: 1 });
    if (rng() < 0.5) solids.push({ x: left ? cols - 1.5 - 2 : 1.5, y: Math.round(y) + 0, w: 2, h: 1 });
  }
  const free = (x: number, y: number) =>
    x > 0.8 && y > 0.8 && x < cols - 0.8 && y < rows - 0.8 &&
    !solids.some((s) => x > s.x - 0.7 && x < s.x + s.w + 0.7 && y > s.y - 0.7 && y < s.y + s.h + 0.7) &&
    Math.hypot(x - start.x, y - start.y) > 2.5 && Math.hypot(x - exit.x, y - exit.y) > 2.2;
  const containers: RoomLayout['containers'] = [];
  for (const [kind, n] of Object.entries(def.containers) as [ContainerKind, number][]) {
    for (let k = 0; k < n; k++) {
      for (let tries = 0; tries < 40; tries++) {
        const x = 1 + rng() * (cols - 2), y = 2.5 + rng() * (rows - 5);
        if (free(x, y) && containers.every((c) => Math.hypot(c.x - x, c.y - y) > 2)) { containers.push({ kind, x, y }); break; }
      }
    }
  }
  return { cols, rows, solids, containers, start, exit };
}

/* ---------- Bộ phận zombie ---------- */
const pick = <K extends string>(rng: Rng, weights: Record<K, number>, over?: Partial<Record<K, number>>): K => {
  const keys = Object.keys(weights) as K[];
  return weightedPick(rng, keys, (k) => over?.[k] ?? weights[k]);
};
const EVEN = (o: object) => Object.fromEntries(Object.keys(o).map((k) => [k, 1]));
export function rollParts(def: RaidRoomDef, rng: Rng): { head: HeadPart; body: BodyPart; legs: LegPart } {
  return {
    head: pick(rng, EVEN(RAID.parts.head) as Record<HeadPart, number>, def.mix?.head),
    body: pick(rng, EVEN(RAID.parts.body) as Record<BodyPart, number>, def.mix?.body),
    legs: pick(rng, EVEN(RAID.parts.legs) as Record<LegPart, number>, def.mix?.legs),
  };
}

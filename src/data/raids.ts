import type { LootEntry, ResourceId } from '@/core/types';
import { RAID } from '@/core/balance';
import { randInt, type Rng } from '@/core/rng';
import type { Decor, DecorType } from '@/data/poiLayouts';
import type { PoiKind } from '@/data/worldMap';

/**
 * Dữ liệu chế độ Tiêu diệt Zombie. Mỗi công trình = chuỗi ải (3 phòng thường + Ải cuối: Trùm).
 * Thêm công trình mới = thêm một mục vào RAIDS: chủ đề thị giác (theme), danh sách phòng, vật cản, tủ đồ,
 * quái theo từng ải, quà vượt ải và Trùm. Số liệu cân bằng chung nằm ở balance.ts → RAID.
 */
export type RaidKind = 'supermarket' | 'hospital' | 'gas' | 'factory';
export type ContainerKind = 'shelf' | 'crate' | 'cabinet';
export type SpeciesId = keyof typeof RAID.species;
export type TierId = keyof typeof RAID.tiers;
export type BossMove = 'charge' | 'slam' | 'spit' | 'summon';
/** Vật cản vẽ riêng từng loại (xem raidScenery.ts). */
export type SolidKind = 'shelf' | 'counter' | 'cart' | 'bed' | 'curtain' | 'pump' | 'car' | 'barrier' | 'machine' | 'container' | 'chem';

export interface ContainerDef { icon: string; name: string; /** Số lần quay loot mỗi lần mở. */ rolls: [number, number]; loot: LootEntry[] }
export interface Gift { gold: [number, number]; xp: number; res: { resource: ResourceId; min: number; max: number }[] }
export interface RaidTheme {
  /** Loại ánh sáng/hiệu ứng của poiScenery.drawAmbience. */
  light: PoiKind;
  floorA: string; floorB: string; grout: string; wall: string; wallTop: string;
  pattern: 'tile' | 'clean' | 'concrete' | 'plate';
  /** Trang trí sàn rải ngẫu nhiên (không chặn đường). */
  decor: { t: DecorType; n: number }[];
}
export interface RaidRoomDef {
  name: string; cols: number; rows: number;
  /** Số zombie của phòng (xếp hàng, sinh dần theo trần RAID.maxAlive). Trùm: số quân hộ tống ban đầu. */
  zombies: number;
  /** Trọng số cấp bậc [Thường, Tinh nhuệ, Đột biến]. */
  tiers: [number, number, number];
  /** Trọng số loài quái. */
  species: Partial<Record<SpeciesId, number>>;
  /** Vật cản: loại → số lượng. */
  solids: Partial<Record<SolidKind, number>>;
  containers: Partial<Record<ContainerKind, number>>;
  /** Số thùng phuy nổ (bắn 2 phát nổ lan). */
  explosive: number;
  gift: Gift;
}
export interface BossDef {
  name: string; icon: string; title: string; color: string;
  moves: BossMove[];
  /** Quái được triệu hồi. */
  minion: SpeciesId;
  room: RaidRoomDef;
  chest: Gift;
  hint: string;
}
export interface RaidDef {
  id: RaidKind;
  theme: RaidTheme;
  rooms: RaidRoomDef[];
  boss: BossDef;
  containers: Record<ContainerKind, ContainerDef>;
  /** Gợi ý điểm yếu hiện ở màn chuẩn bị. */
  weakness: string[];
}

const L = (resource: ResourceId, weight: number, min: number, max: number): LootEntry => ({ resource, weight, min, max });
const G = (gold: [number, number], xp: number, ...res: [ResourceId, number, number][]): Gift => ({ gold, xp, res: res.map(([resource, min, max]) => ({ resource, min, max })) });

export const RAIDS: Record<RaidKind, RaidDef> = {
  /* ---------------------------------- SIÊU THỊ ---------------------------------- */
  supermarket: {
    id: 'supermarket',
    theme: {
      light: 'supermarket', floorA: '#d6c9aa', floorB: '#c4b68f', grout: 'rgba(60,45,25,.16)', wall: '#3a3027', wallTop: '#6a5a46', pattern: 'tile',
      decor: [{ t: 'spill', n: 4 }, { t: 'toppled', n: 2 }, { t: 'blood', n: 2 }, { t: 'glass', n: 2 }, { t: 'cart', n: 2 }],
    },
    rooms: [
      { name: 'Sảnh thu ngân', cols: 11, rows: 15, zombies: 8, tiers: [8, 1, 0], species: { walker: 6, crawler: 1, runner: 1 }, solids: { counter: 2, shelf: 1, cart: 2 }, containers: { shelf: 3, crate: 1 }, explosive: 0, gift: G([22, 34], 30, ['food', 3, 5], ['cloth', 1, 2]) },
      { name: 'Khu thực phẩm', cols: 12, rows: 17, zombies: 11, tiers: [4, 5, 1], species: { walker: 4, runner: 3, spitter: 1, brute: 1 }, solids: { shelf: 4, cart: 2 }, containers: { shelf: 4, cabinet: 2, crate: 1 }, explosive: 0, gift: G([32, 48], 45, ['food', 4, 7], ['cloth', 2, 3]) },
      { name: 'Kho hàng', cols: 12, rows: 17, zombies: 14, tiers: [2, 5, 3], species: { walker: 3, runner: 2, riot: 2, brute: 2, spitter: 1 }, solids: { shelf: 5, cart: 1 }, containers: { crate: 4, shelf: 2, cabinet: 1 }, explosive: 1, gift: G([46, 66], 65, ['food', 5, 8], ['scrap', 2, 4], ['ammo', 2, 4]) },
    ],
    boss: {
      name: 'Quản Lý Đột Biến', icon: '👹', title: 'Trùm Siêu thị', color: '#c0348c', moves: ['charge', 'summon', 'slam'], minion: 'walker',
      room: { name: 'Đại sảnh bán lẻ', cols: 12, rows: 14, zombies: 3, tiers: [3, 3, 0], species: { walker: 4, runner: 2 }, solids: { counter: 2 }, containers: { crate: 2 }, explosive: 0, gift: G([0, 0], 0) },
      chest: G([140, 200], 150, ['food', 8, 12], ['cloth', 5, 8], ['scrap', 5, 8], ['ammo', 4, 8]),
      hint: 'Húc thẳng (đỏ báo hiệu) và triệu hồi zombie: giữ khoảng cách, né sang ngang.',
    },
    containers: {
      shelf: { icon: '🛒', name: 'Kệ hàng', rolls: [1, 2], loot: [L('food', 10, 2, 4), L('wood', 3, 1, 3), L('cloth', 3, 1, 2)] },
      crate: { icon: '📦', name: 'Thùng hàng', rolls: [1, 2], loot: [L('scrap', 8, 2, 4), L('wood', 5, 2, 4), L('ammo', 4, 2, 4), L('fuel', 2, 1, 2)] },
      cabinet: { icon: '🗄️', name: 'Tủ nhân viên', rolls: [1, 2], loot: [L('medicine', 6, 1, 2), L('cloth', 5, 1, 3), L('food', 4, 1, 3), L('chemical', 1, 1, 2)] },
    },
    weakness: ['Kho hàng nhiều Riot giáp dày → ưu tiên súng/vũ khí xuyên giáp.', 'Runner áp sát rất nhanh → mang băng gạc và lựu đạn.', 'Quản Lý Đột Biến húc theo đường thẳng: thấy vạch đỏ thì né sang ngang.'],
  },

  /* ---------------------------------- BỆNH VIỆN ---------------------------------- */
  hospital: {
    id: 'hospital',
    theme: {
      light: 'hospital', floorA: '#dbe8ee', floorB: '#c4d8e1', grout: 'rgba(40,90,110,.18)', wall: '#27363f', wallTop: '#5a7a8c', pattern: 'clean',
      decor: [{ t: 'blood', n: 5 }, { t: 'glass', n: 3 }, { t: 'debris', n: 2 }, { t: 'curtain', n: 2 }],
    },
    rooms: [
      { name: 'Sảnh tiếp đón', cols: 11, rows: 15, zombies: 9, tiers: [7, 2, 0], species: { walker: 5, crawler: 2, runner: 1 }, solids: { counter: 2, bed: 1, curtain: 1 }, containers: { cabinet: 3, crate: 1 }, explosive: 0, gift: G([30, 46], 40, ['medicine', 1, 2], ['cloth', 2, 4]) },
      { name: 'Phòng bệnh', cols: 12, rows: 17, zombies: 12, tiers: [3, 5, 2], species: { walker: 3, spitter: 3, runner: 2, crawler: 1 }, solids: { bed: 4, curtain: 3 }, containers: { cabinet: 4, shelf: 2, crate: 1 }, explosive: 0, gift: G([44, 64], 60, ['medicine', 2, 3], ['chemical', 1, 2]) },
      { name: 'Khu phẫu thuật', cols: 12, rows: 17, zombies: 15, tiers: [1, 5, 4], species: { spitter: 3, runner: 3, riot: 1, crawler: 2, brute: 1 }, solids: { bed: 3, curtain: 2, counter: 1 }, containers: { cabinet: 4, shelf: 2, crate: 2 }, explosive: 0, gift: G([60, 88], 85, ['medicine', 2, 4], ['chemical', 2, 3], ['fuel', 1, 2]) },
    ],
    boss: {
      name: 'Bác Sĩ Phẫu Thuật', icon: '⚕️', title: 'Trùm Bệnh viện', color: '#3acfa8', moves: ['spit', 'summon', 'slam'], minion: 'spitter',
      room: { name: 'Phòng mổ trung tâm', cols: 12, rows: 14, zombies: 3, tiers: [2, 4, 0], species: { spitter: 3, crawler: 2 }, solids: { bed: 2 }, containers: { cabinet: 2 }, explosive: 0, gift: G([0, 0], 0) },
      chest: G([190, 270], 200, ['medicine', 5, 8], ['chemical', 4, 7], ['cloth', 5, 8], ['fuel', 3, 5]),
      hint: 'Phun axit dải rộng và dậm sàn: né ra khỏi vòng đỏ, diệt Zombie độc triệu hồi trước.',
    },
    containers: {
      shelf: { icon: '💊', name: 'Tủ thuốc', rolls: [1, 2], loot: [L('medicine', 9, 1, 2), L('chemical', 4, 1, 2), L('cloth', 3, 1, 2)] },
      crate: { icon: '🧰', name: 'Thùng y tế', rolls: [1, 2], loot: [L('cloth', 8, 2, 4), L('scrap', 4, 1, 3), L('fuel', 3, 1, 2), L('medicine', 3, 1, 1)] },
      cabinet: { icon: '🗄️', name: 'Tủ hồ sơ & thuốc', rolls: [1, 2], loot: [L('medicine', 7, 1, 2), L('chemical', 6, 1, 3), L('cloth', 4, 1, 3), L('food', 1, 1, 2)] },
    },
    weakness: ['Zombie độc phun axit từ xa → áp sát nhanh hoặc dùng súng tầm xa hạ chúng trước.', 'Phòng bệnh hẹp, nhiều rèm: dễ bị vây → mang lựu đạn.', 'Quà mỗi ải có thuốc hồi máu: cứ tiến lên, đừng ở lại giữa bầy.'],
  },

  /* ---------------------------------- TRẠM XĂNG ---------------------------------- */
  gas: {
    id: 'gas',
    theme: {
      light: 'gas', floorA: '#8f9298', floorB: '#7d8086', grout: 'rgba(0,0,0,.28)', wall: '#2c2f33', wallTop: '#575d64', pattern: 'concrete',
      decor: [{ t: 'oil', n: 4 }, { t: 'scorch', n: 3 }, { t: 'debris', n: 3 }, { t: 'glass', n: 2 }, { t: 'blood', n: 2 }],
    },
    rooms: [
      { name: 'Sân bơm xăng', cols: 11, rows: 15, zombies: 9, tiers: [7, 2, 0], species: { walker: 4, runner: 3, crawler: 1 }, solids: { pump: 3, barrier: 2, car: 1 }, containers: { crate: 2, shelf: 1, cabinet: 1 }, explosive: 3, gift: G([26, 40], 35, ['fuel', 2, 4], ['ammo', 2, 3]) },
      { name: 'Cửa hàng tiện lợi', cols: 12, rows: 16, zombies: 12, tiers: [3, 5, 2], species: { walker: 3, runner: 3, brute: 2, spitter: 1 }, solids: { shelf: 3, counter: 1, car: 1 }, containers: { shelf: 3, crate: 2, cabinet: 1 }, explosive: 3, gift: G([40, 60], 55, ['fuel', 3, 5], ['scrap', 2, 4], ['food', 2, 4]) },
      { name: 'Bãi xe cháy rụi', cols: 12, rows: 17, zombies: 15, tiers: [1, 5, 4], species: { brute: 3, runner: 3, riot: 2, walker: 2, spitter: 1 }, solids: { car: 3, barrier: 2, pump: 1 }, containers: { crate: 4, cabinet: 2 }, explosive: 4, gift: G([56, 82], 80, ['fuel', 4, 7], ['ammo', 3, 6], ['chemical', 1, 2]) },
    ],
    boss: {
      name: 'Kẻ Thiêu Đốt', icon: '🔥', title: 'Trùm Trạm xăng', color: '#ff7a1a', moves: ['charge', 'slam', 'charge', 'summon'], minion: 'runner',
      room: { name: 'Kho nhiên liệu', cols: 12, rows: 14, zombies: 2, tiers: [3, 3, 0], species: { runner: 3, walker: 2 }, solids: { car: 2 }, containers: { crate: 2 }, explosive: 4, gift: G([0, 0], 0) },
      chest: G([170, 240], 180, ['fuel', 8, 12], ['ammo', 6, 10], ['scrap', 5, 8], ['chemical', 2, 4]),
      hint: 'Thùng phuy nổ gây sát thương cho cả Trùm: dụ hắn lại gần rồi bắn 2 phát vào thùng.',
    },
    containers: {
      shelf: { icon: '🥫', name: 'Kệ tạp hóa', rolls: [1, 2], loot: [L('food', 8, 1, 3), L('cloth', 3, 1, 2), L('scrap', 3, 1, 2)] },
      crate: { icon: '⛽', name: 'Can xăng', rolls: [1, 2], loot: [L('fuel', 10, 2, 4), L('scrap', 4, 1, 3), L('ammo', 3, 1, 3)] },
      cabinet: { icon: '🧰', name: 'Hộp đồ nghề', rolls: [1, 2], loot: [L('scrap', 8, 2, 4), L('ammo', 6, 2, 4), L('chemical', 2, 1, 2)] },
    },
    weakness: ['Thùng phuy đỏ bắn 2 phát sẽ nổ lan: dụ bầy lại gần rồi kích nổ từ xa.', 'Brute húc theo đường thẳng, sát thương rất lớn → né sang ngang khi thấy vạch đỏ.', 'Đừng đứng gần thùng phuy khi nổ: sát thương lan cả người chơi.'],
  },

  /* ---------------------------------- NHÀ MÁY ---------------------------------- */
  factory: {
    id: 'factory',
    theme: {
      light: 'factory', floorA: '#6d7176', floorB: '#5f6368', grout: 'rgba(0,0,0,.35)', wall: '#222426', wallTop: '#4d5258', pattern: 'plate',
      decor: [{ t: 'oil', n: 3 }, { t: 'debris', n: 4 }, { t: 'scorch', n: 2 }, { t: 'glass', n: 1 }, { t: 'blood', n: 2 }],
    },
    rooms: [
      { name: 'Xưởng lắp ráp', cols: 11, rows: 15, zombies: 9, tiers: [7, 2, 0], species: { walker: 5, riot: 2, runner: 1 }, solids: { machine: 3, container: 1 }, containers: { shelf: 2, crate: 2, cabinet: 1 }, explosive: 0, gift: G([30, 46], 40, ['scrap', 3, 6], ['chemical', 1, 1]) },
      { name: 'Khu hóa chất', cols: 12, rows: 17, zombies: 13, tiers: [3, 5, 2], species: { riot: 3, spitter: 2, brute: 2, walker: 2 }, solids: { chem: 4, machine: 2, container: 1 }, containers: { cabinet: 3, shelf: 2, crate: 2 }, explosive: 2, gift: G([46, 68], 62, ['chemical', 2, 3], ['scrap', 3, 6], ['fuel', 1, 2]) },
      { name: 'Kho container', cols: 12, rows: 17, zombies: 16, tiers: [1, 5, 4], species: { riot: 3, brute: 3, runner: 2, spitter: 2 }, solids: { container: 5, machine: 1 }, containers: { crate: 4, cabinet: 2, shelf: 1 }, explosive: 2, gift: G([62, 92], 90, ['scrap', 5, 9], ['chemical', 2, 4], ['ammo', 3, 6]) },
    ],
    boss: {
      name: 'Cỗ Máy Sắt', icon: '🤖', title: 'Trùm Nhà máy', color: '#ffb81a', moves: ['slam', 'charge', 'spit', 'summon'], minion: 'riot',
      room: { name: 'Lò đúc trung tâm', cols: 12, rows: 14, zombies: 3, tiers: [2, 4, 0], species: { riot: 3, runner: 2 }, solids: { machine: 2 }, containers: { cabinet: 2 }, explosive: 2, gift: G([0, 0], 0) },
      chest: G([200, 290], 220, ['scrap', 10, 16], ['chemical', 5, 8], ['ammo', 6, 10], ['fuel', 3, 5]),
      hint: 'Giáp dày, đòn dậm sàn và lao thẳng: dùng súng xuyên giáp và kéo hắn vào thùng nổ.',
    },
    containers: {
      shelf: { icon: '🔩', name: 'Giá linh kiện', rolls: [1, 2], loot: [L('scrap', 10, 2, 5), L('wood', 2, 1, 2), L('cloth', 2, 1, 2)] },
      crate: { icon: '📦', name: 'Thùng vật tư', rolls: [1, 2], loot: [L('scrap', 8, 2, 4), L('ammo', 5, 2, 4), L('fuel', 3, 1, 3)] },
      cabinet: { icon: '🧪', name: 'Tủ hóa chất', rolls: [1, 2], loot: [L('chemical', 8, 1, 3), L('ammo', 4, 1, 3), L('medicine', 2, 1, 1)] },
    },
    weakness: ['Nhiều Riot giáp dày → mang vũ khí xuyên giáp, đừng phí đạn thường.', 'Tia lửa điện và đèn xoay che tầm nhìn: để ý vạch đỏ báo hiệu đòn của Brute/Trùm.', 'Khu hóa chất có thùng nổ: kích nổ khi bầy Riot tụ lại.'],
  },
};

export const hasRaid = (id: string): id is RaidKind => id in RAIDS;
/** Số ải thường (không tính Ải cuối: Trùm). */
export const stagesOf = (def: RaidDef): number => def.rooms.length;

/* ---------- Dựng phòng từ mẫu ---------- */
export interface Rect { x: number; y: number; w: number; h: number }
export interface Solid extends Rect { kind: SolidKind }
export interface RoomLayout {
  cols: number; rows: number;
  solids: Solid[];
  containers: { kind: ContainerKind; x: number; y: number }[];
  /** Thùng phuy nổ: toạ độ tâm (ô). */
  drums: { x: number; y: number }[];
  decor: Decor[];
  start: { x: number; y: number };
  exit: { x: number; y: number };
}

/** Kích thước từng loại vật cản: [rộng min, rộng max, cao]. */
export const SOLID_SPEC: Record<SolidKind, [number, number, number]> = {
  shelf: [3, 4, 1], counter: [3, 4, 1], cart: [1, 1, 1], bed: [2, 2, 1], curtain: [3, 3, 0.45], pump: [1, 1, 1.4],
  car: [3, 3, 1.7], barrier: [2, 3, 0.7], machine: [3, 4, 1.6], container: [3, 4, 1.5], chem: [1, 2, 1],
};

export function buildRoom(def: RaidRoomDef, theme: RaidTheme, rng: Rng, hasExit = true): RoomLayout {
  const { cols, rows } = def;
  const solids: Solid[] = [];
  const start = { x: cols / 2, y: rows - 1.6 }, exit = { x: cols / 2, y: 1.2 };
  const kinds: SolidKind[] = [];
  for (const [k, n] of Object.entries(def.solids) as [SolidKind, number][]) for (let i = 0; i < n; i++) kinds.push(k);
  // xáo thứ tự để mỗi lần vào bố cục khác nhau
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!]; }
  // Mỗi dãy ngang có tối đa 2 vật cản (trái + phải) và luôn chừa lối đi ≥ 2.6 ô ở giữa; các dãy cách đều nhau.
  const lanes = Math.max(1, Math.ceil(kinds.length / 2)), laneW = new Map<number, number>();
  kinds.forEach((kind, i) => {
    const [w0, w1, h] = SOLID_SPEC[kind], lane = Math.floor(i / 2), second = i % 2 === 1;
    const y = 3.2 + ((rows - 6.4) * (lane + 0.5)) / lanes - h / 2;
    let w = randInt(rng, w0, w1);
    if (second) w = Math.max(1, Math.min(w, cols - 2.8 - (laneW.get(lane) ?? 0) - 2.6)); else laneW.set(lane, w);
    const leftSide = (lane % 2 === 0) !== second;
    solids.push({ kind, x: leftSide ? 1.4 : cols - 1.4 - w, y: Math.round(y * 2) / 2, w, h });
  });
  const free = (x: number, y: number, pad = 0.7) =>
    x > 0.9 && y > 0.9 && x < cols - 0.9 && y < rows - 0.9 &&
    !solids.some((s) => x > s.x - pad && x < s.x + s.w + pad && y > s.y - pad && y < s.y + s.h + pad) &&
    Math.hypot(x - start.x, y - start.y) > 2.6 && (!hasExit || Math.hypot(x - exit.x, y - exit.y) > 2.4);
  const containers: RoomLayout['containers'] = [];
  for (const [kind, n] of Object.entries(def.containers) as [ContainerKind, number][]) {
    for (let k = 0; k < n; k++) {
      for (let tries = 0; tries < 50; tries++) {
        const x = 1.2 + rng() * (cols - 2.4), y = 2.5 + rng() * (rows - 5);
        if (free(x, y) && containers.every((c) => Math.hypot(c.x - x, c.y - y) > 2)) { containers.push({ kind, x, y }); break; }
      }
    }
  }
  const drums: RoomLayout['drums'] = [];
  for (let k = 0; k < def.explosive; k++) {
    for (let tries = 0; tries < 60; tries++) {
      const x = 1.4 + rng() * (cols - 2.8), y = 3 + rng() * (rows - 6);
      if (free(x, y, 0.9) && containers.every((c) => Math.hypot(c.x - x, c.y - y) > 1.6) && drums.every((d) => Math.hypot(d.x - x, d.y - y) > 2.2)) { drums.push({ x, y }); break; }
    }
  }
  const decor: Decor[] = [];
  for (const d of theme.decor) for (let k = 0; k < d.n; k++) decor.push({ t: d.t, x: 1.2 + rng() * (cols - 2.4), y: 1.5 + rng() * (rows - 3), w: 1.5 + rng() * 2, a: (rng() - 0.5) * 2 });
  return { cols, rows, solids, containers, drums, decor, start, exit };
}

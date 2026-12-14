import type { PoiKind } from './worldMap';

export const SCENE_COLS = 12;
export const SCENE_ROWS = 16;

export type PropType =
  | 'shelf' | 'freezer' | 'fridge' | 'counter' | 'bed' | 'partition' | 'cabinet' | 'supply'
  | 'pump' | 'barrel' | 'car' | 'crate' | 'machine' | 'conveyor' | 'sofa' | 'table' | 'wardrobe' | 'egg' | 'web';

/** Vật cản / đồ nội thất (đơn vị ô). `loot` = có thể chứa đồ rơi ra (kệ, tủ...). */
export interface Prop { t: PropType; x: number; y: number; w: number; h: number; loot?: boolean }

export interface SceneLayout {
  floorA: string; floorB: string; wall: string; wallTop: string;
  /** Kiểu sàn: ô vuông xen kẽ, ván gỗ hoặc đất. */
  pattern: 'tile' | 'wood' | 'dirt';
  name: string;
  props: readonly Prop[];
}

const L = (t: PropType, x: number, y: number, w = 1, h = 1, loot = true): Prop => ({ t, x, y, w, h, loot });
const N = (t: PropType, x: number, y: number, w = 1, h = 1): Prop => ({ t, x, y, w, h, loot: false });

/** Vùng đi được: x 1..10, y 1..15. Cửa vào ở giữa hàng dưới cùng. Mỗi bố cục luôn chừa lối đi thông suốt. */
export const SCENE_LAYOUTS: Record<PoiKind, SceneLayout> = {
  supermarket: {
    name: 'Siêu thị', floorA: '#cdbb98', floorB: '#bfab86', wall: '#3a3027', wallTop: '#5a4a3a', pattern: 'tile',
    props: [
      L('fridge', 1, 1, 2), L('fridge', 3, 1, 2), L('fridge', 7, 1, 2), L('fridge', 9, 1, 2),
      L('shelf', 1, 4, 4), L('shelf', 7, 4, 4), L('freezer', 3, 7, 6), L('shelf', 1, 10, 4), L('shelf', 7, 10, 4),
      N('counter', 1, 13, 3), N('counter', 8, 13, 3),
    ],
  },
  store: {
    name: 'Cửa hàng', floorA: '#b9a47a', floorB: '#a89369', wall: '#34291f', wallTop: '#54432f', pattern: 'wood',
    props: [
      L('shelf', 1, 1, 4), L('shelf', 7, 1, 4), L('cabinet', 1, 4, 1, 3), L('cabinet', 10, 4, 1, 3),
      N('counter', 4, 7, 4), L('crate', 1, 10, 2, 2), L('crate', 9, 10, 2, 2), L('shelf', 4, 11, 4),
    ],
  },
  hospital: {
    name: 'Bệnh viện', floorA: '#dfe9ee', floorB: '#c9dbe3', wall: '#27363f', wallTop: '#4a6575', pattern: 'tile',
    props: [
      N('partition', 4, 1, 1, 5), N('partition', 7, 1, 1, 5),
      L('bed', 1, 2, 2), L('bed', 1, 4, 2), L('bed', 9, 2, 2), L('bed', 9, 4, 2), L('cabinet', 5, 1, 2),
      L('supply', 1, 9, 2, 2), L('supply', 9, 9, 2, 2), L('bed', 4, 9, 1, 2), L('bed', 7, 9, 1, 2), N('counter', 4, 12, 4),
    ],
  },
  gas: {
    name: 'Trạm xăng', floorA: '#8d9096', floorB: '#7f8288', wall: '#2c2f33', wallTop: '#4d5258', pattern: 'tile',
    props: [
      L('shelf', 1, 1, 3), N('counter', 6, 2, 3), L('cabinet', 10, 1, 1, 3),
      L('pump', 2, 6, 1, 2), L('pump', 5, 6, 1, 2), L('pump', 8, 6, 1, 2),
      L('barrel', 1, 10), L('barrel', 10, 10), L('car', 3, 10, 2, 3), L('crate', 8, 11, 2, 2),
    ],
  },
  factory: {
    name: 'Nhà máy / Kho', floorA: '#6a6d70', floorB: '#5f6265', wall: '#222426', wallTop: '#43474b', pattern: 'tile',
    props: [
      L('machine', 1, 1, 3, 2), L('machine', 8, 1, 3, 2), N('conveyor', 4, 4, 4), L('crate', 1, 5, 2, 2), L('crate', 9, 5, 2, 2),
      L('barrel', 1, 9), L('barrel', 2, 9), L('machine', 4, 8, 4, 2), L('crate', 9, 10, 2, 2), L('crate', 1, 12, 2, 1),
    ],
  },
  nest: {
    name: 'Hang ổ quái', floorA: '#2d2733', floorB: '#262030', wall: '#120e16', wallTop: '#2a2133', pattern: 'dirt',
    props: [
      L('egg', 1, 1, 2, 2), L('egg', 9, 1, 2, 2), N('web', 4, 1, 4, 1), L('egg', 2, 5), L('egg', 9, 6), N('web', 5, 7, 2, 1),
      L('crate', 1, 9, 2, 2), L('egg', 9, 10, 2, 2), L('crate', 4, 11, 1, 1),
    ],
  },
  player: {
    name: 'Căn cứ bỏ hoang', floorA: '#a58b66', floorB: '#977e5b', wall: '#30251b', wallTop: '#50402e', pattern: 'wood',
    props: [
      L('wardrobe', 1, 1, 2), L('bed', 9, 1, 2), N('table', 4, 3, 3, 2), L('sofa', 1, 6, 1, 3), L('cabinet', 9, 6, 2),
      L('crate', 9, 9, 2, 2), L('table', 3, 10, 2, 1), L('wardrobe', 6, 11, 2),
    ],
  },
  alliance: { name: 'Lãnh thổ', floorA: '#8a8a7a', floorB: '#7c7c6e', wall: '#2a2a22', wallTop: '#4a4a3c', pattern: 'tile', props: [L('crate', 2, 3, 2, 2), L('crate', 8, 6, 2, 2)] },
  strategic: { name: 'Điểm chiến lược', floorA: '#8a8a7a', floorB: '#7c7c6e', wall: '#2a2a22', wallTop: '#4a4a3c', pattern: 'tile', props: [L('crate', 2, 3, 2, 2), L('crate', 8, 6, 2, 2)] },
};

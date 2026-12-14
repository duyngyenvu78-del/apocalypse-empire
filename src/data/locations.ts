import type { LocationDef, LocationId } from '@/core/types';

export const LOCATIONS: Record<LocationId, LocationDef> = {
  supermarket: {
    id: 'supermarket',
    name: 'Siêu thị',
    icon: '🛒',
    desc: 'Nhiều thực phẩm, gỗ và vải. Khá an toàn.',
    minDay: 1,
    rooms: 4,
    danger: 1.0,
    rewardMult: 1.0,
    weaponDropChance: 0.04,
    loot: [
      { resource: 'food', weight: 10, min: 2, max: 5 },
      { resource: 'wood', weight: 5, min: 2, max: 4 },
      { resource: 'cloth', weight: 5, min: 1, max: 3 },
      { resource: 'scrap', weight: 4, min: 1, max: 3 },
      { resource: 'ammo', weight: 1, min: 2, max: 3 },
      { resource: 'fuel', weight: 2, min: 1, max: 2 },
    ],
  },
  store: {
    id: 'store',
    name: 'Cửa hàng',
    icon: '🏪',
    desc: 'Phế liệu và đạn dược, đôi khi có vũ khí.',
    minDay: 1,
    rooms: 4,
    danger: 1.1,
    rewardMult: 1.1,
    weaponDropChance: 0.1,
    loot: [
      { resource: 'scrap', weight: 10, min: 2, max: 5 },
      { resource: 'ammo', weight: 6, min: 2, max: 5 },
      { resource: 'fuel', weight: 5, min: 1, max: 3 },
      { resource: 'cloth', weight: 5, min: 1, max: 3 },
      { resource: 'wood', weight: 3, min: 1, max: 3 },
      { resource: 'food', weight: 3, min: 1, max: 3 },
    ],
  },
  hospital: {
    id: 'hospital',
    name: 'Bệnh viện',
    icon: '🏥',
    desc: 'Thuốc và hóa chất quý. Rất nguy hiểm.',
    minDay: 3,
    rooms: 5,
    danger: 1.3,
    rewardMult: 1.3,
    weaponDropChance: 0.05,
    loot: [
      { resource: 'medicine', weight: 8, min: 1, max: 2 },
      { resource: 'chemical', weight: 8, min: 1, max: 3 },
      { resource: 'fuel', weight: 4, min: 1, max: 3 },
      { resource: 'cloth', weight: 6, min: 1, max: 3 },
      { resource: 'food', weight: 2, min: 1, max: 3 },
      { resource: 'scrap', weight: 2, min: 1, max: 3 },
    ],
  },
};

export const LOCATION_LIST: LocationDef[] = Object.values(LOCATIONS);

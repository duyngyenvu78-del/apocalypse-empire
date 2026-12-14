import type { ResourceDef, ResourceId } from '@/core/types';

export const RESOURCES: Record<ResourceId, ResourceDef> = {
  food: { id: 'food', name: 'Thực phẩm', icon: '🥫', value: 4 },
  medicine: { id: 'medicine', name: 'Thuốc', icon: '💊', value: 15 },
  scrap: { id: 'scrap', name: 'Phế liệu', icon: '🔩', value: 4 },
  wood: { id: 'wood', name: 'Gỗ', icon: '🪵', value: 3 },
  cloth: { id: 'cloth', name: 'Vải', icon: '🧵', value: 4 },
  chemical: { id: 'chemical', name: 'Hóa chất', icon: '🧪', value: 10 },
  ammo: { id: 'ammo', name: 'Đạn', icon: '🟡', value: 5 },
};

export const RESOURCE_IDS = Object.keys(RESOURCES) as ResourceId[];

import type { CropDef, CropId } from '@/core/types';

export const CROPS: Record<CropId, CropDef> = {
  potato: { id: 'potato', name: 'Khoai tây', icon: '🥔', growDays: 2, seedCost: 6, yield: { food: 4 } },
  tomato: { id: 'tomato', name: 'Cà chua', icon: '🍅', growDays: 3, seedCost: 9, yield: { food: 7 } },
  corn: { id: 'corn', name: 'Ngô', icon: '🌽', growDays: 3, seedCost: 12, yield: { food: 9 } },
  herb: { id: 'herb', name: 'Thảo dược', icon: '🌿', growDays: 3, seedCost: 10, yield: { medicine: 2 } },
};

export const CROP_LIST: CropDef[] = Object.values(CROPS);

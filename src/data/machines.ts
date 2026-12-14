import { machineMult, upgradeGold } from '@/core/balance';
import type { MachineKind, ResourceId, Resources } from '@/core/types';

/**
 * Cấu hình TẤT CẢ loại máy ở một nơi. Cảnh canvas vẽ chung một kiểu (đế + icon + hiệu ứng theo `fx`).
 * Số liệu tăng theo cấp nằm ở core/balance.ts (machineMult, upgradeGold, upgradeSec).
 */
export interface MachineDef {
  id: MachineKind;
  name: string;
  icon: string;
  color: string;
  desc: string;
  fx: 'bolt' | 'flame' | 'spikes' | 'power';
  /** Tầm (đơn vị thế giới), sát thương mỗi đòn, giây giữa 2 đòn (cấp 1). */
  range: number;
  damage: number;
  interval: number;
  /** Sức mạnh phòng thủ ban đêm (cấp 1). */
  nightPower: number;
  /** Tiếp tế: vật phẩm → đơn vị. null = không cần. */
  supply: { resource: ResourceId; unitsPerItem: number; cap: number } | null;
  /** Cần điện từ máy phát điện mới chạy. */
  needsPower: boolean;
  /** Số máy một máy phát cấp 1 cấp điện được (generator). */
  powerSlots?: number;
  buildGold: number;
  buildCost: Partial<Resources>;
  upgradeGold: number;
  upgradeCost: Partial<Resources>; // × cấp hiện tại
}

export const MACHINES: Record<MachineKind, MachineDef> = {
  tower: {
    id: 'tower', name: 'Tháp súng', icon: '🔫', color: '#5b7bb5', fx: 'bolt', desc: 'Bắn xa, cần đạn.',
    range: 130, damage: 14, interval: 0.9, nightPower: 10,
    supply: { resource: 'ammo', unitsPerItem: 6, cap: 36 }, needsPower: false,
    buildGold: 80, buildCost: { scrap: 6, wood: 4 }, upgradeGold: 60, upgradeCost: { scrap: 3 },
  },
  spikes: {
    id: 'spikes', name: 'Bẫy gai', icon: '🪤', color: '#8a8f99', fx: 'spikes', desc: 'Gây sát thương khi quái đi qua, cần điện.',
    range: 26, damage: 7, interval: 0.5, nightPower: 8,
    supply: null, needsPower: true,
    buildGold: 60, buildCost: { scrap: 8, wood: 2 }, upgradeGold: 50, upgradeCost: { scrap: 3, wood: 1 },
  },
  flamer: {
    id: 'flamer', name: 'Máy phun lửa', icon: '🔥', color: '#d4672b', fx: 'flame', desc: 'Tầm gần, rất mạnh, cần nhiên liệu.',
    range: 58, damage: 26, interval: 0.6, nightPower: 16,
    supply: { resource: 'fuel', unitsPerItem: 8, cap: 32 }, needsPower: false,
    buildGold: 140, buildCost: { scrap: 10, chemical: 3 }, upgradeGold: 100, upgradeCost: { scrap: 4, chemical: 1 },
  },
  generator: {
    id: 'generator', name: 'Máy phát điện', icon: '⚡', color: '#d4b82b', fx: 'power', desc: 'Cấp điện cho máy khác (mỗi cấp 3 thêm 1 máy), cần nhiên liệu.',
    range: 0, damage: 0, interval: 5, nightPower: 0,
    supply: { resource: 'fuel', unitsPerItem: 10, cap: 40 }, needsPower: false, powerSlots: 2,
    buildGold: 100, buildCost: { scrap: 8, chemical: 2 }, upgradeGold: 70, upgradeCost: { scrap: 3, chemical: 1 },
  },
};
export const MACHINE_LIST = Object.values(MACHINES);

export const machineDamage = (d: MachineDef, level: number): number => Math.round(d.damage * machineMult(level));
export const machineRange = (d: MachineDef, level: number): number => d.range * 1.04 ** (level - 1);
export const machineUpgradeGold = (d: MachineDef, level: number): number => upgradeGold(d.upgradeGold, level);
export const machineUpgradeCost = (d: MachineDef, level: number): Partial<Resources> =>
  Object.fromEntries(Object.entries(d.upgradeCost).map(([k, v]) => [k, (v ?? 0) * level]));

import { gemPriceOf } from '@/core/balance';
import type { Resources } from '@/core/types';
import type { ShopOffer } from './shop';

/** Gói kim cương mua bằng tiền thật. `vnd` chỉ để hiển thị; giá thật do cổng thanh toán/server quyết định. */
export interface GemPack { id: string; name: string; icon: string; gems: number; bonus: number; vnd: number }
export const GEM_PACKS: GemPack[] = [
  { id: 'gems_60', name: 'Túi nhỏ', icon: '💎', gems: 60, bonus: 0, vnd: 25000 },
  { id: 'gems_300', name: 'Túi vừa', icon: '💎', gems: 300, bonus: 20, vnd: 119000 },
  { id: 'gems_650', name: 'Hòm kim cương', icon: '💎', gems: 650, bonus: 70, vnd: 249000 },
  { id: 'gems_1400', name: 'Két kim cương', icon: '💎', gems: 1400, bonus: 200, vnd: 499000 },
];

/** Gói khởi đầu: mua MỘT LẦN. Chỉ có tiện lợi (kim cương, vàng, nhu yếu phẩm) – không có đồ độc quyền sức mạnh. */
export interface StarterPack { id: 'starter'; name: string; icon: string; vnd: number; gems: number; gold: number; items: Partial<Resources> }
export const STARTER_PACK: StarterPack = {
  id: 'starter', name: 'Gói Khởi Đầu', icon: '🎁', vnd: 49000, gems: 150, gold: 3000,
  items: { food: 30, medicine: 8, ammo: 60, scrap: 40, wood: 30 },
};

export type ProductId = GemPack['id'] | StarterPack['id'];
export const productOf = (id: string): GemPack | StarterPack | undefined => (id === STARTER_PACK.id ? STARTER_PACK : GEM_PACKS.find((p) => p.id === id));

/** Gói vàng mua bằng kim cương (giá đã nhân hệ số gemPriceMult). */
export const COIN_PACKS: ShopOffer[] = [
  { id: 'coin_1500', name: 'Túi vàng nhỏ', icon: '🪙', desc: '+1.500 Vàng', currency: 'gems', price: gemPriceOf(10), reward: { kind: 'gold', amount: 1500 } },
  { id: 'coin_8500', name: 'Túi vàng vừa', icon: '🪙', desc: '+8.500 Vàng', currency: 'gems', price: gemPriceOf(50), reward: { kind: 'gold', amount: 8500 } },
  { id: 'coin_20000', name: 'Hòm vàng', icon: '🪙', desc: '+20.000 Vàng', currency: 'gems', price: gemPriceOf(110), reward: { kind: 'gold', amount: 20000 } },
];

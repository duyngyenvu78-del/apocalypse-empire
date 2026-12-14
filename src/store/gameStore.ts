import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Result } from '@/core/result';
import { SAVE_VERSION, createInitialState } from '@/core/stateUtils';
import type { AdPlacement, CropId, GameState, LocationId, ResourceId } from '@/core/types';
import type { ShopOffer } from '@/data/shop';
import { playSfx } from '@/audio/audio';
import { getWeapon } from '@/data/weapons';
import { leaderboardService, saveStorage, showRewardedAd } from '@/services';
import { SAVE_KEY } from '@/services/storage/localStorageAdapter';
import { applyAdReward, adsLeft } from '@/systems/ads';
import { craft } from '@/systems/crafting';
import { buyOffer, equip, sellResource, sellWeapon } from '@/systems/economy';
import * as exp from '@/systems/expedition';
import { buyPlot, harvest, plant } from '@/systems/farming';
import { doubleRest, endDay, useMedicineAtBase } from '@/systems/survival';
import { useUiStore } from './uiStore';

interface GameActions {
  plant: (plot: number, crop: CropId) => void;
  harvest: (plot: number) => void;
  buyPlot: () => void;
  craft: (recipeId: string) => void;
  endDay: () => void;
  healAtBase: () => void;
  buy: (offer: ShopOffer) => void;
  equip: (weaponId: string) => void;
  sellWeapon: (weaponId: string) => void;
  sellResource: (id: ResourceId, amount: number) => void;
  startExpedition: (loc: LocationId) => void;
  attack: () => void;
  useMedicine: () => void;
  flee: () => void;
  proceed: () => void;
  retreat: () => void;
  closeRun: () => void;
  watchAd: (placement: AdPlacement) => Promise<void>;
  doubleRest: (restHeal: number) => Promise<boolean>;
  resetSave: () => void;
}

interface GameStore {
  game: GameState;
  actions: GameActions;
}

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => {
      /** Chạy một hàm logic thuần; thành công thì cập nhật state, thất bại thì báo toast lỗi. */
      const apply = (fn: (g: GameState) => Result): boolean => {
        const r = fn(get().game);
        const ui = useUiStore.getState();
        if (!r.ok) {
          ui.toast(r.error, 'error');
          return false;
        }
        const before = get().game;
        set({ game: r.state });
        const lootSum = (g: GameState) => (g.run ? Object.values(g.run.loot).reduce((a, b) => a + (b ?? 0), 0) + g.run.gold : 0);
        if (r.state.gold > before.gold || lootSum(r.state) > lootSum(before)) playSfx(r.state.gold > before.gold ? 'gold' : 'pickup');
        if (r.state.run?.enemy && r.state.run.enemy.defId !== before.run?.enemy?.defId) playSfx('roar');
        if (r.message) ui.toast(r.message);
        return true;
      };

      const actions: GameActions = {
        plant: (i, c) => void (apply((g) => plant(g, i, c)) && playSfx('plant')),
        harvest: (i) => void apply((g) => harvest(g, i)),
        buyPlot: () => void apply(buyPlot),
        craft: (id) => void apply((g) => craft(g, id)),
        healAtBase: () => void apply(useMedicineAtBase),
        buy: (o) => void apply((g) => buyOffer(g, o)),
        equip: (id) => void apply((g) => equip(g, id)),
        sellWeapon: (id) => void apply((g) => sellWeapon(g, id)),
        sellResource: (id, n) => void apply((g) => sellResource(g, id, n)),
        startExpedition: (loc) => void apply((g) => exp.startExpedition(g, loc)),
        attack: () => {
          playSfx(getWeapon(get().game.equipped).usesAmmo ? 'shoot' : 'slash');
          apply((g) => exp.attack(g));
        },
        useMedicine: () => void apply((g) => exp.useMedicine(g)),
        flee: () => void apply((g) => exp.flee(g)),
        proceed: () => void apply((g) => exp.proceed(g)),
        retreat: () => void apply(exp.retreat),
        closeRun: () => void apply(exp.closeRun),

        endDay: () => {
          const res = endDay(get().game);
          if ('error' in res) return useUiStore.getState().toast(res.error, 'error');
          set({ game: res.state });
          playSfx('newDay');
          useUiStore.getState().showNightReport(res.report);
          const g = res.state;
          void leaderboardService.submitScore({
            playerId: g.profile.playerId,
            name: g.profile.name,
            bestDay: g.bestDay,
            kills: g.stats.kills,
            updatedAt: Date.now(),
          });
        },

        watchAd: async (placement) => {
          const g = get().game;
          const ui = useUiStore.getState();
          if (placement === 'doubleLoot') {
            if (!(await showRewardedAd(placement))) return ui.toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
            return void apply(exp.doubleReward);
          }
          if (placement === 'doubleRest') return;
          if (adsLeft(g, placement) <= 0) return ui.toast('Hết lượt xem hôm nay. Quay lại vào ngày mai!', 'error');
          // Kiểm tra điều kiện TRƯỚC khi chiếu quảng cáo, tránh bắt người chơi xem rồi không nhận được gì.
          if (applyAdReward(g, placement).ok === false) return void apply((s) => applyAdReward(s, placement));
          if (!(await showRewardedAd(placement))) return ui.toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
          if (apply((s) => applyAdReward(s, placement)) && placement === 'chest') playSfx('chest');
        },

        doubleRest: async (restHeal) => {
          if (!(await showRewardedAd('doubleRest'))) {
            useUiStore.getState().toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
            return false;
          }
          return apply((s) => doubleRest(s, restHeal));
        },

        resetSave: () => set({ game: createInitialState() }),
      };

      return { game: createInitialState(), actions };
    },
    {
      name: SAVE_KEY,
      version: SAVE_VERSION,
      storage: createJSONStorage(() => saveStorage),
      partialize: (s) => ({ game: s.game }),
      // Khi đổi cấu trúc save: tăng SAVE_VERSION và vá dữ liệu cũ ở đây.
      migrate: (persisted) => persisted as GameStore,
      // Save cũ thiếu trường mới → lấy giá trị mặc định từ state khởi tạo.
      merge: (persisted, current) => {
        const p = (persisted as Partial<GameStore> | undefined)?.game;
        return { ...current, game: p ? { ...current.game, ...p } : current.game };
      },
    },
  ),
);

export const useGame = <T,>(selector: (g: GameState) => T): T => useGameStore((s) => selector(s.game));
export const useActions = (): GameActions => useGameStore((s) => s.actions);

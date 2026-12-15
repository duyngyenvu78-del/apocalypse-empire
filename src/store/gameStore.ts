import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Result } from '@/core/result';
import { BALANCE } from '@/core/balance';
import { SAVE_VERSION, addResources, createInitialState, migrateGame } from '@/core/stateUtils';
import type { AdPlacement, BuildingId, CropId, GameState, LocationId, MachineKind, ResourceId, WearSlot } from '@/core/types';
import type { ShopOffer } from '@/data/shop';
import { playSfx } from '@/audio/audio';
import { getWeapon } from '@/data/weapons';
import { allianceService, chatService, leaderboardService, saveStorage, showRewardedAd, territoryService } from '@/services';
import { SAVE_KEY } from '@/services/storage/localStorageAdapter';
import { applyAdReward, adsLeft } from '@/systems/ads';
import { craft } from '@/systems/crafting';
import { buyAllianceItem } from '@/systems/allianceShop';
import { buyCosmetic, equipCosmetic } from '@/systems/cosmetics';
import { claimQuest, trackQuests } from '@/systems/quests';
import { claimObjective } from '@/systems/onboarding';
import { buyOffer, equip, sellResource, sellWeapon, unequip } from '@/systems/economy';
import { repairGear, upgradeGear } from '@/systems/gear';
import * as bld from '@/systems/buildings';
import * as exp from '@/systems/expedition';
import { buyPlot, harvest, plant } from '@/systems/farming';
import * as mach from '@/systems/machines';
import * as wm from '@/systems/worldmap';
import { assignSurvivor, leaderboardEntryOf, type SurvivorRole } from '@/systems/survivors';
import { checkWeeklyReset as settleTerritoryWeek, needsWeeklyReset, supplyPoint, weekEndsAt } from '@/systems/territory';
import { checkDailyReset, checkWeeklyReset, hitNight, repairFence, settleOpenedGame, spendEnergy, stepClock, type ClockEvent, type NightReport } from '@/systems/clock';
import type { Poi } from '@/data/worldMap';
import { doubleRest, useMedicineAtBase } from '@/systems/survival';
import { useUiStore } from './uiStore';

interface GameActions {
  plant: (plot: number, crop: CropId) => void;
  harvest: (plot: number) => void;
  buyPlot: () => void;
  craft: (recipeId: string) => void;
  /** Nhịp đồng hồ ngày-đêm (giây thực đã trôi khi game đang hiển thị). */
  tick: (dt: number) => void;
  /** Mở game: chốt ngày/tuần thật, tua nốt đêm dang dở. */
  openGame: () => void;
  /** Quay lại tab: chỉ kiểm tra ngày/tuần thật (đồng hồ không chạy khi ẩn). */
  checkDays: () => void;
  repairFence: () => void;
  /** Cảnh canvas: trả năng lượng khi bắt đầu đánh quái ban ngày. */
  engage: () => boolean;
  killReward: (r: { kind: string; amount: number }) => void;
  /** Trừ lại đồ đã lục khi gục/rút lui giữa chừng trong cảnh địa điểm. */
  forfeitLoot: (loot: Record<string, number>, gold: number) => void;
  hitNight: (dmg: number, side?: number) => void;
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
  startTrip: (poi: Poi, squad?: string[]) => void;
  upgradeGear: (id: string) => void;
  repairGear: (id: string) => void;
  unequip: (slot: WearSlot) => void;
  useItem: (id: string) => void;
  build: (id: BuildingId) => void;
  speedUpBuilding: () => Promise<void>;
  assignSurvivor: (role: SurvivorRole, delta: 1 | -1) => void;
  scout: (dir: number) => void;
  finishTrip: (poi: Poi) => void;
  dismissReport: () => void;
  retreat: () => void;
  closeRun: () => void;
  watchAd: (placement: AdPlacement) => Promise<void>;
  doubleRest: (restHeal: number) => Promise<boolean>;
  buyCosmetic: (id: string) => void;
  equipCosmetic: (id: string) => void;
  buyAllianceItem: (id: string) => void;
  claimQuest: (id: string) => void;
  claimObjective: () => void;
  dismissOnboarding: () => void;
  buildMachine: (kind: MachineKind, slot: number) => void;
  openSlot: (slot: number) => void;
  upgradeMachine: (id: string) => void;
  refillMachine: (id: string) => void;
  speedUpMachine: (id: string) => Promise<void>;
  /** Cảnh canvas báo tiêu hao đạn/nhiên liệu; đồng thời hoàn tất nâng cấp đã đủ giờ. */
  tickMachines: (usage?: Record<string, number>) => void;
  supplyPoint: (pointId: string, res: ResourceId) => void;
  /** Đồng bộ liên minh hiện tại và chốt tuần nếu đã hết (gọi khi mở bản đồ). */
  syncTerritory: () => Promise<void>;
  rename: (name: string) => void;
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
        set({ game: trackQuests(before, r.state) });
        const lootSum = (g: GameState) => (g.run ? Object.values(g.run.loot).reduce((a, b) => a + (b ?? 0), 0) + g.run.gold : 0);
        if (r.state.gold > before.gold || lootSum(r.state) > lootSum(before)) playSfx(r.state.gold > before.gold ? 'gold' : 'pickup');
        if (r.state.run?.enemy && r.state.run.enemy.defId !== before.run?.enemy?.defId) playSfx('roar');
        if (r.message) ui.toast(r.message);
        return true;
      };

      const handleClockEvents = (events: ClockEvent[], report?: NightReport) => {
        const ui = useUiStore.getState();
        if (events.includes('dusk')) { ui.toast('🚨 Đêm đang đến! Củng cố hàng rào!', 'error'); playSfx('siren'); }
        if (events.includes('nightStart')) playSfx('roar');
        if (events.includes('breach')) ui.toast('💥 Rào bị phá! Quái cướp lương thực và xu.', 'error');
        if (report) {
          playSfx('newDay');
          ui.showNightReport(report);
          void leaderboardService.submitScore(leaderboardEntryOf(get().game));
        }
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
        upgradeGear: (id) => void apply((g) => upgradeGear(g, id)),
        repairGear: (id) => void apply((g) => repairGear(g, id)),
        unequip: (slot) => void apply((g) => unequip(g, slot)),
        useItem: (id) => void apply((g) => exp.useItem(g, id)),
        build: (id) => void apply((g) => bld.startBuilding(g, id)),
        speedUpBuilding: async () => {
          const err = bld.canSpeedUpBuilding(get().game);
          if (err) return useUiStore.getState().toast(err, 'error');
          if (!(await showRewardedAd('speedUp'))) return useUiStore.getState().toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
          void apply((g) => bld.speedUpBuilding(g));
        },
        assignSurvivor: (role, delta) => void apply((g) => assignSurvivor(g, role, delta)),
        scout: (dir) => void apply((g) => wm.scout(g, dir)),
        startTrip: (poi, squad) => void apply((g) => wm.startTrip(g, poi, Date.now(), squad)),
        finishTrip: (poi) => {
          if (!apply((g) => wm.finishTrip(g, poi))) return;
          playSfx('pickup');
          // Dọn tổ quái thành công → báo vào kênh chat Liên minh.
          const g = get().game, pts = g.world.report?.contrib ?? 0;
          if (pts > 0 && g.territory.allianceId) chatService.postSystem('alliance', g.territory.allianceId, `🚩 ${g.profile.name} vừa dọn tổ quái, +${pts} điểm đóng góp`);
        },
        dismissReport: () => void apply(wm.dismissReport),
        retreat: () => void apply(exp.retreat),
        closeRun: () => void apply(exp.closeRun),

        tick: (dt) => {
          const before = get().game;
          const r = stepClock(before, dt);
          const g = bld.settleBuildings(mach.settleMachines(r.state));
          set({ game: r.report ? trackQuests(before, g) : g });
          handleClockEvents(r.events, r.report);
        },
        openGame: () => {
          actions.checkDays();
          const opened = bld.settleBuildings(get().game);
          if (opened !== get().game) set({ game: opened });
          const r = settleOpenedGame(get().game);
          if (r.state !== get().game) set({ game: trackQuests(get().game, r.state) });
          handleClockEvents(r.events.filter((e) => e === 'nightEnd'), r.report);
          void actions.syncTerritory();
        },
        checkDays: () => {
          const now = Date.now(), before = get().game;
          const d = checkDailyReset(before, now);
          const w = checkWeeklyReset(d.state, now);
          if (w.state !== before) set({ game: trackQuests(before, w.state) });
          if (d.isNew) { playSfx('newDay'); useUiStore.getState().showDaySplash(w.state.day); }
        },
        repairFence: () => void apply(repairFence),
        engage: () => {
          const r = spendEnergy(get().game, BALANCE.dayMonsters.energyPerEngage);
          if (!r.ok) { useUiStore.getState().toast(r.error, 'error'); return false; }
          set({ game: r.state });
          return true;
        },
        killReward: (r) => {
          const g = get().game;
          const res = r.kind === 'gold' ? g.resources : addResources(g.resources, { [r.kind]: r.amount });
          const n = { ...g, gold: g.gold + (r.kind === 'gold' ? r.amount : 0), resources: res, stats: { ...g.stats, kills: g.stats.kills + 1 } };
          set({ game: trackQuests(g, n) });
        },
        forfeitLoot: (loot, gold) => {
          const g = get().game;
          const res = { ...g.resources } as Record<string, number>;
          for (const [k, n] of Object.entries(loot)) res[k] = Math.max(0, (res[k] ?? 0) - n);
          set({ game: { ...g, gold: Math.max(0, g.gold - gold), resources: res as typeof g.resources } });
        },
        hitNight: (dmg, side) => set({ game: hitNight(get().game, dmg, side) }),

        watchAd: async (placement) => {
          const g = get().game;
          const ui = useUiStore.getState();
          if (placement === 'doubleLoot') {
            if (!(await showRewardedAd(placement))) return ui.toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
            return void apply(exp.doubleReward);
          }
          if (placement === 'doubleRest' || placement === 'speedUp') return;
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

        buyCosmetic: (id) => void apply((g) => buyCosmetic(g, id)),
        equipCosmetic: (id) => void apply((g) => equipCosmetic(g, id)),
        buyAllianceItem: (id) => void apply((g) => buyAllianceItem(g, id)),
        claimQuest: (id) => void (apply((g) => claimQuest(g, id)) && playSfx('gold')),
        claimObjective: () => void (apply(claimObjective) && playSfx('gold')),
        dismissOnboarding: () => set({ game: { ...get().game, onboarding: { ...get().game.onboarding, dismissed: true } } }),
        buildMachine: (k, slot) => void apply((g) => mach.buildMachine(g, k, slot)),
        openSlot: (slot) => void apply((g) => mach.openSlot(g, slot)),
        upgradeMachine: (id) => void apply((g) => mach.startUpgrade(g, id)),
        refillMachine: (id) => void apply((g) => mach.refill(g, id)),
        speedUpMachine: async (id) => {
          const err = mach.canSpeedUp(get().game, id);
          if (err) return useUiStore.getState().toast(err, 'error');
          if (!(await showRewardedAd('speedUp'))) return useUiStore.getState().toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
          void apply((g) => mach.speedUp(g, id));
        },
        tickMachines: (usage) => {
          const g = get().game;
          let n = usage && Object.keys(usage).length ? mach.consumeSupply(g, usage) : g;
          n = bld.settleBuildings(mach.settleMachines(n));
          if (n !== g) set({ game: n });
        },
        supplyPoint: (id, res) => void apply((g) => supplyPoint(g, id, res)),
        syncTerritory: async () => {
          const me = await allianceService.current(get().game.profile.playerId).catch(() => null);
          const t0 = get().game.territory, aid = me?.id ?? null, an = me?.name ?? '';
          if (t0.allianceId !== aid || t0.allianceName !== an) set({ game: { ...get().game, territory: { ...t0, allianceId: aid, allianceName: an } } });
          const now = Date.now();
          if (!needsWeeklyReset(get().game, now)) return;
          const wk = get().game.territory.weekId;
          const board = wk > 0 ? await territoryService.board(wk, weekEndsAt(wk)) : {};
          const n = settleTerritoryWeek(get().game, now, board);
          set({ game: n });
          if (n.territory.last?.weekId === wk) useUiStore.getState().toast(n.territory.last.message);
        },
        rename: (name) => {
          const n = name.trim().slice(0, 20);
          if (n) set({ game: { ...get().game, profile: { ...get().game.profile, name: n } } });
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
      // Save cũ → cấu trúc mới (xem migrateGame). Giữ nguyên key localStorage hiện có.
      migrate: (persisted) => ({ game: migrateGame((persisted as Partial<GameStore> | undefined)?.game) }) as GameStore,
      merge: (persisted, current) => {
        const p = (persisted as Partial<GameStore> | undefined)?.game;
        return { ...current, game: p ? migrateGame(p) : current.game };
      },
    },
  ),
);

export const useGame = <T,>(selector: (g: GameState) => T): T => useGameStore((s) => selector(s.game));
export const useActions = (): GameActions => useGameStore((s) => s.actions);

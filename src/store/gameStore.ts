import { create } from 'zustand';
import { persist, type PersistStorage } from 'zustand/middleware';
import { fail, ok, type Result } from '@/core/result';
import { BALANCE, FRAGMENT_DROP, IDLE, fenceSideMaxOf, maxHpOf, type ChestId } from '@/core/balance';
import { getWeapon } from '@/data/weapons';
import { addResources, createInitialState, migrateGame } from '@/core/stateUtils';
import type { AdPlacement, BuildingId, CropId, Gender, GameState, LocationId, MachineKind, ResourceId, Settings, WearSlot } from '@/core/types';
import type { ShopOffer } from '@/data/shop';
import { STORY_CHOICES } from '@/data/story';
import { playSfx, weaponSfx, type Sfx } from '@/audio/audio';
import { allianceService, chatService, leaderboardService, paymentService, saveStorage, showRewardedAd, territoryService } from '@/services';
import { SAVE_KEY, flushSave, setSaveNotifier, setSaveQuiet } from '@/services/storage/localStorageAdapter';
import { applyAdReward, adsLeft } from '@/systems/ads';
import { craft } from '@/systems/crafting';
import { buyAllianceItem } from '@/systems/allianceShop';
import { buyShopItem, placeShopItem } from '@/systems/shopItems';
import { buyCosmetic, equipCosmetic, renameProfile } from '@/systems/cosmetics';
import { claimAllQuests, claimQuest, trackQuests } from '@/systems/quests';
import type { Drop } from '@/systems/chests';
import { buyOutfit, equipOutfit, gainXp, selectCharacter } from '@/systems/progress';
import { claimObjective } from '@/systems/onboarding';
import { buyOffer, equip, sellResource, sellWeapon, unequip } from '@/systems/economy';
import { repairGear, upgradeGear } from '@/systems/gear';
import * as bld from '@/systems/buildings';
import * as exp from '@/systems/expedition';
import { settleRaid, startRaid, sweepRaid, type RaidResult } from '@/systems/raid';
import type { RaidKind } from '@/data/raids';
import { buyPlot, harvest, plant } from '@/systems/farming';
import * as mach from '@/systems/machines';
import * as wm from '@/systems/worldmap';
import * as hs from '@/systems/houses';
import type { HouseDef } from '@/data/survivorHouses';
import { assignSurvivor, leaderboardEntryOf, type SurvivorRole } from '@/systems/survivors';
import { checkWeeklyReset as settleTerritoryWeek, needsWeeklyReset, supplyPoint, weekEndsAt } from '@/systems/territory';
import { checkDailyReset, checkWeeklyReset, hitNight, repairFence, settleOpenedGame, spendEnergy, stepClock, type ClockEvent, type NightReport } from '@/systems/clock';
import type { Poi } from '@/data/worldMap';
import { doubleRest, useMedicineAtBase } from '@/systems/survival';
import { buyEnergy, energyAdError, settleEnergy, type EnergyHow } from '@/systems/energy';
import { claimCrate, claimExp, crateDoubleLeft, expDoubleLeft, settleCamp, startExp } from '@/systems/camp';
import { claimIdle, idleDoubleLeft, idleSync, startIdle, stopIdle } from '@/systems/idle';
import { applyPurchase } from '@/systems/purchases';
import { useUiStore } from './uiStore';

const TUTORIAL_GOLD = 50;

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
  repairFence: (side?: number) => void;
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
  /** Chế độ Tiêu diệt Zombie: trừ năng lượng (true = được vào) / chốt kết quả trận. */
  raidStart: (loc: RaidKind) => boolean;
  raidSettle: (loc: RaidKind, r: RaidResult) => void;
  /** Đồng bộ máu trong trận Raid lên thanh Header (không ghi save mỗi lần). */
  raidSyncHp: (hp: number) => void;
  /** Tới nơi công trình có Raid: kết thúc chuyến đi (không trận cũ) để vào thẳng màn chuẩn bị. */
  arrivePoi: (poi: Poi) => void;
  attack: () => void;
  useMedicine: () => void;
  flee: () => void;
  proceed: () => void;
  startTrip: (poi: Poi, squad?: string[]) => void;
  upgradeGear: (id: string) => void;
  repairGear: (id: string) => void;
  unequip: (slot: WearSlot | 'main') => void;
  useItem: (id: string) => void;
  build: (id: BuildingId) => void;
  speedUpBuilding: (target: bld.UpgradeTarget) => Promise<void>;
  finishUpgradeGems: (target: bld.UpgradeTarget) => void;
  assignSurvivor: (role: SurvivorRole, delta: 1 | -1) => void;
  scout: (dir: number) => void;
  finishTrip: (poi: Poi) => void;
  walkTo: (x: number, y: number) => void;
  endWalk: () => void;
  callHome: () => void;
  /** Nhà người sống sót / người chơi khác: ghé thăm, nhắn tin, nghỉ ngơi, trao đổi, nhiệm vụ phụ, mời về căn cứ, kết bạn. */
  houseVisit: (h: HouseDef) => void;
  houseSay: (h: HouseDef, text: string) => void;
  houseRest: (h: HouseDef) => void;
  houseTrade: (h: HouseDef) => void;
  houseQuest: (h: HouseDef) => void;
  houseInvite: (h: HouseDef) => void;
  houseFriend: (h: HouseDef) => void;
  dismissReport: () => void;
  retreat: () => void;
  closeRun: () => void;
  watchAd: (placement: AdPlacement) => Promise<void>;
  doubleRest: (restHeal: number) => Promise<boolean>;
  upgradeStruct: (k: 'fence' | 'house') => void;
  buySkin: (id: string, how: 'gold' | 'gems') => void;
  equipSkin: (id: string) => void;
  buyOutfit: (id: string) => void;
  equipOutfit: (id: string) => void;
  selectCharacter: (id: string) => void;
  buyShopItem: (id: string) => void;
  placeShopItem: (id: string, on: boolean) => void;
  buyCosmetic: (id: string) => void;
  equipCosmetic: (id: string) => void;
  buyAllianceItem: (id: string) => void;
  claimQuest: (id: string) => void;
  claimAllQuests: () => void;
  sweep: (kind: RaidKind) => void;
  claimObjective: () => void;
  dismissOnboarding: () => void;
  markPrologueSeen: () => void;
  queueStoryEvent: (id: string) => void;
  resolveStoryEvent: (id: string, choiceId: string) => void;
  /** Kết thúc hướng dẫn: luôn đặt seenTutorial; chỉ hoàn thành lần đầu mới tặng vàng. */
  finishTutorial: (completed: boolean) => void;
  /** Xem lại hướng dẫn từ Bước 1 (từ Cài đặt). */
  replayTutorial: () => void;
  buildMachine: (kind: MachineKind, slot: number) => void;
  openSlot: (slot: number) => void;
  dismantleMachine: (id: string) => void;
  placeStock: (id: string, slot: number) => void;
  upgradeMachine: (id: string) => void;
  refillMachine: (id: string) => void;
  speedUpMachine: (id: string) => Promise<void>;
  /** Cảnh canvas báo tiêu hao đạn/nhiên liệu; đồng thời hoàn tất nâng cấp đã đủ giờ. */
  tickMachines: (usage?: Record<string, number>) => void;
  supplyPoint: (pointId: string, res: ResourceId) => void;
  /** Đồng bộ liên minh hiện tại và chốt tuần nếu đã hết (gọi khi mở bản đồ). */
  syncTerritory: () => Promise<void>;
  /** Hồi năng lượng + cộng thời gian treo theo đồng hồ thật. Gọi mỗi nhịp, khi ẩn/hiện tab và khi mở game. */
  syncTime: () => void;
  startIdle: (poiId: string) => void;
  stopIdle: () => void;
  claimIdle: (double: boolean) => Promise<void>;
  claimCrate: (double: boolean) => Promise<void>;
  startExp: (poiId: string, tier: number, crew: number) => void;
  claimExp: (id: string, double: boolean) => Promise<void>;
  buyEnergy: (how: EnergyHow) => Promise<void>;
  /** Nạp qua lớp thanh toán trừu tượng (bản chính: "Sắp ra mắt"). */
  purchase: (productId: string) => Promise<void>;
  /** Đổi tên (trả phí từ lần 2). true = thành công. */
  rename: (name: string) => boolean;
  setAvatar: (url: string) => void;
  /** Giới tính + kiểu tóc (đồng bộ mọi cảnh qua profile). */
  setBody: (gender: Gender, hairStyle: number) => void;
  resetSave: () => void;
  setSettings: (p: Partial<Settings>) => void;
  /** Nhập save đã sao lưu (đã kiểm tra phiên bản ở UI). */
  importSave: (raw: unknown) => void;
}

interface GameStore {
  game: GameState;
  actions: GameActions;
}

let lastIdleFlush = 0;

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => {
      /** Cập nhật do nhịp đồng hồ/máy móc: không kích hoạt ghi save (mốc thời gian được lưu khi có sự kiện thật hoặc ẩn tab). */
      const setQuiet = (p: Partial<GameStore>): void => { setSaveQuiet(true); try { set(p); } finally { setSaveQuiet(false); } };

      /** Chạy một hàm logic thuần; thành công thì cập nhật state, thất bại thì báo toast lỗi. */
      const apply = (fn: (g: GameState) => Result, sfx?: Sfx): boolean => {
        const r = fn(get().game);
        const ui = useUiStore.getState();
        if (!r.ok) {
          ui.toast(r.error, 'error');
          return false;
        }
        const before = get().game;
        set({ game: track(before, r.state) });
        flushSave(); // sự kiện thật (mua, nâng cấp, nhận thưởng…): ghi ngay
        const lootSum = (g: GameState) => (g.run ? Object.values(g.run.loot).reduce((a, b) => a + (b ?? 0), 0) + g.run.gold : 0);
        if (r.state.gold > before.gold || lootSum(r.state) > lootSum(before)) playSfx(r.state.gold > before.gold ? 'gold' : 'pickup');
        if (r.state.run?.enemy && r.state.run.enemy.defId !== before.run?.enemy?.defId) playSfx('roar');
        if (r.state.world.explored.length > before.world.explored.length) playSfx('fog');
        if (sfx) playSfx(sfx);
        if (r.message) ui.toast(r.message);
        return true;
      };

      /** Như apply, nhưng nếu kết quả có đồ rơi từ rương thì mở hiệu ứng "mở rương". */
      const applyDrops = (fn: (g: GameState) => Result & { drops?: Drop[]; chest?: ChestId }, title: string, sfx?: Sfx): boolean => {
        let out: { drops?: Drop[]; chest?: ChestId } = {};
        const done = apply((g) => { const r = fn(g); if (r.ok) out = r; return r; }, sfx);
        if (done && out.drops && out.drops.length > 0 && (out.chest || out.drops.some((d) => d.kind === 'weapon'))) {
          useUiStore.getState().showReveal({ chest: out.chest ?? null, title, drops: out.drops });
        }
        return done;
      };

      /** Theo dõi nhiệm vụ + cộng KN (kèm thưởng/hiệu ứng khi lên cấp) cho mọi thay đổi state. */
      const track = (before: GameState, after: GameState): GameState => {
        const r = gainXp(before, trackQuests(before, after));
        if (r.levels.length) {
          const lv = r.levels[r.levels.length - 1]!;
          playSfx('levelup');
          useUiStore.getState().showLevelUp(lv, r.levels.length);
        }
        return r.state;
      };

      const handleClockEvents = (events: ClockEvent[], report?: NightReport) => {
        const ui = useUiStore.getState();
        if (events.includes('dusk')) { ui.toast('🚨 Đêm đang đến! Củng cố hàng rào!', 'error'); playSfx('siren'); }
        if (events.includes('nightStart')) playSfx('roar');
        if (events.includes('breach')) { ui.toast('💥 Rào bị phá! Quái cướp lương thực và vàng.', 'error'); playSfx('fenceBreak'); }
        if (events.includes('nightEnd')) playSfx('dawn');
        if (report) {
          setTimeout(() => playSfx('newDay'), 1000);
          ui.showNightReport(report);
          void leaderboardService.submitScore(leaderboardEntryOf(get().game));
        }
      };

      const actions: GameActions = {
        plant: (i, c) => void (apply((g) => plant(g, i, c)) && playSfx('plant')),
        harvest: (i) => void apply((g) => harvest(g, i), 'harvest'),
        buyPlot: () => void apply(buyPlot, 'buy'),
        craft: (id) => void apply((g) => craft(g, id), 'upgrade'),
        healAtBase: () => void apply(useMedicineAtBase, 'pickup'),
        buy: (o) => void applyDrops((g) => buyOffer(g, o), o.name, 'buy'),
        equip: (id) => void apply((g) => equip(g, id), 'equip'),
        sellWeapon: (id) => void apply((g) => sellWeapon(g, id)),
        sellResource: (id, n) => void apply((g) => sellResource(g, id, n)),
        startExpedition: (loc) => void apply((g) => exp.startExpedition(g, loc), 'battle'),
        raidStart: (loc) => apply((g) => startRaid(g, loc), 'battle'),
        raidSettle: (loc, r) => void apply((g) => settleRaid(g, loc, r), r.outcome === 'dead' ? 'lose' : 'win'),
        raidSyncHp: (hp) => { const g = get().game; const v = Math.max(0, Math.min(maxHpOf(g.day), Math.round(hp))); if (v !== g.hp) setQuiet({ game: { ...g, hp: v } }); },
        arrivePoi: (poi) => void apply((g) => wm.arrivePoi(g, poi)),
        attack: () => {
          playSfx(weaponSfx(get().game.equipped));
          apply((g) => exp.attack(g));
        },
        useMedicine: () => void apply((g) => exp.useMedicine(g)),
        flee: () => void apply((g) => exp.flee(g)),
        proceed: () => void apply((g) => exp.proceed(g)),
        upgradeGear: (id) => void apply((g) => upgradeGear(g, id), 'upgrade'),
        repairGear: (id) => void apply((g) => repairGear(g, id), 'repair'),
        unequip: (slot) => void apply((g) => unequip(g, slot)),
        useItem: (id) => void apply((g) => exp.useItem(g, id)),
        build: (id) => void apply((g) => bld.startBuilding(g, id), 'upgrade'),
        speedUpBuilding: async (target) => {
          const err = bld.canSpeedUpBuilding(get().game, target);
          if (err) return useUiStore.getState().toast(err, 'error');
          if (!(await showRewardedAd('speedUp'))) return useUiStore.getState().toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
          void apply((g) => bld.speedUpBuilding(g, target));
        },
        finishUpgradeGems: (target) => void apply((g) => bld.finishUpgradeWithGems(g, target), 'buy'),
        assignSurvivor: (role, delta) => void apply((g) => assignSurvivor(g, role, delta)),
        scout: (dir) => void apply((g) => wm.scout(g, dir), 'depart'),
        startTrip: (poi, squad) => void apply((g) => wm.startTrip(g, poi, Date.now(), squad), 'depart'),
        walkTo: (x, y) => void apply((g) => wm.startWalk(g, x, y), 'depart'),
        endWalk: () => void apply((g) => wm.endWalk(g)),
        callHome: () => void apply((g) => wm.startReturn(g), 'depart'),
        houseVisit: (h) => void apply((g) => hs.visit(g, h)),
        houseSay: (h, text) => void apply((g) => hs.talk(g, h, text), 'select'),
        houseRest: (h) => void apply((g) => hs.rest(g, h), 'pickup'),
        houseTrade: (h) => void apply((g) => hs.trade(g, h), 'buy'),
        houseQuest: (h) => void apply((g) => hs.doQuest(g, h), 'win'),
        houseInvite: (h) => void apply((g) => hs.invite(g, h), 'win'),
        houseFriend: (h) => void apply((g) => hs.friendRequest(g, h), 'select'),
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
          setQuiet({ game: track(before, g) });
          handleClockEvents(r.events, r.report);
          if (r.report || r.events.includes('breach')) flushSave(); // hết đêm / thủng rào = sự kiện thật
          actions.syncTime();
        },
        syncTime: () => {
          const now = Date.now(), g0 = get().game;
          const e = settleEnergy(g0, now);
          const { state } = idleSync(settleCamp(e, now), now);
          if (state !== g0) setQuiet({ game: state });
          // Phần thưởng chờ nhận nằm trong save: thấy là hiện popup (kể cả sau khi tải lại trang).
          if (state.idle?.welcome) useUiStore.getState().setIdlePopup(true);
          // Lưu mốc lastSeen mỗi ~45 giây (không ghi mỗi giây); vào nền/đóng trang đã có flush riêng.
          if (now - lastIdleFlush >= 45_000) { lastIdleFlush = now; flushSave(); }
        },
        startIdle: (id) => void apply((g) => startIdle(g, id)),
        stopIdle: () => void apply(stopIdle),
        claimIdle: async (double) => {
          const ui = useUiStore.getState();
          actions.syncTime();
          if (double) {
            if (idleDoubleLeft(get().game) <= 0) return ui.toast('Hết lượt nhân đôi hôm nay.', 'error');
            if (claimIdle(get().game, false).ok === false) return void apply((g) => claimIdle(g, false));
            if (!(await showRewardedAd('idleDouble'))) return ui.toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
          }
          if (apply((g) => claimIdle(g, double))) { playSfx('gold'); ui.setIdlePopup(false); flushSave(); }
        },
        claimCrate: async (double) => {
          const ui = useUiStore.getState();
          if (double) {
            if (crateDoubleLeft(get().game) <= 0) return ui.toast('Hết lượt nhân đôi hôm nay.', 'error');
            if (claimCrate(get().game, false).ok === false) return void apply((g) => claimCrate(g, false));
            if (!(await showRewardedAd('crateDouble'))) return ui.toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
          }
          if (apply((g) => claimCrate(g, double))) playSfx('gold');
        },
        startExp: (poiId, tier, crew) => void apply((g) => startExp(g, poiId, tier, crew)),
        claimExp: async (id, double) => {
          const ui = useUiStore.getState();
          if (double) {
            if (expDoubleLeft(get().game) <= 0) return ui.toast('Hết lượt nhân đôi hôm nay.', 'error');
            if (claimExp(get().game, id, false).ok === false) return void apply((g) => claimExp(g, id, false));
            if (!(await showRewardedAd('expDouble'))) return ui.toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
          }
          if (apply((g) => claimExp(g, id, double))) playSfx('gold');
        },
        buyEnergy: async (how) => {
          const ui = useUiStore.getState();
          if (how === 'ad') {
            const err = energyAdError(get().game);
            if (err) return ui.toast(err, 'error');
            if (!(await showRewardedAd('energy'))) return ui.toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
          }
          void apply((g) => buyEnergy(g, how), 'energyOk');
        },
        purchase: async (productId) => {
          const ui = useUiStore.getState();
          const r = await paymentService.purchase(productId);
          if (r.status === 'success') return void apply((g) => applyPurchase(g, r));
          if (r.status === 'unavailable') return ui.toast('Thanh toán sắp ra mắt.');
          if (r.status === 'failed') return ui.toast(r.message, 'error');
        },
        openGame: () => {
          actions.checkDays();
          const opened = bld.settleBuildings(get().game);
          if (opened !== get().game) set({ game: opened });
          // Đang treo và vắng mặt đủ lâu: căn cứ không bị tấn công (không tua nốt đêm dở). Không treo: tua đêm như cũ.
          const g0 = get().game, away = g0.idle ? Date.now() - g0.idle.lastSeen : 0;
          if (!(g0.idle && away >= IDLE.popupGapSec * 1000)) {
            const r = settleOpenedGame(get().game);
            if (r.state !== get().game) set({ game: track(get().game, r.state) });
            handleClockEvents(r.events.filter((e) => e === 'nightEnd'), r.report);
          }
          actions.syncTime();
          void actions.syncTerritory();
        },
        checkDays: () => {
          const now = Date.now(), before = get().game;
          const d = checkDailyReset(before, now);
          const w = checkWeeklyReset(d.state, now);
          if (w.state !== before) set({ game: track(before, w.state) });
          if (d.isNew) { flushSave(); playSfx('newDay'); useUiStore.getState().showDaySplash(w.state.day); }
        },
        repairFence: (side) => void apply((g) => repairFence(g, side), 'repair'),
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
          set({ game: track(g, n) });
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
            if (adsLeft(g, 'doubleLoot') <= 0) return ui.toast('Hết lượt xem hôm nay. Quay lại vào ngày mai!', 'error');
            if (!(await showRewardedAd(placement))) return ui.toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
            return void apply(exp.doubleReward);
          }
          if (placement === 'energy') return actions.buyEnergy('ad');
          if (placement === 'doubleRest' || placement === 'speedUp' || placement === 'idleDouble' || placement === 'crateDouble' || placement === 'expDouble') return;
          if (adsLeft(g, placement) <= 0) return ui.toast('Hết lượt xem hôm nay. Quay lại vào ngày mai!', 'error');
          // Kiểm tra điều kiện TRƯỚC khi chiếu quảng cáo, tránh bắt người chơi xem rồi không nhận được gì.
          if (applyAdReward(g, placement).ok === false) return void apply((s) => applyAdReward(s, placement));
          if (!(await showRewardedAd(placement))) return ui.toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
          const before = get().game;
          if (apply((s) => applyAdReward(s, placement)) && placement === 'chest') {
            playSfx('chest');
            // Hiệu ứng mở rương cho Rương Sinh Tồn: lấy món trang bị mới nhận + quà kèm.
            const after = get().game;
            const wid = Object.keys(after.weapons).find((id) => (after.weapons[id] ?? 0) > (before.weapons[id] ?? 0));
            if (wid) {
              const w = getWeapon(wid);
              ui.showReveal({ chest: null, title: 'Rương Sinh Tồn', drops: [
                { kind: 'weapon', id: wid, n: 1, tier: w.tier }, { kind: 'res', id: 'ammo', n: 5 }, { kind: 'res', id: 'medicine', n: 1 }, { kind: 'res', id: 'fragEpic', n: FRAGMENT_DROP.chestEpic },
              ] });
            }
          }
        },

        doubleRest: async (restHeal) => {
          if (adsLeft(get().game, 'doubleRest') <= 0) { useUiStore.getState().toast('Hết lượt xem hôm nay. Quay lại vào ngày mai!', 'error'); return false; }
          if (!(await showRewardedAd('doubleRest'))) {
            useUiStore.getState().toast('Bạn cần xem đủ quảng cáo để nhận thưởng.', 'error');
            return false;
          }
          return apply((s) => doubleRest(s, restHeal));
        },

        upgradeStruct: (k) => void apply((g) => bld.upgradeStruct(g, k), 'upgrade'),
        buySkin: (id, how) => void apply((g) => bld.buySkin(g, id, how), 'buy'),
        equipSkin: (id) => void apply((g) => bld.equipSkin(g, id), 'equip'),
        buyOutfit: (id) => void apply((g) => buyOutfit(g, id), 'buy'),
        equipOutfit: (id) => void apply((g) => equipOutfit(g, id), 'equip'),
        selectCharacter: (id) => void apply((g) => selectCharacter(g, id), 'equip'),
        buyShopItem: (id) => void apply((g) => buyShopItem(g, id), 'buy'),
        placeShopItem: (id, on) => void apply((g) => placeShopItem(g, id, on), 'equip'),
        buyCosmetic: (id) => void apply((g) => buyCosmetic(g, id), 'buy'),
        equipCosmetic: (id) => void apply((g) => equipCosmetic(g, id), 'equip'),
        buyAllianceItem: (id) => void apply((g) => buyAllianceItem(g, id), 'buy'),
        claimQuest: (id) => void (applyDrops((g) => claimQuest(g, id), 'Phần thưởng') && playSfx('gold')),
        claimAllQuests: () => void (applyDrops((g) => claimAllQuests(g), 'Nhận tất cả') && playSfx('gold')),
        sweep: (k) => void apply((g) => sweepRaid(g, k), 'gold'),
        claimObjective: () => void (apply(claimObjective) && playSfx('gold')),
        markPrologueSeen: () => { if (!get().game.seenPrologue) set({ game: { ...get().game, seenPrologue: true } }); },
        queueStoryEvent: (id) => {
          const g = get().game;
          if (g.storyEvents.pending || g.storyEvents.seen.includes(id)) return;
          set({ game: { ...g, storyEvents: { ...g.storyEvents, pending: id } } });
          flushSave();
        },
        resolveStoryEvent: (id, choiceId) => void apply((g) => {
          if (g.storyEvents.pending !== id) return fail('Sự kiện này không còn chờ xử lý.');
          const choice = STORY_CHOICES.find((x) => x.id === choiceId);
          if (!choice) return fail('Lựa chọn không hợp lệ.');
          if (Object.entries(choice.cost).some(([resource, amount]) => g.resources[resource as ResourceId] < (amount ?? 0))) return fail('Không đủ vật phẩm để thực hiện lựa chọn này.');
          const resources = addResources(addResources(g.resources, choice.cost, -1), choice.reward);
          const sideMax = fenceSideMaxOf(g.day, g.fenceLv);
          const fenceSides = choice.fenceRepairPct > 0
            ? g.fenceSides.map((hp) => Math.min(sideMax, hp + sideMax * choice.fenceRepairPct))
            : g.fenceSides;
          const daySeen = id.startsWith('day:') ? Math.max(g.storyEvents.daySeen, Number(id.slice(4)) || 1) : g.storyEvents.daySeen;
          return ok({
            ...g,
            resources,
            gold: g.gold + choice.gold,
            fenceSides,
            storyEvents: { seen: [...new Set([...g.storyEvents.seen, id])], pending: '', daySeen },
          }, `📖 ${choice.label}: ${choice.consequence}`);
        }, 'confirm'),
        finishTutorial: (completed) => {
          const g = get().game;
          if (!g.seenTutorial) {
            const reward = completed && !g.tutorialRewarded;
            set({ game: { ...g, seenTutorial: true, tutorialRewarded: true, gold: g.gold + (reward ? TUTORIAL_GOLD : 0) } });
            if (reward) { useUiStore.getState().toast(`🎁 Hoàn thành hướng dẫn: +${TUTORIAL_GOLD} vàng`); playSfx('gold'); }
          }
          useUiStore.getState().setTutorialOpen(false);
        },
        replayTutorial: () => {
          const g = get().game;
          set({ game: { ...g, seenTutorial: false, tutorialRewarded: g.tutorialRewarded || g.seenTutorial } });
          useUiStore.getState().restartTutorial();
        },
        dismissOnboarding: () => set({ game: { ...get().game, onboarding: { ...get().game.onboarding, dismissed: true } } }),
        buildMachine: (k, slot) => void apply((g) => mach.buildMachine(g, k, slot), 'place'),
        dismantleMachine: (id) => void apply((g) => mach.dismantleMachine(g, id)),
        placeStock: (id, slot) => void apply((g) => mach.placeStock(g, id, slot), 'place'),
        openSlot: (slot) => void apply((g) => mach.openSlot(g, slot), 'place'),
        upgradeMachine: (id) => void apply((g) => mach.startUpgrade(g, id), 'upgrade'),
        refillMachine: (id) => void apply((g) => mach.refill(g, id), 'pickup'),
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
          if (n !== g) setQuiet({ game: n });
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
        rename: (name) => apply((g) => renameProfile(g, name)),
        setBody: (gender, hairStyle) => set({ game: { ...get().game, profile: { ...get().game.profile, gender, hairStyle: Math.min(4, Math.max(0, hairStyle | 0)) } } }),
        setAvatar: (url) => set({ game: { ...get().game, profile: { ...get().game.profile, avatarUrl: url } } }),

        resetSave: () => set({ game: { ...createInitialState(), settings: get().game.settings } }),
        setSettings: (p) => set({ game: { ...get().game, settings: { ...get().game.settings, ...p } } }),
        importSave: (raw) => set({ game: migrateGame(raw as Partial<GameState>) }),
      };

      return { game: createInitialState(), actions };
    },
    {
      name: SAVE_KEY,
      // Phiên bản save chỉ có MỘT nguồn: game.version (migrateGame ghi); persist không giữ số phiên bản riêng.
      storage: saveStorage as PersistStorage<Pick<GameStore, 'game'>>,
      partialize: (s) => ({ game: s.game }),
      // Save cũ → cấu trúc mới: merge() gọi migrateGame. Giữ nguyên key localStorage hiện có.
      merge: (persisted, current) => {
        const p = (persisted as Partial<GameStore> | undefined)?.game;
        return { ...current, game: p ? migrateGame(p) : current.game };
      },
    },
  ),
);

export const useGame = <T,>(selector: (g: GameState) => T): T => useGameStore((s) => selector(s.game));
export const useActions = (): GameActions => useGameStore((s) => s.actions);

setSaveNotifier((msg, kind) => useUiStore.getState().toast(msg, kind));

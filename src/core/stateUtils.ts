import { BALANCE, BUILDING, IDLE, CAMP, DEFAULT_CHARACTER, DEFAULT_SKIN, ENERGY_SHOP, LIMITS, STRUCT, STRUCT_SKIN, fenceMaxOf, fenceSideMaxOf, maxHpOf, levelOfXp } from './balance';
import type { BuildingId, GameState, Gender, Resources, ResourceId, Settings } from './types';
import { DEFAULT_COSMETICS } from '@/data/cosmetics';
import { getCharacter, getOutfit } from '@/data/characters';
import { STARTER_WEAPON_ID } from '@/data/weapons';
import { RESOURCE_IDS } from '@/data/resources';
import { initialTerritory } from '@/systems/territory';
import { WORLD } from '@/data/worldMap';
import { dilate, initialWorld } from '@/systems/worldmap';
import { dayKeyOf, initialCycle, weekKeyOf } from '@/systems/clock';
import type { LeaderboardEntry } from '@/services/remote/types';

/**
 * Lịch sử phiên bản save (localStorage):
 *  1 – bản gốc.
 *  2 – thêm cosmetics, quests, tài nguyên mảnh ghép (fragEpic/fragLegend).
 *  3 – thêm machines (máy móc tự động) và tài nguyên fuel.
 *  4 – thêm world (bản đồ thế giới: sương mù, chuyến đi).
 *  5 – bản đồ 60x60 có khu vực: sương mù/chuyến đi cũ bị reset; thêm poi, contrib, zones.
 *  6 – thêm territory (đóng góp tuần cho điểm chiến lược); save cũ lấy mặc định.
 *  7 – ngày sinh tồn = ngày thật (dayKey/weekKey/adsDate), chu kỳ ngày-đêm (cycle), rào (fenceHp), cây lớn theo giây (plots.grown).
 *      Save cũ: giữ `day` làm điểm bắt đầu, đặt dayKey/weekKey hôm nay, reset trạng thái nhận hôm nay.
 *  8 – thêm onboarding (mục tiêu người mới), stats.plants/trips/nights; ô máy miễn phí mở sẵn.
 *  9 – thêm allianceShop (chợ Liên minh: điểm đã tiêu + lượt mua tuần); save cũ lấy mặc định.
 * 10 – ngày tính theo GAME_TIMEZONE (giờ VN); profile.createdAt (ngày bắt đầu chơi), save cũ lấy mặc định = hôm nay.
 * 11 – thêm survivors (dân sống sót); save cũ lấy mặc định.
 * 12 – trang bị theo dữ liệu (gear: ô mũ/áo/giày/phụ kiện, cấp nâng, độ bền) + công trình căn cứ (buildings); Tháp quan sát cũ → công trình cấp tương ứng.
 * 13 – thêm Treo (idle), xp, energyAt (hồi năng lượng theo đồng hồ thật), energyShop, iap; save cũ lấy mặc định.
 * 14 – rào chia 4 cạnh (fenceSides thay fenceHp): save cũ chia đều máu hiện tại cho 4 cạnh.
 * 15 – fenceLv/houseLv (cấp Tường rào & Nhà ở), ownedSkins/equippedFenceSkin/equippedHouseSkin; save cũ lấy mặc định (cấp 1, skin mặc định).
 * 16 – cấp người chơi (KN từ nhiều nguồn), equippedCharacter/equippedOutfit/ownedOutfits; save cũ lấy mặc định (Người sống sót, không bộ đồ).
 * 17 – questsWeek/achv/shop (nhiệm vụ tuần, thành tựu, giới hạn mua, bảo hiểm rương, thẻ Treo, vé càn quét), stats.crafts, iap.firstBuy; save cũ lấy mặc định.
 * 18 – profile.gender/hairStyle (giới tính + kiểu tóc); equipped có thể rỗng (tay không); save cũ mặc định Nam, tóc 0.
 * 19 – thêm houses (thiện cảm, quyền vào nhà, lịch sử tin nhắn từng ngôi nhà người sống sót); save cũ lấy mặc định {}.
 * 20 – thêm camp (hộp tiếp tế + thám hiểm hẹn giờ); save cũ có sẵn 1 hộp.
 * 21 – mở sẵn 4 ô máy, mỗi cạnh rào một ô (1, 4, 7, 10).
 * 22 – thêm nhật ký sự kiện trại và lựa chọn tình huống; save cũ không phát lại sự kiện đã qua.
 * 23 – nâng cấp công trình/rào/nhà tốn thời gian: queue.endsAt → upgradeEndTime (timestamp), thêm buildings.struct (rào/nhà đang nâng); save cũ: mặc định rỗng.
 * 24 – thêm shopItems (vật phẩm Xây dựng/Trang trí đã mua và đã đặt); save cũ lấy mặc định rỗng.
 * Đổi cấu trúc save: tăng số này và bổ sung bước vào migrateGame().
 * Đây là MỘT nguồn phiên bản duy nhất: chỉ createInitialState/migrateGame ghi `game.version`; lớp lưu trữ đọc lại từ đó.
 */
export const SAVE_VERSION = 24;

export const DEFAULT_SETTINGS: Settings = { quality: 'auto', reduceMotion: false, leftHand: false, btnSize: 'md', autoAim: true, fontSize: 'md', hints: true };

/** 4 ô máy miễn phí mở sẵn: giữa mỗi cạnh rào (trên, phải, dưới, trái). */
export const FREE_SLOTS = [1, 4, 7, 10];

export const emptyGear = (): GameState['gear'] => ({ slots: { helmet: '', armor: '', boots: '', accessory: '', sidearm: '' }, lv: {}, dur: {} });
export const emptyBuildings = (): GameState['buildings'] => ({ levels: {}, queue: null, struct: {} });

export const DEFAULT_FREE_CHEST = { date: '', count: 0, readyAt: 0 };

export const emptyResources = (): Resources =>
  Object.fromEntries(RESOURCE_IDS.map((id) => [id, 0])) as Resources;

export function createInitialState(): GameState {
  const s = BALANCE.start;
  return {
    version: SAVE_VERSION,
    dayKey: '', // '' = chưa khởi tạo: checkDailyReset đặt dayKey hôm nay và chiếu "NGÀY 1"
    weekKey: weekKeyOf(),
    profile: { playerId: crypto.randomUUID(), name: 'Người sống sót', createdAt: Date.now(), avatarUrl: '', renameCount: 0, gender: 'male', hairStyle: 0 },
    day: 1,
    bestDay: 1,
    energy: BALANCE.energyPerDay,
    energyAt: Date.now(),
    energyShop: { date: '', gold: 0, gems: 0, adReadyAt: 0 },
    xp: 0,
    idle: null,
    camp: { crateSince: Date.now() - CAMP.crate.intervalMs, exps: [], gemDate: '', gemToday: 0 },
    iap: { starter: false },
    hp: maxHpOf(1),
    gold: s.gold,
    gems: s.gems,
    resources: { ...emptyResources(), food: s.food, medicine: s.medicine, ammo: s.ammo, scrap: s.scrap, wood: s.wood },
    weapons: { [STARTER_WEAPON_ID]: 1 },
    equipped: STARTER_WEAPON_ID,
    gear: emptyGear(),
    buildings: emptyBuildings(),
    plots: Array.from({ length: BALANCE.plots.initial }, () => ({ cropId: null, plantedDay: 0, grown: 0 })),
    adsToday: {},
    adsDate: dayKeyOf(),
    freeChest: { ...DEFAULT_FREE_CHEST },
    stats: { kills: 0, expeditions: 0, deaths: 0, plants: 0, trips: 0, nights: 0, crafts: 0 },
    raidClears: {},
    shopItems: { owned: [], placed: [] },
    cosmetics: {
      owned: [DEFAULT_COSMETICS.character, DEFAULT_COSMETICS.base, DEFAULT_COSMETICS.frame],
      equipped: { ...DEFAULT_COSMETICS },
    },
    quests: { date: '', progress: {}, claimed: [] },
    questsWeek: { week: '', progress: {}, claimed: [] },
    achv: [],
    shop: { date: '', bought: {}, once: [], pity: {}, idleBoostUntil: 0, sweep: 0, keys: 0 },
    machines: { slots: FREE_SLOTS.length, open: [...FREE_SLOTS], list: [], stock: [] },
    onboarding: { claimed: 0, dismissed: false },
    seenPrologue: false,
    seenTutorial: false,
    tutorialRewarded: false,
    storyEvents: { seen: [], pending: '', daySeen: 1 },
    settings: { ...DEFAULT_SETTINGS },
    allianceShop: { weekKey: weekKeyOf(), spent: 0, bought: {} },
    survivors: { count: BALANCE.survivors.start, workers: 0, guards: 0 },
    fenceSides: Array.from({ length: BALANCE.fence.sides }, () => fenceSideMaxOf(1)),
    fenceLv: 1,
    houseLv: 1,
    ownedSkins: [DEFAULT_SKIN.fence, DEFAULT_SKIN.house],
    equippedFenceSkin: DEFAULT_SKIN.fence,
    equippedHouseSkin: DEFAULT_SKIN.house,
    equippedCharacter: DEFAULT_CHARACTER,
    equippedOutfit: '',
    ownedOutfits: [],
    cycle: initialCycle(),
    world: initialWorld(),
    territory: initialTerritory(),
    houses: {},
    run: null,
  };
}

/**
 * Chuyển save cũ (mọi phiên bản) sang cấu trúc hiện tại: giữ nguyên dữ liệu có sẵn,
 * trường mới/thiếu lấy giá trị mặc định. An toàn khi gọi nhiều lần.
 */
/** Treo: chặn dữ liệu hỏng (mốc tương lai/đồng hồ lùi, banked âm hoặc quá trần, welcome sai kiểu). */
function migrateIdle(i: GameState['idle'] | undefined): GameState['idle'] {
  if (!i || typeof i.poiId !== 'string') return null;
  const now = Date.now(), cap = IDLE.maxCapHours * 3600_000, num = (n: unknown, d: number) => (Number.isFinite(n) ? (n as number) : d);
  const out: NonNullable<GameState['idle']> = {
    poiId: i.poiId, banked: Math.min(cap, Math.max(0, num(i.banked, 0))), lastSeen: Math.min(now, num(i.lastSeen, now)), eff: Math.min(1, Math.max(0, num(i.eff, 1))),
  };
  if (i.welcome && Number.isFinite(i.welcome.awayMs) && i.welcome.awayMs > 0 && out.banked > 0) out.welcome = { awayMs: Math.min(cap, i.welcome.awayMs) };
  return out;
}

export function migrateGame(old: Partial<GameState> | undefined): GameState {
  const d = createInitialState();
  if (!old) return d;
  const owned = new Set([...d.cosmetics.owned, ...(old.cosmetics?.owned ?? [])]);
  const v = old.version ?? 0, today = dayKeyOf();
  // v<7: `day` cũ làm điểm bắt đầu ngày sinh tồn; reset mọi trạng thái "đã nhận hôm nay" theo ngày thật.
  const legacy: Partial<GameState> = v < 7
    ? {
        dayKey: today, weekKey: weekKeyOf(), adsToday: {}, adsDate: today, freeChest: { date: today, count: 0, readyAt: 0 },
        quests: { date: today, progress: {}, claimed: [] },
      }
    : {};
  const merged = {
    ...(deepMerge(d, old) as GameState),
    ...legacy,
    version: SAVE_VERSION,
    seenPrologue: old.seenPrologue ?? true,
    seenTutorial: old.seenTutorial ?? true,
    tutorialRewarded: old.tutorialRewarded ?? old.seenTutorial ?? true,
    storyEvents: {
      seen: Array.isArray(old.storyEvents?.seen)
        ? [...new Set(old.storyEvents.seen.filter((id): id is string => typeof id === 'string'))]
        : [
            ...Object.entries(old.buildings?.levels ?? {}).filter(([, lv]) => Number.isFinite(lv) && (lv ?? 0) > 0).map(([id]) => `building:${id}`),
            ...Object.keys(old.houses ?? {}).map((id) => `neighbor:${id}`),
          ],
      pending: typeof old.storyEvents?.pending === 'string' ? old.storyEvents.pending : '',
      daySeen: Number.isInteger(old.storyEvents?.daySeen) ? Math.max(1, old.storyEvents!.daySeen) : Math.max(1, old.day ?? 1),
    },
    settings: { ...DEFAULT_SETTINGS, ...old.settings },
    profile: {
      ...d.profile, ...old.profile, createdAt: old.profile?.createdAt ?? Date.now(),
      avatarUrl: typeof old.profile?.avatarUrl === 'string' ? old.profile.avatarUrl : '',
      renameCount: Number.isFinite(old.profile?.renameCount) ? Math.max(0, old.profile!.renameCount) : 0,
      gender: (old.profile?.gender === 'female' ? 'female' : 'male') as Gender,
      hairStyle: Number.isInteger(old.profile?.hairStyle) ? Math.min(4, Math.max(0, old.profile!.hairStyle)) : 0,
    },
    energyShop: { ...d.energyShop, ...old.energyShop },
    iap: { ...d.iap, ...old.iap },
    questsWeek: { ...d.questsWeek, ...old.questsWeek },
    achv: Array.isArray(old.achv) ? old.achv.filter((x) => typeof x === 'string') : [],
    shop: { ...d.shop, ...old.shop, keys: Number.isFinite(old.shop?.keys) ? Math.max(0, old.shop!.keys) : 0, bought: { ...old.shop?.bought }, pity: { ...old.shop?.pity }, once: [...(old.shop?.once ?? [])] },
    idle: migrateIdle(old.idle),
    resources: { ...d.resources, ...old.resources }, // tài nguyên mới (mảnh ghép) = 0
    // Save cũ chưa có bộ đếm: suy ra từ dữ liệu sẵn có để người chơi cũ không bị bắt làm lại từ đầu.
    stats: {
      ...d.stats, ...old.stats,
      plants: old.stats?.plants ?? ((old.plots ?? []).some((p) => p.cropId) ? 1 : 0),
      trips: old.stats?.trips ?? (Object.keys(old.world?.poi ?? {}).length > 0 || (old.stats?.expeditions ?? 0) > 0 ? 1 : 0),
      nights: old.stats?.nights ?? ((old.day ?? 1) > 1 ? 1 : 0),
    },
    onboarding: old.onboarding ? { ...d.onboarding, ...old.onboarding } : ((old.machines?.list.length ?? 0) > 0 || (old.day ?? 1) > 3) ? { claimed: 5, dismissed: true } : d.onboarding,
    raidClears: { ...old.raidClears },
    weapons: isObj(old.weapons) ? { ...old.weapons } : d.weapons, // không trộn vũ khí khởi đầu vào save đã bán/đổi
    shopItems: { owned: [...(old.shopItems?.owned ?? [])], placed: [...(old.shopItems?.placed ?? [])] },
    cosmetics: { owned: [...owned], equipped: { ...d.cosmetics.equipped, ...old.cosmetics?.equipped } },
    quests: legacy.quests ?? { ...d.quests, ...old.quests },
    plots: (old.plots ?? d.plots).map((p) => ({ ...p, grown: p.grown ?? (p.cropId && v < 7 ? Math.max(0, (old.day ?? 1) - (p.plantedDay ?? 0)) * BALANCE.cycle.growSecPerDay : 0) })),
    fenceSides: migrateFence(old),
    fenceLv: lvOf(old.fenceLv, STRUCT.fence.maxLevel),
    houseLv: lvOf(old.houseLv, STRUCT.house.maxLevel),
    ownedSkins: [...new Set([...d.ownedSkins, ...(old.ownedSkins ?? []).filter((id) => id in STRUCT_SKIN)])],
    equippedFenceSkin: skinOr(old.equippedFenceSkin, 'fence', old.ownedSkins, d.equippedFenceSkin),
    equippedHouseSkin: skinOr(old.equippedHouseSkin, 'house', old.ownedSkins, d.equippedHouseSkin),
    equippedCharacter: getCharacter(old.equippedCharacter ?? '') ? old.equippedCharacter! : d.equippedCharacter,
    ownedOutfits: [...new Set((old.ownedOutfits ?? []).filter((id) => getOutfit(id)))],
    equippedOutfit: getOutfit(old.equippedOutfit ?? '') && (old.ownedOutfits ?? []).includes(old.equippedOutfit!) ? old.equippedOutfit! : '',
    allianceShop: { ...d.allianceShop, ...old.allianceShop, bought: { ...old.allianceShop?.bought } },
    cycle: { ...d.cycle, ...old.cycle, night: old.cycle?.night?.dirTotal ? old.cycle.night : null }, // đêm đang dở của save cũ: bắt đầu lại theo hướng
    machines: migrateMachines(old.machines),
    survivors: migrateSurvivors(old.survivors, d.survivors),
    gear: { slots: { ...d.gear.slots, ...old.gear?.slots }, lv: { ...old.gear?.lv }, dur: { ...old.gear?.dur } },
    buildings: migrateBuildings(old),
    // Save cũ dùng lưới 36x36 nên chỉ số ô không còn đúng: bắt đầu lại sương mù.
    territory: { ...d.territory, ...old.territory },
    world: migrateWorld(old, d.world),
    houses: migrateHouses(old.houses),
    camp: migrateCamp(old.camp, d.camp),
  };
  return sanitize(merged, d);
}

/** Làm sạch quan hệ nhà: giá trị thiếu lấy mặc định, thiện cảm kẹp 0–100, lịch sử tối đa 60 tin gần nhất. */
export const emptyHouse = (): GameState['houses'][string] => ({ affinity: 0, access: false, visits: 0, log: [], restDay: '', tradeDay: '', gainDay: '', gained: 0, questDone: false, invited: false, friend: false });
function migrateHouses(h: unknown): GameState['houses'] {
  const out: GameState['houses'] = {};
  if (!isObj(h)) return out;
  for (const [id, r] of Object.entries(h)) {
    if (!isObj(r)) continue;
    const d = emptyHouse();
    out[id] = {
      ...d,
      affinity: Number.isFinite(r.affinity) ? Math.min(100, Math.max(0, r.affinity as number)) : 0,
      access: r.access === true, visits: Number.isFinite(r.visits) ? Math.max(0, Math.floor(r.visits as number)) : 0,
      log: (Array.isArray(r.log) ? r.log : []).filter((m): m is GameState['houses'][string]['log'][number] => isObj(m) && (m.from === 'me' || m.from === 'owner') && typeof m.text === 'string').slice(-60),
      restDay: typeof r.restDay === 'string' ? r.restDay : '', tradeDay: typeof r.tradeDay === 'string' ? r.tradeDay : '',
      gainDay: typeof r.gainDay === 'string' ? r.gainDay : '', gained: Number.isFinite(r.gained) ? Math.max(0, r.gained as number) : 0,
      questDone: r.questDone === true, invited: r.invited === true, friend: r.friend === true,
    };
  }
  return out;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/**
 * Trộn sâu `old` lên mặc định `d`: trường lồng bên trong (quests, world…) bị thiếu lấy mặc định; khóa có trong save nhưng
 * không có trong mặc định (bản ghi động như adsToday, raidClears) được giữ; sai kiểu so với mặc định (số ↔ chuỗi…) → dùng mặc định.
 */
function deepMerge(d: unknown, old: unknown): unknown {
  if (old === undefined) return d;
  if (isObj(d)) {
    if (!isObj(old)) return d;
    const out: Record<string, unknown> = { ...d };
    for (const k of Object.keys(old)) out[k] = k in d ? deepMerge(d[k], old[k]) : old[k];
    return out;
  }
  if (Array.isArray(d)) return Array.isArray(old) ? old : d;
  if (d === null) return old;
  return typeof old === typeof d && (typeof d !== 'number' || Number.isFinite(old)) ? old : d;
}

const num = (v: unknown, def: number, max: number): number => (Number.isFinite(v) ? Math.min(max, Math.max(0, v as number)) : def);
/** Kiểm tra/làm sạch số liệu cốt lõi: hữu hạn, không âm, không vượt tối đa hợp lệ. */
function sanitize(g: GameState, d: GameState): GameState {
  return {
    ...g,
    hp: Math.round(num(g.hp, maxHpOf(g.day), maxHpOf(g.day))),
    gold: Math.floor(num(g.gold, d.gold, LIMITS.gold)),
    gems: Math.floor(num(g.gems, d.gems, LIMITS.gems)),
    energy: Math.floor(num(g.energy, d.energy, ENERGY_SHOP.cap)),
  };
}

/** Save cũ: Tháp quan sát (world.tower) trở thành công trình cùng cấp; hàng đợi dở dang giữ nguyên. */
const lvOf = (v: unknown, max: number): number => (Number.isFinite(v) ? Math.min(max, Math.max(1, Math.floor(v as number))) : 1);
const skinOr = (id: string | undefined, kind: 'fence' | 'house', owned: string[] | undefined, def: string): string =>
  id && STRUCT_SKIN[id]?.kind === kind && (owned ?? []).includes(id) ? id : def;

/** Save cũ có `fenceHp` (tổng): chia đều cho 4 cạnh; save mới giữ từng cạnh (kẹp theo máu tối đa). */
function migrateFence(old: Partial<GameState> & { fenceHp?: number }): number[] {
  const n = BALANCE.fence.sides, max = fenceSideMaxOf(old.day ?? 1, old.fenceLv ?? 1);
  const given = old.fenceSides;
  if (Array.isArray(given) && given.length === n) return given.map((h) => Math.min(max, Number.isFinite(h) ? Math.max(0, h) : max));
  const total = Math.min(old.fenceHp ?? fenceMaxOf(old.day ?? 1, old.fenceLv ?? 1), fenceMaxOf(old.day ?? 1, old.fenceLv ?? 1));
  return Array.from({ length: n }, () => total / n);
}

function migrateBuildings(old: Partial<GameState>): GameState['buildings'] {
  const levels = { ...old.buildings?.levels };
  const tower = old.world?.tower ?? 0;
  if (tower > (levels.watchtower ?? 0)) levels.watchtower = tower;
  const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  const job = (j: unknown): { to: number; startedAt: number; upgradeEndTime: number } | null => {
    const o = j as { to?: unknown; startedAt?: unknown; upgradeEndTime?: unknown; endsAt?: unknown } | null | undefined;
    const end = o?.upgradeEndTime ?? o?.endsAt; // save cũ ghi endsAt
    return isObj(o) && num(o.to) && num(o.startedAt) && num(end) ? { to: o.to, startedAt: o.startedAt, upgradeEndTime: end } : null;
  };
  const oq = old.buildings?.queue as unknown as { id?: BuildingId } | null | undefined, qj = job(oq);
  const queue = qj && oq?.id && oq.id in BUILDING ? { id: oq.id, ...qj } : null;
  const struct: GameState['buildings']['struct'] = {};
  for (const k of ['fence', 'house'] as const) { const j = job(old.buildings?.struct?.[k]); if (j) struct[k] = j; }
  return { levels, queue, struct };
}

function migrateCamp(o: Partial<GameState['camp']> | undefined, d: GameState['camp']): GameState['camp'] {
  if (!isObj(o)) return d;
  const exps = (Array.isArray(o.exps) ? o.exps : []).filter((e) => isObj(e) && typeof e.id === 'string' && typeof e.poiId === 'string' && CAMP.exp.tiers[e.tier] && Number.isFinite(e.endsAt) && Number.isFinite(e.startedAt) && isObj(e.reward));
  return { crateSince: Number.isFinite(o.crateSince) ? o.crateSince! : d.crateSince, exps: exps.slice(0, CAMP.exp.maxConcurrent), gemDate: typeof o.gemDate === 'string' ? o.gemDate : '', gemToday: Number.isFinite(o.gemToday) ? Math.max(0, o.gemToday!) : 0 };
}
function migrateSurvivors(o: Partial<GameState['survivors']> | undefined, d: GameState['survivors']): GameState['survivors'] {
  const count = Math.max(0, Math.floor(o?.count ?? d.count));
  const workers = Math.min(count, Math.max(0, Math.floor(o?.workers ?? 0)));
  const guards = Math.min(count - workers, Math.max(0, Math.floor(o?.guards ?? 0)));
  return { count, workers, guards };
}

/** Save cũ chưa có lớp tín hiệu/tháp: suy ra từ vùng đã khám phá. */
function migrateWorld(old: any, d: GameState['world']): GameState['world'] {
  if ((old.version ?? 0) < 5) return d;
  const w = { ...d, ...old.world };
  if (!Array.isArray(old.world?.seen)) w.seen = dilate(w.explored, BALANCE.world.signalExtra);
  w.tower = old.world?.tower ?? 0;
  w.partyPos = old.world?.partyPos ?? { x: WORLD.home.x, y: WORLD.home.y };
  return w;
}

export const toLeaderboardEntry = (g: GameState, now = Date.now()): LeaderboardEntry => ({
  playerId: g.profile.playerId,
  name: g.profile.name,
  bestDay: g.bestDay,
  kills: g.stats.kills,
  updatedAt: now,
  frameId: g.cosmetics.equipped.frame,
  characterId: g.equippedCharacter,
  baseId: g.cosmetics.equipped.base,
  level: levelOfXp(g.xp).level,
  ...(/^https:\/\/\S{1,300}$/.test(g.profile.avatarUrl) ? { avatarUrl: g.profile.avatarUrl } : {}),
});

/** Cộng/trừ tài nguyên (sign = -1 để trừ). Không bao giờ âm. */
export function addResources(res: Resources, delta: Partial<Resources>, sign: 1 | -1 = 1): Resources {
  const out = { ...res };
  for (const id of Object.keys(delta) as ResourceId[]) {
    out[id] = Math.max(0, out[id] + sign * (delta[id] ?? 0));
  }
  return out;
}

export const hasResources = (res: Resources, cost: Partial<Resources>): boolean =>
  (Object.keys(cost) as ResourceId[]).every((id) => res[id] >= (cost[id] ?? 0));

export const addWeapon = (weapons: Record<string, number>, id: string, n = 1): Record<string, number> => ({
  ...weapons,
  [id]: (weapons[id] ?? 0) + n,
});

export const maxHp = (s: GameState): number => maxHpOf(s.day);
export const clampHp = (s: GameState, hp: number): number => Math.max(0, Math.min(maxHp(s), Math.round(hp)));

/** Save cũ chỉ có `slots` (mở theo thứ tự): ô 0..slots-1 coi như đã mở. Ô mới mặc định: để người chơi tự chọn. */
function migrateMachines(m: Partial<GameState['machines']> | undefined): GameState['machines'] {
  const list = m?.list ?? [];
  const open = new Set<number>(m?.open ?? Array.from({ length: m?.slots ?? 0 }, (_, i) => i));
  for (const x of list) open.add(x.slot);
  // Save cũ cũng được mở đủ một ô miễn phí trên mỗi cạnh rào.
  for (const i of FREE_SLOTS) open.add(i);
  for (let i = 0; open.size < BALANCE.machines.slotsInitial && i < BALANCE.machines.slotsMax; i++) open.add(i);
  const arr = [...open].filter((i) => i >= 0 && i < BALANCE.machines.slotsMax).sort((a, b) => a - b);
  return { slots: arr.length, open: arr, list, stock: (m?.stock ?? []).map((x) => ({ ...x, upgrade: null })) };
}

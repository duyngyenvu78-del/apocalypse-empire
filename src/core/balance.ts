import type { BuildingId, GameState, GearSlot, ResourceId, WeaponTier, WeaponType, WearSlot } from './types';

/**
 * Mọi con số cân bằng game nằm ở đây. Muốn chỉnh độ khó/kinh tế chỉ cần sửa file này.
 * Chạy `npm run balance` để in bảng đối chiếu vũ khí ↔ quái theo ngày.
 */
export const BALANCE = {
  start: { gold: 100, gems: 10, food: 12, medicine: 2, ammo: 30, scrap: 8, wood: 5 }, // scrap/wood: đủ đặt Tháp súng đầu tiên
  energyPerDay: 3, // năng lượng khi bắt đầu / khi sang ngày sinh tồn mới (tối thiểu)
  energy: { max: 5, regenSec: 75 }, // tự hồi 1 điểm mỗi regenSec giây THEO ĐỒNG HỒ THẬT (kể cả khi thoát game), tới tối đa max

  /** Chu kỳ ngày-đêm của đồng hồ game (giây). Không liên quan "ngày sinh tồn" (ngày thật). */
  cycle: {
    daySec: 180, // ~3 phút sáng
    nightSec: 120, // ~2 phút đêm
    twilightSec: 18, // nửa độ dài chuyển sáng↔tối
    duskWarnSec: 12, // báo "Đêm đang đến!" trước khi tối
    nightDarkness: 0.72, // độ tối tối đa của lớp phủ ban đêm
    maxTickSec: 1.5, // mỗi lần cập nhật đồng hồ chạy tối đa bấy nhiêu giây (chặn nhảy thời gian)
    growSecPerDay: 90, // 1 "growDays" của cây = bấy nhiêu giây ban ngày
  },

  /** Chiến đấu bên trong công trình (PoiScene). hits = số đòn gốc để hạ; spd = ô/giây; dmg = sát thương lên người chơi. */
  poi: {
    monsters: {
      norm: { hits: 3, spd: 1.75, dmg: 9, size: 1 }, // Walker / Crawler
      fast: { hits: 2, spd: 3.0, dmg: 7, size: 0.85 }, // Runner
      tank: { hits: 7, spd: 1.3, dmg: 14, size: 1.25 }, // Brute
      boss: { hits: 28, spd: 1.55, dmg: 28, size: 1.9 }, // Mutant Boss
      spit: { hits: 3, spd: 1.35, dmg: 8, size: 1.0 }, // Spitter: bắn axit tầm xa
      riot: { hits: 6, spd: 1.45, dmg: 12, size: 1.1 }, // Riot Zombie: giáp chống bạo động
    },
    riotArmor: 0.35, // giảm sát thương nhận vào khi giáp còn nguyên
    riotArmorBreak: 0.5, // dưới tỉ lệ máu này giáp vỡ -> giảm còn một nửa
    crawlerChance: 0.3, // tỉ lệ quái thường là Crawler (bò)
    spitter: { range: 5.6, keep: 3.4, cooldown: 2.4, windup: 0.55, projSpeed: 5.2, dmg: 8, life: 1.6 },
    drum: { hits: 2, radius: 2.4, monsterHits: 5, playerDmg: 20, allyKnock: 6 }, // thùng phuy nổ: sát thương lan
  },

  /** Quái ban ngày: ít, chậm, đánh tốn năng lượng, có thưởng. */
  dayMonsters: {
    limitBase: 2, extraEveryDays: 10, maxExtra: 2,
    speedMult: 0.6,
    respawnSec: 14,
    energyPerEngage: 1, // 1 năng lượng cho mỗi con (lần đánh đầu tiên)
    rewards: [ // weight; gold = amount × rewardScale(day)
      { kind: 'gold', icon: '🪙', amount: 10, weight: 5 },
      { kind: 'food', icon: '🥫', amount: 1, weight: 3 },
      { kind: 'scrap', icon: '🔩', amount: 2, weight: 3 },
      { kind: 'ammo', icon: '🟡', amount: 3, weight: 2 },
      { kind: 'medicine', icon: '💊', amount: 1, weight: 1 },
    ] as const,
  },

  /** Rào căn cứ & đợt tấn công ban đêm (mô phỏng ở đồng hồ game, chạy ở mọi tab). */
  fence: {
    maxBase: 300, maxPerDay: 6,
    dayRegenPerSec: 0.5, // rào tự sửa chậm ban ngày
    repairGoldPerHp: 0.5, // sửa tay bằng vàng
    minAfterBreach: 0.15, // rào bị phá: còn lại % máu tối đa (hỏng nặng)
    sides: 4, // 4 cạnh [trên, phải, dưới, trái]; mỗi cạnh có thanh máu riêng = tổng / sides
  },
  /** Nhân vật chính điều khiển được ở sân căn cứ (đơn vị thế giới, giây). */
  player: {
    speed: 92, // px/giây
    radius: 5, // bán kính va chạm
    interactRange: 34, // tới gần cạnh rào / luống cây trong tầm này thì hiện nút nhanh
    meleeReach: 30, // vũ khí cận chiến đánh tới quái cách tối đa (qua rào)
    workSec: 0.5, // thời gian cúi sửa rào / thu hoạch
  },
  night: {
    waves: 3, // số đợt
    spanPct: 0.7, // các đợt dàn trong % đầu của đêm
    countBase: 4, countPerDay: 0.6, // tổng quái = base + perDay × (ngày − 1), chia cho 4 hướng
    graceDays: 0, // số ngày đầu không bị tấn công đêm
    /** Hướng tấn công: hướng chính đổi mỗi blockDays ngày; hướng phụ xuất hiện dần; các hướng còn lại đông dần. */
    dirs: { blockDays: 5, secondFromDay: 4, secondPerDay: 0.25, spreadFromDay: 6, spreadPerDay: 0.07, forecastSec: 60 },
    hpPerPower: 18, // máu quái 1 hướng / sức máy cần có (≈ máy hạ hết đàn trong ~12 giây)
    maxVisualPerSide: 4, // số quái vẽ tối đa mỗi hướng
    monsterHp: 45, // × hpScale(ngày)
    monsterFenceDps: 3, // sát thương/giây lên rào mỗi con × atkScale(ngày)
    aoeFactor: 2.5, // bẫy gai/phun lửa trúng nhiều con
    breachFoodPct: 0.25, breachGoldPct: 0.15, // thua: mất % lương/vàng
    rewardGoldPerKill: 5, rewardGoldBase: 20, // thưởng nhỏ cuối đêm × rewardScale
    speedMult: 1.3, // quái đêm chạy nhanh hơn một chút
  },
  plots: { initial: 3, max: 6, unlockCost: [250, 600, 1200] },

  /** Người chơi */
  playerBaseHp: 100,
  playerHpPerDay: 3,
  medicineHealPct: 0.4,
  nightRestHealPct: 0.5,
  starvationDamagePct: 0.35,

  /** Kinh tế */
  buyMult: 1.8, // giá mua vật phẩm = value × buyMult
  goldPerAtk: 15, // giá vũ khí ≈ atk × goldPerAtk × hệ số loại × hệ số cấp
  goldPerGem: 20, // quy đổi giá vàng → giá kim cương cho trang bị Sử thi/Huyền thoại (bậc bán bằng kim cương)
  gemPriceMult: 1.2, // MỌI món bán bằng kim cương nhân hệ số này (làm tròn lên) – xem gemPriceOf()
  resourceSellRatio: 0.85, // bán nguyên liệu = 85% giá trị
  sellRatio: 0.4, // bán vũ khí = 40% giá vàng

  /** Chuyến đi */
  fleeChance: 0.55,
  fleeBossChance: 0.25,
  fleeLootKeep: 0.7,
  completeBonus: 1.2,
  deathGoldLossPct: 0.1,
  deathHpPct: 0.25,
  bossEveryDays: 10,

  /** Bản đồ thế giới (chuyến đi từ bản đồ) */
  world: {
    energyCost: 1, // năng lượng cơ bản mỗi chuyến
    farDistance: 16, // cứ mỗi N ô khoảng cách thì +1 năng lượng
    secPerCell: 0.7, // giây đi bộ mỗi ô (nhanh ~2.4× so với 1.7)
    minSec: 3,
    revealHome: 9, // bán kính sương mù mở ban đầu quanh nhà
    revealPoi: 3, // bán kính mở thêm quanh điểm đã đến
    dangerPerDay: 0.08, // độ nguy hiểm tăng 8%/ngày sinh tồn
    threatBase: 7, // sức mạnh quái cơ bản (so với atk vũ khí)
    injuryPct: 0.12, // thua giao tranh mất % máu tối đa × độ nguy hiểm
    weakLootMult: 0.5, // thua quá nửa số trận: lấy được ít đồ
    revealPath: 2, // bán kính mở sương mù dọc đường đi
    revealPerZone: 1, // đi sâu vào khu càng cao thì mở rộng thêm bấy nhiêu ô
    revealPerLevel: 1, // dọn điểm cấp cao: mở thêm bấy nhiêu ô bán kính mỗi cấp trên 1
    signalExtra: 5, // lớp "tín hiệu": thấy điểm dạng "?" trong vòng bấy nhiêu ô ngoài vùng đã khám phá
    towerRadius: 2, // mỗi cấp tháp: +bấy nhiêu ô cho bán kính nhà và tín hiệu
    scoutEnergy: 2, // năng lượng mỗi lần Trinh sát
    scoutStep: 7, // Trinh sát: tâm vùng mở cách rìa đã khám phá bấy nhiêu ô theo hướng chọn
    scoutRadius: 4, // bán kính vùng Trinh sát mở (khám phá đủ)
    stockBase: 2, // số lần khai thác = stockBase + cấp điểm
    respawnBase: 240, // giây hồi điểm cạn = respawnBase + respawnPerLevel × cấp
    respawnPerLevel: 90,
    levelReward: 0.25, // +25% thưởng mỗi cấp điểm
    nestContrib: 5, // điểm đóng góp liên minh khi dọn tổ = nestContrib × cấp khu
    nestGold: 1, // nhân vàng thưởng tổ theo cấp khu
    // Đường đi A*: hệ số thời gian mỗi ô theo địa hình (nước = chặn)
    roadMult: 0.6, // đường nhựa đi nhanh hơn
    ruinMult: 1.15,
    forestMult: 1.4,
    rubbleChance: 0.22, // % ô phế tích bị đổ nát chắn đường (không đi qua được)
  },

  /** Giao diện bản đồ: thao tác, hiệu năng, hiệu ứng. */
  mapFx: {
    zoomMin: 8, zoomMax: 90, zoomStart: 38,
    friction: 0.992, // quán tính kéo (mỗi ms)
    dragPx: 8, // kéo quá ngưỡng này mới tính là kéo
    dblMs: 320, // khoảng thời gian nhấp đúp
    chunk: 12, // ô mỗi cạnh một khối cache địa hình
    chunkPx: 48, // px mỗi ô khi vẽ cache (zoom lớn hơn thì phóng lên)
    fogSpeed: 0.0006, // tốc độ sương/mây trôi
    shadowZoom: 14, // dưới zoom này bỏ bóng/cây đá cho nhẹ
    labelZoom: 22, // dưới zoom này hiện nhãn khu
    monstersPerNest: 3, // đàn quái bóng đen quanh mỗi tổ
    rippleMs: 700,
  },

  /** Dân sống sót: số tối đa tăng theo nâng cấp căn cứ (ô máy đã mở + Tháp quan sát). */
  survivors: {
    start: 2, // số dân ban đầu
    capBase: 2, // sức chứa cơ bản
    slotsPerCap: 2, // mỗi bấy nhiêu ô máy mở thêm (ngoài 3 ô đầu) = +1 chỗ
    capPerTower: 1, // mỗi cấp Tháp quan sát = +1 chỗ
    foodPerNight: 1, // lương thực mỗi người mỗi đêm
    workerFood: 2, // người đi trồng trọt/nhặt đồ mang về mỗi đêm
    workerScrap: 1,
    joinPerNight: 1, // đêm yên ổn (đủ ăn, còn chỗ) có thêm người xin vào
    guardBonus: 0.3, // mỗi lính canh trên một Tháp súng: +30% sát thương tháp đó (1 lính/tháp)
  },
  /** Sức mạnh (BXH): vũ khí + phòng thủ + lính + dân + ngày sinh tồn. */
  power: { perAtk: 10, perDef: 4, perGuard: 25, perSurvivor: 8, perDay: 12, perGearDef: 400 }, // perGearDef: mỗi 100% giảm sát thương từ đồ mặc

  /** Máy móc tự động */
  machines: {
    slotsInitial: 4,
    slotsMax: 12, // 4 cạnh × 3 ô
    sideSlots: 3,
    slotCost: [200, 350, 600, 1000, 1500, 2200, 3000, 4000, 5200], // vàng mở ô thứ 4, 5, ... (3 ô đầu miễn phí)
    maxLevel: 10,
    powerGrowth: 1.28, // sức mạnh/sát thương nhân theo mỗi cấp
    rangeGrowth: 1.04,
    upgradeGoldGrowth: 1.55,
    upgradeSecBase: 30, // giây nâng cấp 1→2
    upgradeSecGrowth: 1.55,
    adCutPct: 0.5, // mỗi lần xem quảng cáo giảm 50% thời gian còn lại
    adCutMinSec: 60,
  },
} as const;

/** Giá kim cương hiển thị/trừ thật = giá gốc × gemPriceMult (làm tròn lên). Mọi món bán bằng 💎 phải đi qua hàm này. */
/** Hiệu năng vẽ: devicePixelRatio tối đa (máy yếu: ≤ weakCores lõi hoặc ≤ weakMemGb GB RAM) dùng chung mọi canvas. */
export const PERF = { dprMax: 2, dprWeak: 1.5, weakCores: 4, weakMemGb: 4 };
/** Lưu game: gom ghi tối đa mỗi saveDebounceMs; báo lỗi lưu không quá một lần mỗi saveWarnGapMs. */
export const SAVE = { saveDebounceMs: 3000, saveWarnGapMs: 30000 };
/** Giới hạn hợp lệ khi kiểm tra save (chống số liệu hỏng/NaN). */
export const LIMITS = { gold: 1e12, gems: 1e9 };

export const gemPriceOf = (base: number): number => Math.ceil(base * BALANCE.gemPriceMult);

/** Sức mạnh một máy theo cấp (dùng cho phòng thủ đêm & sát thương). */
export const machineMult = (level: number): number => BALANCE.machines.powerGrowth ** (level - 1);
/** Số quái của đêm theo ngày sinh tồn (0 trong những ngày đầu). */
export const nightCount = (day: number): number => {
  const n = BALANCE.night;
  return day <= n.graceDays ? 0 : Math.round(n.countBase + n.countPerDay * (day - n.graceDays - 1));
};
/** Cạnh của ô máy: 0 trên, 1 phải, 2 dưới, 3 trái. */
export const slotSide = (slot: number): number => Math.floor(slot / BALANCE.machines.sideSlots);
const hash = (n: number): number => { let x = (n * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; return (x ^ (x >>> 13)) >>> 0; };
/** Số quái mỗi hướng [trên, phải, dưới, trái] của đêm theo ngày (xác định, dùng cho dự báo & mô phỏng). */
export function nightPlan(day: number): number[] {
  const total = nightCount(day), d = BALANCE.night.dirs;
  if (total <= 0) return [0, 0, 0, 0];
  const main = hash(Math.floor((day - 1) / d.blockDays) + 7) % 4;
  const second = (main + 1 + (hash(day + 31) % 3)) % 4;
  const w = [0, 1, 2, 3].map((i) => (i === main ? 1 : i === second ? Math.min(1, Math.max(0, d.secondPerDay * (day - d.secondFromDay + 1))) : Math.min(1, Math.max(0, d.spreadPerDay * (day - d.spreadFromDay + 1)))));
  const sum = w.reduce((a, b) => a + b, 0);
  const raw = w.map((x) => (total * x) / sum), out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  [0, 1, 2, 3].sort((a, b) => (raw[b] - out[b]) - (raw[a] - out[a])).forEach((i) => { if (left-- > 0) out[i]++; });
  return out;
}
/** Sức máy cần có để giữ một hướng có `count` quái. */
export const sideNeed = (day: number, count: number): number => Math.round((count * BALANCE.night.monsterHp * hpScale(day)) / BALANCE.night.hpPerPower);
export const fenceMaxOf = (day: number, lv = 1): number => (BALANCE.fence.maxBase + BALANCE.fence.maxPerDay * (day - 1)) * (1 + STRUCT.fence.hpPerLv * (lv - 1));
/** Máu tối đa của MỘT cạnh rào. */
export const fenceSideMaxOf = (day: number, lv = 1): number => fenceMaxOf(day, lv) / BALANCE.fence.sides;
/** Giáp rào: % sát thương quái gây lên rào bị giảm (theo CẤP rào). */
export const fenceArmorOf = (lv: number): number => STRUCT.fence.armorPerLv * (lv - 1);
/** Nhà ở theo CẤP: sức chứa dân, % hồi máu thêm khi nghỉ đêm, % tốc độ hồi năng lượng khi nghỉ (đã lưu giá trị, chưa có hệ thống nghỉ-hồi-năng-lượng nên chưa áp dụng). */
export const houseCapOf = (lv: number): number => STRUCT.house.capPerLv * (lv - 1);
export const houseHealOf = (lv: number): number => STRUCT.house.healPerLv * (lv - 1);
export const houseEnergyOf = (lv: number): number => STRUCT.house.energyPerLv * (lv - 1);
/** Chi phí nâng Tường rào / Nhà ở lên cấp `to`: vàng = gold × growth^(to-2); vật liệu = res × to. */
/** Thời gian nâng cấp Tường rào / Nhà ở: sec = base × growth^(cấp đích − 2) (cấp 2 = base). */
export const STRUCT_TIME = { fence: { base: 45, growth: 1.6 }, house: { base: 60, growth: 1.6 } };
export const structSec = (k: 'fence' | 'house', to: number): number => Math.round(STRUCT_TIME[k].base * STRUCT_TIME[k].growth ** Math.max(0, to - 2));
/** Rút ngắn nâng cấp công trình / rào / nhà: quảng cáo (giới hạn/ngày = AD_DEFS.speedUp.dailyLimit) hoặc Kim cương. */
export const UPGRADE_SPEEDUP = {
  adCutPct: 0.5, // mỗi quảng cáo giảm 50% thời gian còn lại
  adCutMinSec: 60, // ... nhưng tối thiểu 60 giây
  gemPerMin: 1, // giá gốc 💎 mỗi phút còn lại (qua gemPriceOf)
  gemMin: 1, // giá gốc tối thiểu
};
export const upgradeGemPrice = (leftMs: number): number => gemPriceOf(Math.max(UPGRADE_SPEEDUP.gemMin, Math.ceil((Math.max(0, leftMs) / 60_000) * UPGRADE_SPEEDUP.gemPerMin)));
export const structCost = (k: 'fence' | 'house', to: number): { gold: number; res: Partial<Record<ResourceId, number>>; sec: number } => {
  const d = STRUCT[k];
  return { gold: Math.round(d.gold * d.growth ** (to - 2)), res: Object.fromEntries(Object.entries(d.res).map(([r, v]) => [r, (v ?? 0) * to])) as Partial<Record<ResourceId, number>>, sec: structSec(k, to) };
};
export const upgradeGold = (base: number, level: number): number => Math.round(base * BALANCE.machines.upgradeGoldGrowth ** (level - 1));
export const upgradeSec = (level: number): number => Math.round(BALANCE.machines.upgradeSecBase * BALANCE.machines.upgradeSecGrowth ** (level - 1));

/** Hệ số tăng theo ngày – quái càng về sau càng trâu và đánh đau. */
export const hpScale = (day: number): number => 1 + 0.12 * (day - 1) + 0.002 * (day - 1) ** 2;
export const atkScale = (day: number): number => 1 + 0.06 * (day - 1);
export const rewardScale = (day: number): number => 1 + 0.06 * (day - 1);
export const eliteChance = (day: number): number => Math.min(0.35, 0.05 + 0.01 * day);

export const maxHpOf = (day: number): number => BALANCE.playerBaseHp + BALANCE.playerHpPerDay * (day - 1);
export const foodNeedOf = (day: number): number => 2 + Math.floor((day - 1) / 7);
export const isBossDay = (day: number): boolean => day % BALANCE.bossEveryDays === 0;

/* ============================ PHÂN CẤP TRANG BỊ ============================
 * Khóa (basic…rare) giữ nguyên để không vỡ save cũ; tên hiển thị là cấp độ hiếm:
 *   basic = Thường · intermediate = Hiếm · advanced = Sử thi · rare = Huyền thoại
 * NGUYÊN TẮC KHÔNG PAY-TO-WIN: mọi cấp từ Hiếm trở lên PHẢI có ≥ 1 nguồn miễn phí
 * (bản đồ / rương miễn phí / nhiệm vụ / ghép mảnh). Kim cương chỉ là đường tắt, không có đồ độc quyền.
 * Kiểm tra tự động: validateFreeAccess() trong data/weapons.ts (chạy khi dev và trong `npm run balance`).
 */
export const TIER_ORDER: WeaponTier[] = ['basic', 'intermediate', 'advanced', 'rare', 'mythic'];

export const TIERS: Record<
  WeaponTier,
  {
    label: string;
    color: string;
    atkMult: number; // nhân vào ATK gốc
    gearMult: number; // nhân vào giáp/né/hồi máu/chí mạng của đồ phòng thủ & phụ kiện
    durMult: number; // nhân độ bền
    critBonus: number;
    pricePremium: number; // phụ phí giá theo cấp (phải tăng dần)
    drop: { minDay: number; weight: number }; // rớt từ công trình/bản đồ (weight 0 = không rớt)
    bossDrop: { minDay: number; weight: number }; // rớt thêm từ trùm
    chestWeight: number; // tỉ lệ ở Rương sinh tồn miễn phí
  }
> = {
  basic: { label: 'Thường', color: '#9aa39a', atkMult: 1, gearMult: 1, durMult: 1, critBonus: 0, pricePremium: 1, drop: { minDay: 1, weight: 100 }, bossDrop: { minDay: 1, weight: 0 }, chestWeight: 55 },
  intermediate: { label: 'Hiếm', color: '#4d8fd6', atkMult: 1.9, gearMult: 1.6, durMult: 1.4, critBonus: 0.03, pricePremium: 1.25, drop: { minDay: 5, weight: 35 }, bossDrop: { minDay: 5, weight: 20 }, chestWeight: 32 },
  advanced: { label: 'Sử thi', color: '#b569e0', atkMult: 3.2, gearMult: 2.4, durMult: 2, critBonus: 0.06, pricePremium: 1.6, drop: { minDay: 15, weight: 12 }, bossDrop: { minDay: 15, weight: 40 }, chestWeight: 11 },
  rare: { label: 'Huyền thoại', color: '#e0a526', atkMult: 5.2, gearMult: 3.4, durMult: 2.8, critBonus: 0.1, pricePremium: 2.2, drop: { minDay: 30, weight: 2 }, bossDrop: { minDay: 30, weight: 30 }, chestWeight: 2 },
  mythic: { label: 'Thần thoại', color: '#ef4b5f', atkMult: 8.5, gearMult: 4.6, durMult: 4, critBonus: 0.14, pricePremium: 3, drop: { minDay: 45, weight: 0 }, bossDrop: { minDay: 45, weight: 8 }, chestWeight: 0 },
};

/* ============================ TRANG BỊ THEO DỮ LIỆU ============================
 * 15 mẫu × 5 bậc = 75 món, sinh tự động từ bảng `templates` (data/weapons.ts). Chỉ số bậc 1 (Thường):
 * atk/def/dodge/regen/crit/hiệu ứng nhân theo bậc (TIERS), nâng cấp +perLevel mỗi cấp. Chỉnh cân bằng: sửa bảng này.
 * Id món = `${mẫu}_${bậc}` (giữ id cũ của dao/gậy/kiếm/súng nên save cũ vẫn dùng được).
 */
export interface GearTemplate {
  id: string; slot: GearSlot; name: string; icon: string;
  look: WeaponType; // dạng vẽ/âm thanh cho vũ khí
  price: number; // giá vàng bậc Thường (các bậc sau nhân atkMult × pricePremium)
  atk?: number; speed?: number; range?: number; dur?: number; ammo?: boolean;
  crit?: number; stun?: number; pierce?: number; fire?: number; bleed?: number;
  def?: number; dodge?: number; regen?: number; heal?: number; move?: number;
  /** Súng hạng nặng: mở mua muộn hơn vài cấp, chỉ rơi từ Rương Vũ Khí Hạng Nặng. */
  heavy?: boolean;
}
export const GEAR = {
  tierSuffix: { basic: 'Cũ', intermediate: 'Quân Dụng', advanced: 'Chiến Thuật', rare: 'Huyền Thoại', mythic: 'Thần Thoại' } as Record<WeaponTier, string>,
  slots: {
    melee: { label: 'Cận chiến', icon: '⚔️' }, ranged: { label: 'Tầm xa', icon: '🏹' }, helmet: { label: 'Mũ', icon: '⛑️' },
    armor: { label: 'Áo', icon: '🦺' }, boots: { label: 'Giày', icon: '🥾' }, accessory: { label: 'Phụ kiện', icon: '💍' }, sidearm: { label: 'Vũ khí phụ', icon: '🔪' }, consumable: { label: 'Tiêu hao', icon: '🧪' },
  } as Record<GearSlot, { label: string; icon: string }>,
  templates: [
    { id: 'knife', slot: 'melee', name: 'Dao', icon: '🔪', look: 'knife', price: 120, atk: 8, speed: 1.3, range: 1, dur: 70, crit: 0.25 },
    { id: 'club', slot: 'melee', name: 'Gậy', icon: '🏏', look: 'club', price: 150, atk: 10, speed: 0.9, range: 1, dur: 90, crit: 0.08, stun: 0.15 },
    { id: 'sword', slot: 'melee', name: 'Kiếm', icon: '🗡️', look: 'sword', price: 225, atk: 13, speed: 1, range: 1, dur: 80, crit: 0.12, pierce: 0.1 },
    { id: 'axe', slot: 'melee', name: 'Rìu', icon: '🪓', look: 'sword', price: 260, atk: 15, speed: 0.8, range: 1, dur: 75, crit: 0.08, bleed: 0.25 },
    { id: 'spear', slot: 'melee', name: 'Giáo', icon: '🔱', look: 'sword', price: 190, atk: 12, speed: 0.95, range: 2, dur: 75, crit: 0.1, pierce: 0.2 },
    { id: 'gun', slot: 'ranged', name: 'Súng', icon: '🔫', look: 'gun', price: 300, atk: 18, speed: 1, range: 4, dur: 60, crit: 0.1, pierce: 0.4, ammo: true },
    { id: 'bow', slot: 'ranged', name: 'Cung', icon: '🏹', look: 'gun', price: 250, atk: 12, speed: 1.2, range: 5, dur: 50, crit: 0.15, bleed: 0.2 },
    { id: 'crossbow', slot: 'ranged', name: 'Nỏ Liên Châu', icon: '🎯', look: 'gun', price: 270, atk: 14, speed: 1.1, range: 5, dur: 55, crit: 0.12, pierce: 0.25, stun: 0.05 },
    { id: 'flare', slot: 'ranged', name: 'Súng Hiệu Lửa', icon: '🎇', look: 'gun', price: 280, atk: 11, speed: 0.9, range: 4, dur: 55, fire: 0.3, ammo: true },
    { id: 'ar', slot: 'ranged', name: 'Súng Trường AR', icon: '🔫', look: 'gun', price: 520, atk: 22, speed: 1.5, range: 4, dur: 70, crit: 0.1, pierce: 0.3, ammo: true, heavy: true },
    { id: 'sniper', slot: 'ranged', name: 'Súng Bắn Tỉa', icon: '🎯', look: 'gun', price: 700, atk: 38, speed: 0.7, range: 6, dur: 55, crit: 0.35, pierce: 0.55, ammo: true, heavy: true },
    { id: 'hmg', slot: 'ranged', name: 'Súng Máy Hạng Nặng', icon: '🔫', look: 'gun', price: 780, atk: 26, speed: 1.8, range: 4, dur: 90, crit: 0.05, pierce: 0.45, ammo: true, heavy: true },
    { id: 'rpg', slot: 'ranged', name: 'Súng Phóng Lựu RPG', icon: '🚀', look: 'gun', price: 850, atk: 44, speed: 0.6, range: 5, dur: 50, fire: 0.35, stun: 0.2, ammo: true, heavy: true },
    { id: 'plasma', slot: 'ranged', name: 'Súng Plasma', icon: '⚡', look: 'gun', price: 900, atk: 32, speed: 1.2, range: 5, dur: 65, crit: 0.15, pierce: 0.65, fire: 0.2, ammo: true, heavy: true },
    { id: 'helm', slot: 'helmet', name: 'Mũ Bảo Hộ', icon: '⛑️', look: 'knife', price: 90, def: 0.03, dur: 80 },
    { id: 'visor', slot: 'helmet', name: 'Mũ Trinh Sát', icon: '🧢', look: 'knife', price: 110, def: 0.01, crit: 0.03, dodge: 0.015, dur: 70 },
    { id: 'vest', slot: 'armor', name: 'Áo Giáp Nhẹ', icon: '🦺', look: 'knife', price: 130, def: 0.04, dodge: 0.01, dur: 80 },
    { id: 'jacket', slot: 'armor', name: 'Áo Khoác Chống Cắn', icon: '🧥', look: 'knife', price: 150, def: 0.03, dodge: 0.02, regen: 0.005, dur: 85 },
    { id: 'plate', slot: 'armor', name: 'Giáp Tấm', icon: '🛡️', look: 'knife', price: 200, def: 0.07, dur: 110 },
    { id: 'boots', slot: 'boots', name: 'Giày Chiến', icon: '🥾', look: 'knife', price: 100, def: 0.01, dodge: 0.03, move: 0.03, dur: 90 },
    { id: 'runner', slot: 'boots', name: 'Giày Chạy Nhanh', icon: '👟', look: 'knife', price: 120, dodge: 0.015, move: 0.08, dur: 70 },
    { id: 'ring', slot: 'accessory', name: 'Nhẫn Sát Thủ', icon: '💍', look: 'knife', price: 160, crit: 0.04, dur: 120 },
    { id: 'bracer', slot: 'accessory', name: 'Găng Tay Chiến Thuật', icon: '🧤', look: 'knife', price: 140, def: 0.02, crit: 0.02, dur: 110 },
    { id: 'amulet', slot: 'accessory', name: 'Bùa Sinh Tồn', icon: '📿', look: 'knife', price: 160, regen: 0.02, dur: 120 },
    { id: 'machete', slot: 'sidearm', name: 'Dao Rựa', icon: '🔪', look: 'knife', price: 110, atk: 7, crit: 0.08, bleed: 0.1, dur: 70 },
    { id: 'pistol', slot: 'sidearm', name: 'Súng Lục', icon: '🔫', look: 'gun', price: 150, atk: 9, crit: 0.06, dur: 60 },
    { id: 'hatchet', slot: 'sidearm', name: 'Rìu Nhỏ', icon: '🪓', look: 'knife', price: 130, atk: 8, crit: 0.05, stun: 0.06, dur: 80 },
    { id: 'bandage', slot: 'consumable', name: 'Băng Gạc', icon: '🩹', look: 'knife', price: 25, heal: 0.2 },
    { id: 'molotov', slot: 'consumable', name: 'Bom Xăng', icon: '🍾', look: 'knife', price: 40, atk: 14, fire: 1 },
    { id: 'grenade', slot: 'consumable', name: 'Lựu Đạn Nổ', icon: '💣', look: 'knife', price: 60, atk: 26, fire: 0 },
  ] as GearTemplate[],
  /** Tỉ lệ thành phần nguyên liệu chế tạo theo ô. */
  comp: {
    melee: { scrap: 0.6, wood: 0.15, cloth: 0.25 }, ranged: { scrap: 0.7, wood: 0.15, cloth: 0.15 }, helmet: { scrap: 0.6, cloth: 0.4 }, sidearm: { scrap: 0.7, wood: 0.1, cloth: 0.2 },
    armor: { cloth: 0.5, scrap: 0.5 }, boots: { cloth: 0.6, scrap: 0.4 }, accessory: { scrap: 0.6, cloth: 0.4 }, consumable: { cloth: 0.6, chemical: 0.4 },
  } as Record<GearSlot, Partial<Record<ResourceId, number>>>,
  craftRatio: 0.6, // tổng giá nguyên liệu ≈ 60% giá vàng
  chemicalShare: [0, 0.15, 0.3], // tỉ lệ hóa chất theo bậc (bậc cao hơn: chỉ ghép mảnh)
  /** CỬA HÀNG: giá vàng bậc k = giá mẫu × shopPriceMult^k (bậc Thường k=0). Kim cương = giá vàng ÷ goldPerGem. Công thức chế tạo KHÔNG dùng hệ số này. */
  shopPriceMult: 3,
  /** Cấp người chơi tối thiểu để MUA trang bị ở cửa hàng theo bậc (nhặt/chế tạo miễn phí không bị khóa cấp). */
  shopMinLevel: { basic: 1, intermediate: 3, advanced: 8, rare: 15, mythic: 22 } as Record<WeaponTier, number>,
  /** Bậc bán bằng Vàng; các bậc cao hơn bán bằng Kim cương (đường tắt). */
  shopGoldTiers: ['basic', 'intermediate'] as WeaponTier[],
  effectPerTier: 0.04, // chỉ số hiệu ứng (choáng/cháy/chảy máu/xuyên giáp) tăng mỗi bậc
  /** Đồ phòng thủ: tổng giảm sát thương tối đa; né tối đa. */
  defCap: 0.6, dodgeCap: 0.5, critCap: 0.8, moveCap: 0.4,
  sidearmAtk: 0.4, // vũ khí phụ cộng thêm % ATK của chính nó vào đòn đánh
  brokenMult: 0.3, // vũ khí hỏng (độ bền 0) chỉ còn % sát thương, mất hiệu ứng; đồ mặc hỏng mất tác dụng
  /** Nâng cấp: +perLevel% chỉ số mạnh (atk/giáp/hồi) mỗi cấp. Chi phí bước L→L+1 (L từ 0): scrap = scrap×(bậc+1)×(L+1); hóa chất từ cấp chemFrom; mảnh bậc Sử thi trở lên. */
  upgrade: { max: 5, perLevel: 0.12, scrap: 6, chemical: 2, chemFrom: 2, fragPerLevel: { basic: 0, intermediate: 0, advanced: 1, rare: 1, mythic: 1 } as Record<WeaponTier, number>, baseCap: 2 },
  repair: { scrapPerDur: 0.1, perTier: 1 }, // sửa: scrap = thiếu × scrapPerDur × (bậc+1)
  wear: { weapon: 1, armorPerHit: 1 }, // độ bền mất mỗi đòn đánh / mỗi lần bị đánh trúng (mỗi món mặc)
  dot: { fire: { pct: 0.3, turns: 3 }, bleed: { pct: 0.18, turns: 4 } }, // sát thương mỗi lượt = pct × atk vũ khí
  rangeSkip: 0.08, rangeSkipCap: 0.35, // mỗi điểm tầm trên 1: +8% quái mất lượt (tối đa 35%)
  speedExtra: { perSpeed: 0.5, cap: 0.5, mult: 0.6 }, // tốc độ > 1: tỉ lệ đánh thêm một đòn (60% sát thương)
  /** Cần Xưởng vũ khí cấp ≥ để chế tạo/ghép bậc này. */
  armoryTier: { basic: 0, intermediate: 1, advanced: 2, rare: 3, mythic: 4 } as Record<WeaponTier, number>,
  /** Bộ trang bị: mặc đủ 2/3 món cùng bộ (khác ô) để nhận thưởng. */
  sets: {
    hunter: { name: 'Thợ Săn', pieces: ['bow', 'vest', 'boots'], two: { crit: 0.06, dodge: 0.04 }, three: { atkPct: 0.2, bleed: 0.15 } },
    bruiser: { name: 'Chiến Binh', pieces: ['axe', 'plate', 'helm'], two: { def: 0.06 }, three: { atkPct: 0.2, stun: 0.15 } },
    shadow: { name: 'Bóng Đêm', pieces: ['knife', 'ring'], two: { crit: 0.1, dodge: 0.05 }, three: {} },
    pyro: { name: 'Hỏa Thần', pieces: ['flare', 'amulet'], two: { fire: 0.15, regen: 0.02 }, three: {} },
  } as Record<string, { name: string; pieces: string[]; two: SetBonus; three: SetBonus }>,
} as const;
export interface SetBonus { atkPct?: number; crit?: number; dodge?: number; def?: number; regen?: number; fire?: number; bleed?: number; stun?: number }
export const WEAR_SLOTS: WearSlot[] = ['helmet', 'armor', 'boots', 'accessory', 'sidearm'];

/* ============================ CÔNG TRÌNH CĂN CỨ ============================
 * 10 công trình, mỗi loại một ô cố định trên căn cứ (spot 0-4 cột trái, 5-9 cột phải), mở dần theo ngày sinh tồn.
 * Chi phí lên cấp L: vàng = gold × growth^(L-1); vật liệu = res × L; thời gian = sec × secGrowth^(L-1). Hàng đợi 1 việc.
 * `per` = hiệu ứng mỗi cấp (xem fx). Xem systems/buildings.ts.
 */
export interface BuildingDef {
  id: BuildingId; name: string; icon: string; color: string; spot: number; unlockDay: number; maxLevel: number;
  gold: number; growth: number; res: Partial<Record<ResourceId, number>>; sec: number; per: number;
  desc: string; fx: (lv: number) => string;
}
const pc = (x: number): string => `${Math.round(x * 100)}%`;
export const BUILDINGS: BuildingDef[] = [
  { id: 'storage', name: 'Kho', icon: '📦', color: '#8b6b3e', spot: 0, unlockDay: 1, maxLevel: 5, gold: 60, growth: 1.8, res: { wood: 4 }, sec: 20, per: 0.12, desc: 'Cất giữ đồ: quái cướp ít hơn khi rào bị phá.', fx: (l) => `Mất vàng/lương khi bị phá rào −${pc(0.12 * l)}` },
  { id: 'housing', name: 'Nhà ở', icon: '🏠', color: '#a0705a', spot: 1, unlockDay: 1, maxLevel: 5, gold: 90, growth: 1.8, res: { wood: 6, scrap: 4 }, sec: 30, per: 2, desc: 'Chỗ ở cho người sống sót.', fx: (l) => `Sức chứa dân +${2 * l}` },
  { id: 'armory', name: 'Xưởng vũ khí', icon: '⚒️', color: '#6b6f78', spot: 2, unlockDay: 2, maxLevel: 5, gold: 120, growth: 1.8, res: { scrap: 10, wood: 4 }, sec: 40, per: 0.08, desc: 'Mở chế tạo bậc cao, giảm giá chế tạo, nâng đồ cao hơn.', fx: (l) => `Chế tạo tới bậc ${['Thường', 'Hiếm', 'Sử thi', 'Huyền thoại', 'Thần thoại'][Math.min(4, l)]} · giá −${pc(0.08 * l)} · nâng đồ tối đa +${Math.min(5, GEAR.upgrade.baseCap + l)}` },
  { id: 'kitchen', name: 'Bếp', icon: '🍳', color: '#c0703a', spot: 3, unlockDay: 3, maxLevel: 5, gold: 100, growth: 1.8, res: { scrap: 6, wood: 6 }, sec: 40, per: 2, desc: 'Nấu ăn mỗi đêm.', fx: (l) => `+${2 * l} 🥫 mỗi đêm` },
  { id: 'clinic', name: 'Trạm y tế', icon: '🏥', color: '#4aa86a', spot: 4, unlockDay: 4, maxLevel: 5, gold: 160, growth: 1.8, res: { cloth: 6, chemical: 2 }, sec: 50, per: 0.1, desc: 'Hồi máu khi nghỉ đêm và tạo thuốc.', fx: (l) => `Hồi nghỉ đêm +${pc(0.1 * l)} · +${Math.ceil(l / 3)} 💊 mỗi đêm` },
  { id: 'watchtower', name: 'Tháp quan sát', icon: '🗼', color: '#5b7bb5', spot: 5, unlockDay: 3, maxLevel: 3, gold: 120, growth: 2.6, res: { scrap: 4, wood: 4 }, sec: 45, per: 1, desc: 'Mở sương mù bản đồ, thêm chỗ ở.', fx: (l) => `Nhìn xa +${l * BALANCE.world.towerRadius} ô · dân +${l}` },
  { id: 'generator', name: 'Máy phát điện', icon: '⚡', color: '#d4b82b', spot: 6, unlockDay: 6, maxLevel: 5, gold: 200, growth: 1.8, res: { scrap: 10, chemical: 3 }, sec: 60, per: 1, desc: 'Cấp điện cho bẫy gai mà không tốn nhiên liệu.', fx: (l) => `Cấp điện thêm ${l} máy` },
  { id: 'purifier', name: 'Lọc nước', icon: '💧', color: '#3f9fd0', spot: 7, unlockDay: 8, maxLevel: 5, gold: 220, growth: 1.8, res: { scrap: 8, chemical: 4 }, sec: 60, per: 0.2, desc: 'Nước sạch giảm thiệt hại khi đói.', fx: (l) => `Mất máu khi đói −${pc(0.2 * l)}` },
  { id: 'greenhouse', name: 'Nhà kính', icon: '🌿', color: '#5fa55a', spot: 8, unlockDay: 10, maxLevel: 5, gold: 260, growth: 1.8, res: { wood: 10, cloth: 6 }, sec: 70, per: 0.2, desc: 'Cây trồng lớn nhanh hơn.', fx: (l) => `Cây lớn nhanh +${pc(0.2 * l)}` },
  { id: 'radio', name: 'Trạm liên lạc', icon: '📡', color: '#a05bd0', spot: 9, unlockDay: 12, maxLevel: 5, gold: 320, growth: 1.8, res: { scrap: 12, chemical: 4 }, sec: 80, per: 0.06, desc: 'Liên lạc với người sống sót và đội thám hiểm.', fx: (l) => `Đi bản đồ nhanh hơn ${pc(0.06 * l)}${l >= 3 ? ` · +${Math.floor(l / 3)} dân xin vào mỗi đêm` : ''}` },
];
export const BUILDING: Record<BuildingId, BuildingDef> = Object.fromEntries(BUILDINGS.map((b) => [b.id, b])) as Record<BuildingId, BuildingDef>;
export const BUILD_TIME_GROWTH = 1.7;
export const bLv = (g: Pick<GameState, 'buildings'>, id: BuildingId): number => g.buildings?.levels[id] ?? 0;
export const buildingCost = (b: BuildingDef, to: number): { gold: number; res: Partial<Record<ResourceId, number>>; sec: number } => ({
  gold: Math.round(b.gold * b.growth ** (to - 1)),
  res: Object.fromEntries(Object.entries(b.res).map(([k, v]) => [k, (v ?? 0) * to])) as Partial<Record<ResourceId, number>>,
  sec: Math.round(b.sec * BUILD_TIME_GROWTH ** (to - 1)),
});

/** Mảnh ghép: gom đủ mảnh thì ghép thành vũ khí cấp đó (chọn loại tùy ý). */
export const FRAGMENTS: Partial<Record<WeaponTier, { resource: ResourceId; assembleCost: number; gemPrice: number; gemBundle: number }>> = {
  advanced: { resource: 'fragEpic', assembleCost: 10, gemPrice: 3, gemBundle: 1 },
  rare: { resource: 'fragLegend', assembleCost: 20, gemPrice: 4, gemBundle: 1 },
  mythic: { resource: 'fragMythic', assembleCost: 40, gemPrice: 12, gemBundle: 1 },
};
/** Mảnh rớt khi đi bản đồ: xác suất mỗi phòng & số mảnh. Cấp nào rớt từ ngày TIERS[cấp].drop.minDay. */
export const FRAGMENT_DROP = {
  chance: { normal: 0.1, elite: 0.3, boss: 0.8 },
  amount: { normal: 1, elite: 2, boss: 3 },
  legendMult: 0.5, // mảnh Huyền thoại hiếm bằng nửa
  mythicMult: 0.25, // mảnh Thần thoại (từ ngày mở bậc, chủ yếu từ trùm)
  chestEpic: 1, // mỗi Rương miễn phí tặng thêm mảnh Sử thi
};

/* ============================ RƯƠNG (thưởng nhiệm vụ & cửa hàng) ============================ */
export type ChestId = 'daily' | 'epic' | 'legend' | 'supply' | 'heavy' | 'mythic';
export interface ChestDef {
  id: ChestId; name: string; icon: string; color: string;
  /** Trọng số rớt bậc trang bị (chỉ bậc có mặt trong bảng mới rớt). */
  tiers: Partial<Record<WeaponTier, number>>;
  /** Bảo hiểm: sau `every` lần mở liên tiếp không ra bậc ≥ `tier` thì lần thứ `every` chắc chắn ra bậc đó trở lên. */
  guarantee?: { tier: WeaponTier; every: number };
  /** Quà kèm theo mỗi lần mở. */
  bonus: { gold?: number; resources: Partial<Record<ResourceId, number>> };
  /** Chỉ rớt súng hạng nặng (GearTemplate.heavy). */
  heavyOnly?: boolean;
}
export const CHESTS: Record<ChestId, ChestDef> = {
  daily: { id: 'daily', name: 'Rương Tiếp Tế', icon: '📦', color: '#9aa39a', tiers: { basic: 50, intermediate: 35, advanced: 13, rare: 2 }, bonus: { gold: 120, resources: { ammo: 8, medicine: 1 } } },
  epic: { id: 'epic', name: 'Rương Sử Thi', icon: '🎁', color: '#b569e0', tiers: { intermediate: 30, advanced: 55, rare: 14, mythic: 1 }, guarantee: { tier: 'rare', every: 10 }, bonus: { resources: { fragEpic: 3, ammo: 12, medicine: 2 } } },
  legend: { id: 'legend', name: 'Rương Huyền Thoại', icon: '👑', color: '#e0a526', tiers: { advanced: 35, rare: 55, mythic: 10 }, guarantee: { tier: 'mythic', every: 8 }, bonus: { resources: { fragLegend: 3, fragEpic: 4, medicine: 3 } } },
  supply: { id: 'supply', name: 'Rương Quân Nhu', icon: '🧰', color: '#4aa8ff', tiers: { basic: 25, intermediate: 45, advanced: 26, rare: 4 }, guarantee: { tier: 'advanced', every: 6 }, bonus: { gold: 200, resources: { ammo: 15, medicine: 2, scrap: 10 } } },
  heavy: { id: 'heavy', name: 'Rương Vũ Khí Hạng Nặng', icon: '💥', color: '#ff7a3a', tiers: { intermediate: 20, advanced: 45, rare: 30, mythic: 5 }, guarantee: { tier: 'rare', every: 8 }, heavyOnly: true, bonus: { resources: { ammo: 30, scrap: 15, fragEpic: 2 } } },
  mythic: { id: 'mythic', name: 'Rương Thần Thoại', icon: '🔱', color: '#ef4b5f', tiers: { advanced: 15, rare: 62, mythic: 23 }, guarantee: { tier: 'mythic', every: 10 }, bonus: { resources: { fragMythic: 2, fragLegend: 4, medicine: 4 } } },
};

/* ============================ NHIỆM VỤ: NGÀY / TUẦN / THÀNH TỰU ============================ */
/** Chỉ số tăng dần theo thời gian (suy ra từ chênh lệch state): dùng cho nhiệm vụ ngày & tuần. */
export type QuestMetric = 'kills' | 'expeditions' | 'harvest' | 'days' | 'raids' | 'upgrades' | 'spend' | 'crafts' | 'nights';
export interface QuestReward { gold?: number; gems?: number; resources?: Partial<Record<ResourceId, number>>; chest?: ChestId }
export interface QuestDef {
  id: string;
  title: string;
  icon: string;
  metric: QuestMetric;
  target: number;
  reward: QuestReward;
}
/** Nhiệm vụ NGÀY (làm mới 0h). Giữ tên QUESTS vì shop/audit dùng. */
export const QUESTS: QuestDef[] = [
  { id: 'q_kills', title: 'Hạ gục 20 zombie', icon: '🧟', metric: 'kills', target: 20, reward: { gold: 120 } },
  { id: 'q_expeditions', title: 'Hoàn thành 2 chuyến đi', icon: '🗺️', metric: 'expeditions', target: 2, reward: { gold: 80, resources: { fragEpic: 2 } } },
  { id: 'q_raids', title: 'Hạ Trùm công trình 1 lần', icon: '💀', metric: 'raids', target: 1, reward: { gold: 200, resources: { fragLegend: 1 } } },
  { id: 'q_upgrade', title: 'Nâng cấp nhà / rào / công trình 1 lần', icon: '🏠', metric: 'upgrades', target: 1, reward: { gold: 100, resources: { wood: 6, scrap: 6 } } },
  { id: 'q_harvest', title: 'Thu hoạch 3 ô đất', icon: '🌾', metric: 'harvest', target: 3, reward: { gems: 2 } },
  { id: 'q_spend', title: 'Tiêu 600 Vàng', icon: '🪙', metric: 'spend', target: 600, reward: { resources: { medicine: 2, ammo: 10 } } },
  { id: 'q_craft', title: 'Chế tạo 2 vật phẩm', icon: '🛠️', metric: 'crafts', target: 2, reward: { gold: 100, resources: { cloth: 4 } } },
  { id: 'q_survive', title: 'Sống sót thêm 1 ngày', icon: '🌙', metric: 'days', target: 1, reward: { resources: { fragLegend: 1, medicine: 1 } } },
];
/** Mốc rương thưởng ngày: số nhiệm vụ ngày đã HOÀN THÀNH để mở. */
export const DAILY_MILESTONES: { at: number; icon: string; reward: QuestReward }[] = [
  { at: 2, icon: '🪙', reward: { gold: 200 } },
  { at: 4, icon: '💎', reward: { gems: 3, resources: { medicine: 2 } } },
  { at: 6, icon: '📦', reward: { chest: 'daily' } },
  { at: 8, icon: '🎁', reward: { gems: 5, chest: 'daily' } },
];
/** Mốc rương thưởng tuần: số nhiệm vụ tuần đã HOÀN THÀNH để mở. */
export const WEEKLY_MILESTONES: { at: number; icon: string; reward: QuestReward }[] = [
  { at: 2, icon: '🪙', reward: { gold: 500 } },
  { at: 4, icon: '💎', reward: { gems: 8, resources: { medicine: 4 } } },
  { at: 6, icon: '📦', reward: { chest: 'epic' } },
  { at: 8, icon: '🎁', reward: { gems: 15, chest: 'epic' } },
];
/** Nhiệm vụ TUẦN (làm mới thứ Hai): mốc lớn, thưởng Kim cương & Rương. */
export const WEEKLY_QUESTS: QuestDef[] = [
  { id: 'w_kills', title: 'Hạ gục 250 zombie', icon: '🧟', metric: 'kills', target: 250, reward: { gems: 6, chest: 'daily' } },
  { id: 'w_expeditions', title: 'Hoàn thành 12 chuyến đi', icon: '🗺️', metric: 'expeditions', target: 12, reward: { gems: 8, resources: { fragEpic: 6 } } },
  { id: 'w_raids', title: 'Hạ Trùm công trình 6 lần', icon: '💀', metric: 'raids', target: 6, reward: { gems: 10, chest: 'epic' } },
  { id: 'w_upgrades', title: 'Nâng cấp căn cứ 8 lần', icon: '🏗️', metric: 'upgrades', target: 8, reward: { gems: 6, chest: 'daily' } },
  { id: 'w_harvest', title: 'Thu hoạch 30 ô đất', icon: '🌾', metric: 'harvest', target: 30, reward: { gems: 5, resources: { food: 20 } } },
  { id: 'w_spend', title: 'Tiêu 8.000 Vàng', icon: '💰', metric: 'spend', target: 8000, reward: { gems: 8, resources: { fragLegend: 3 } } },
  { id: 'w_craft', title: 'Chế tạo 12 vật phẩm', icon: '🛠️', metric: 'crafts', target: 12, reward: { gems: 6, chest: 'daily' } },
  { id: 'w_nights', title: 'Sống sót 5 đêm', icon: '🌙', metric: 'nights', target: 5, reward: { gems: 10, chest: 'epic' } },
];
/** Chỉ số vĩnh viễn cho Thành tựu (đọc thẳng từ state, không cần theo dõi). */
export type AchMetric = 'kills' | 'expeditions' | 'raids' | 'bestDay' | 'level' | 'crafts' | 'plants' | 'struct';
export interface AchDef { id: string; title: string; icon: string; metric: AchMetric; target: number; reward: QuestReward }
const ach = (metric: AchMetric, icon: string, label: (n: number) => string, steps: [number, QuestReward][]): AchDef[] =>
  steps.map(([target, reward]) => ({ id: `a_${metric}_${target}`, title: label(target), icon, metric, target, reward }));
export const ACHIEVEMENTS: AchDef[] = [
  ...ach('kills', '🧟', (n) => `Hạ gục ${n.toLocaleString('vi-VN')} zombie`, [[100, { gold: 300 }], [500, { gems: 5, gold: 800 }], [2000, { gems: 12, chest: 'daily' }], [10000, { gems: 30, chest: 'epic' }]]),
  ...ach('raids', '💀', (n) => `Chinh phục công trình ${n} lần`, [[1, { gold: 400 }], [5, { gems: 5 }], [20, { gems: 12, chest: 'daily' }], [50, { gems: 30, chest: 'epic' }]]),
  ...ach('bestDay', '📅', (n) => `Sống sót tới Ngày ${n}`, [[5, { gold: 300 }], [15, { gems: 6 }], [30, { gems: 15, chest: 'daily' }], [60, { gems: 40, chest: 'legend' }]]),
  ...ach('level', '⭐', (n) => `Đạt cấp người chơi ${n}`, [[5, { gold: 400 }], [10, { gems: 8 }], [20, { gems: 20, chest: 'daily' }], [30, { gems: 40, chest: 'epic' }]]),
  ...ach('expeditions', '🗺️', (n) => `Hoàn thành ${n} chuyến đi`, [[10, { gold: 300 }], [50, { gems: 6 }], [200, { gems: 20, chest: 'daily' }]]),
  ...ach('crafts', '🛠️', (n) => `Chế tạo ${n} vật phẩm`, [[5, { gold: 200 }], [25, { gems: 5 }], [100, { gems: 15, chest: 'daily' }]]),
  ...ach('plants', '🌱', (n) => `Gieo ${n} cây trồng`, [[10, { gold: 200 }], [50, { gems: 4 }], [200, { gems: 12, chest: 'daily' }]]),
  ...ach('struct', '🏰', (n) => `Tổng cấp nhà, rào & công trình đạt ${n}`, [[6, { gold: 300 }], [15, { gems: 6 }], [30, { gems: 15, chest: 'daily' }]]),
];

/** Vé càn quét công trình: dọn nhanh một công trình đã từng chinh phục (không tốn năng lượng, tính vào nhiệm vụ). */
export const SWEEP = { rolls: 10, gold: 160, xp: 40, kills: 12 };
/** Thẻ tăng tốc Treo: thời gian tích lũy nhân hệ số này trong lúc thẻ còn hiệu lực. */
export const IDLE_BOOST = { mult: 2 };

/* ============================ NÂNG CẤP TƯỜNG RÀO & NHÀ Ở (cấp 1-10, tức thì, vàng + vật liệu) ============================ */
export const STRUCT = {
  fence: { maxLevel: 10, gold: 150, growth: 1.55, res: { wood: 6, scrap: 6 } as Partial<Record<ResourceId, number>>, hpPerLv: 0.2, armorPerLv: 0.04 }, // cấp 10: máu ×2.8, giáp 36%
  house: { maxLevel: 10, gold: 120, growth: 1.5, res: { wood: 6, scrap: 4 } as Partial<Record<ResourceId, number>>, capPerLv: 1, healPerLv: 0.02, energyPerLv: 0.05 },
};

/** Skin Tường rào / Nhà ở: THUẦN THẨM MỸ (không chỉ số). gold hoặc gems (giá gốc, nhân gemPriceMult khi bán) ; mặc định gold = 0. */
export interface StructSkin { id: string; kind: 'fence' | 'house'; name: string; icon: string; gold: number; gems: number; c: [string, string, string] }
export const STRUCT_SKINS: StructSkin[] = [
  { id: 'fence_wood', kind: 'fence', name: 'Rào Gỗ', icon: '🪵', gold: 0, gems: 0, c: ['', '', ''] },
  { id: 'fence_steel', kind: 'fence', name: 'Rào Thép Gia Cố', icon: '⛓️', gold: 900, gems: 40, c: ['#6b7580', '#aab6c2', '#3a424a'] },
  { id: 'fence_concrete', kind: 'fence', name: 'Tường Bê Tông Quân Sự', icon: '🧱', gold: 2200, gems: 80, c: ['#7d7f78', '#b5b7ac', '#4c4d48'] },
  { id: 'fence_tech', kind: 'fence', name: 'Lưới Điện Công Nghệ Cao', icon: '⚡', gold: 5000, gems: 140, c: ['#26e6ff', '#c8fbff', '#16334a'] },
  { id: 'house_tent', kind: 'house', name: 'Nhà Sinh Tồn', icon: '🏠', gold: 0, gems: 0, c: ['', '', ''] },
  { id: 'house_container', kind: 'house', name: 'Nhà Container', icon: '📦', gold: 900, gems: 40, c: ['#b5562f', '#2a1a14', '#8a3f20'] },
  { id: 'house_bunker', kind: 'house', name: 'Boong-ke Thép', icon: '🛡️', gold: 2200, gems: 80, c: ['#58626c', '#20262c', '#3a424a'] },
  { id: 'house_villa', kind: 'house', name: 'Biệt Thự Năng Lượng Mặt Trời', icon: '☀️', gold: 5000, gems: 140, c: ['#e8e2c8', '#2a4a7a', '#3c6fd0'] },
];
export const STRUCT_SKIN: Record<string, StructSkin> = Object.fromEntries(STRUCT_SKINS.map((s) => [s.id, s]));
export const DEFAULT_SKIN = { fence: 'fence_wood', house: 'house_tent' } as const;

/* ============================ TRANG TRÍ (Kim cương, thuần thẩm mỹ) ============================ */
export const COSMETIC_PRICE: Record<string, number> = {
  char_hunter: 60, char_cyber: 90, char_medic: 60,
  base_bunker: 80, base_forest: 80, base_neon: 120,
  frame_fire: 50, frame_diamond: 100, frame_veteran: 70,
};

/* ============================ CỬA HÀNG: XÂY DỰNG & TRANG TRÍ (mua 1 lần, thuần thẩm mỹ) ============================ */
export interface ShopItemDef { id: string; kind: 'build' | 'decor'; name: string; icon: string; desc: string; gold: number; res: Partial<Record<ResourceId, number>> }
export const SHOP_ITEMS: ShopItemDef[] = [
  { id: 'b_watch', kind: 'build', name: 'Chòi canh gỗ', icon: '🗼', desc: 'Chòi gác dựng bằng ván cũ.', gold: 150, res: { wood: 8, scrap: 4 } },
  { id: 'b_tent', kind: 'build', name: 'Lều dã chiến', icon: '⛺', desc: 'Lều vải căng sát rào.', gold: 120, res: { cloth: 6, wood: 4 } },
  { id: 'b_well', kind: 'build', name: 'Giếng nước', icon: '🪣', desc: 'Giếng xây bằng gạch vụn.', gold: 180, res: { scrap: 8, wood: 4 } },
  { id: 'b_shed', kind: 'build', name: 'Nhà kho tạm', icon: '🛖', desc: 'Mái tôn dựng vội.', gold: 200, res: { wood: 10, scrap: 6 } },
  { id: 'd_wreck', kind: 'decor', name: 'Xác xe rêu phong', icon: '🚙', desc: 'Chiếc xe phủ rêu xanh.', gold: 100, res: { scrap: 6 } },
  { id: 'd_fire', kind: 'decor', name: 'Lửa trại xanh', icon: '🔥', desc: 'Ngọn lửa xanh lạnh lẽo.', gold: 130, res: { chemical: 3, wood: 3 } },
  { id: 'd_radio', kind: 'decor', name: 'Cột radio', icon: '📻', desc: 'Cột ăng-ten rè rè tín hiệu.', gold: 140, res: { scrap: 6, chemical: 2 } },
  { id: 'd_light', kind: 'decor', name: 'Đèn pha', icon: '💡', desc: 'Đèn pha quét sân đêm.', gold: 160, res: { scrap: 5, chemical: 2 } },
];
export const SHOP_ITEM: Record<string, ShopItemDef> = Object.fromEntries(SHOP_ITEMS.map((i) => [i.id, i]));

/* ============================ DỮ LIỆU MOCK (offline) cho Liên minh & BXH ============================ */
export const MOCK = {
  /** day = baseDay + dayPerHour × số giờ kể từ lần chơi đầu → điểm tăng dần theo thời gian thực. */
  bots: [
    { id: 'bot1', name: 'Kẻ Sống Sót 77', baseDay: 34, dayPerHour: 0.30, killsPerDay: 24, frame: 'frame_diamond', character: 'char_cyber', base: 'base_neon', basePower: 4200, powerPerHour: 30 },
    { id: 'bot2', name: 'Lửa Hoang Mạc', baseDay: 27, dayPerHour: 0.24, killsPerDay: 21, frame: 'frame_fire', character: 'char_hunter', base: 'base_bunker', basePower: 3100, powerPerHour: 24 },
    { id: 'bot3', name: 'Bác Sĩ Minh', baseDay: 21, dayPerHour: 0.20, killsPerDay: 17, frame: 'frame_veteran', character: 'char_medic', base: 'base_forest', basePower: 2300, powerPerHour: 18 },
    { id: 'bot4', name: 'Thép Xám', baseDay: 16, dayPerHour: 0.16, killsPerDay: 19, frame: 'frame_none', character: 'char_default', base: 'base_bunker', basePower: 1600, powerPerHour: 14 },
    { id: 'bot5', name: 'Rừng Xanh', baseDay: 12, dayPerHour: 0.12, killsPerDay: 15, frame: 'frame_none', character: 'char_hunter', base: 'base_forest', basePower: 1000, powerPerHour: 10 },
    { id: 'bot6', name: 'Neon Rider', baseDay: 8, dayPerHour: 0.10, killsPerDay: 14, frame: 'frame_fire', character: 'char_cyber', base: 'base_neon', basePower: 600, powerPerHour: 8 },
    { id: 'bot7', name: 'Tân Binh Hà', baseDay: 4, dayPerHour: 0.06, killsPerDay: 10, frame: 'frame_none', character: 'char_default', base: 'base_default', basePower: 250, powerPerHour: 5 },
  ],
  alliances: [
    { id: 'al1', name: 'Hội Tro Tàn', members: 28, baseScore: 5200, scorePerHour: 36 },
    { id: 'al2', name: 'Đội Cứu Hộ Sao Đêm', members: 21, baseScore: 3900, scorePerHour: 27 },
    { id: 'al3', name: 'Pháo Đài Thép', members: 17, baseScore: 2600, scorePerHour: 22 },
    { id: 'al4', name: 'Lữ Đoàn Hoang Dã', members: 12, baseScore: 1400, scorePerHour: 14 },
    { id: 'al5', name: 'Nhóm Hạt Giống', members: 6, baseScore: 500, scorePerHour: 6 },
  ],
  /** Điểm liên minh của người chơi = điểm cộng dồn của bạn góp vào liên minh bạn lập. */
  playerAllianceScorePerDay: 100,
} as const;


/** Chat mock/offline: cooldown chống spam + tần suất bot tự nói. */
export const CHAT = {
  cooldownMs: 2000,
  maxLen: 200,
  keep: 80, // số tin giữ lại mỗi phòng
  botEveryMs: [7000, 16000] as [number, number], // bot tự nhắn mỗi ~7–16 giây khi đang mở chat
  replyMs: [1500, 4000] as [number, number], // bạn bè trả lời tin nhắn 1-1
  invitePrefix: '⚔️ Rủ đánh', // tin bắt đầu bằng tiền tố này là lời rủ đánh: bot liên minh sẽ phản hồi
  allianceRoles: ['Chỉ huy', 'Phó chỉ huy', 'Thành viên'] as const,
};

/** Khu vực bản đồ, xếp từ ngoài vào trong (vòng đồng tâm, mỗi vòng dày `ZONE_RING` ô). */
export interface ZoneDef {
  id: string;
  name: string;
  /** Màu phủ nhẹ trên bản đồ / minimap. */
  color: string;
  /** Cấp độ nguy hiểm hiển thị (1–6). */
  level: number;
  /** Nhân độ nguy hiểm quái. */
  danger: number;
  /** Nhân phần thưởng. */
  reward: number;
  /** Số điểm sinh ra trong khu theo loại. */
  counts: Record<string, number>;
}
export const ZONE_RING = 5;
export const ZONES: readonly ZoneDef[] = [
  { id: 'suburb', name: 'Ngoại ô', color: '#6fbf68', level: 1, danger: 0.6, reward: 1.0, counts: { supermarket: 4, store: 2, gas: 3, hospital: 1, factory: 1, nest: 3, player: 3, alliance: 1 } },
  { id: 'residential', name: 'Khu dân cư', color: '#4ab0e0', level: 2, danger: 1.0, reward: 1.2, counts: { supermarket: 4, store: 3, gas: 2, hospital: 1, factory: 1, nest: 3, player: 2, alliance: 1 } },
  { id: 'commercial', name: 'Khu thương mại', color: '#e0b84a', level: 3, danger: 1.5, reward: 1.5, counts: { supermarket: 3, store: 4, gas: 2, hospital: 2, factory: 1, nest: 3, alliance: 1 } },
  { id: 'medical', name: 'Khu y tế', color: '#e0574a', level: 4, danger: 2.0, reward: 1.9, counts: { supermarket: 1, gas: 1, hospital: 4, factory: 1, nest: 3, player: 1 } },
  { id: 'industrial', name: 'Khu công nghiệp', color: '#e8893a', level: 5, danger: 2.7, reward: 2.4, counts: { gas: 2, hospital: 1, factory: 5, nest: 3 } },
  { id: 'downtown', name: 'Trung tâm thành phố', color: '#b04ad0', level: 6, danger: 3.5, reward: 3.2, counts: { supermarket: 1, hospital: 2, factory: 2, nest: 3 } },
];

/* ============================ LÃNH THỔ LIÊN MINH & ĐIỂM CHIẾN LƯỢC ============================
 * Bot: điểm tăng dần theo giờ trong tuần (xác định theo tuần, không cần lưu). Người chơi: dọn tổ + tiếp tế.
 * Không PvP; thưởng chỉ là tài nguyên/mảnh/khung giới hạn, không bán bằng tiền thật.
 */
export const TERRITORY = {
  radius: 4.2, // bán kính lãnh thổ quanh cờ (ô)
  tripCut: 0.15, // trong lãnh thổ liên minh: đi nhanh hơn 15%
  respawnCut: 0.15, // và điểm hồi nhanh hơn 15%
  weekMs: 7 * 24 * 3600 * 1000,
  weekEpoch: (4 * 24 - 7) * 3600 * 1000, // thứ Hai 00:00 giờ VN đầu tiên (05/01/1970, UTC+7)
  nearNest: 10, // dọn tổ trong bán kính này quanh điểm thì được tính đóng góp
  nestPoints: 6, // điểm = nestPoints × cấp khu
  supplyBatch: 5, // mỗi lần tiếp tế đưa bao nhiêu đơn vị
  supplyPoints: { food: 1, scrap: 1, wood: 1, ammo: 2, fuel: 2, medicine: 4 } as Partial<Record<ResourceId, number>>,
  supplyCap: 250, // điểm tiếp tế tối đa mỗi điểm mỗi tuần (chống nạp ồ ạt)
  minContribToReward: 30, // cần đóng góp tối thiểu để nhận thưởng tuần
  /** Bot: id trùng MOCK.alliances; rate = điểm/giờ trung bình mỗi điểm chiến lược. */
  bots: [
    { id: 'al1', color: '#e0574a', rate: 2.0, target: null },
    { id: 'al2', color: '#4ab0e0', rate: 1.7, target: null },
    { id: 'al3', color: '#e0b84a', rate: 1.4, target: null },
    { id: 'al4', color: '#6fbf68', rate: 1.1, target: [12, 28] as [number, number] },
  ],
  botJitter: 0.4, // ±40% theo (tuần, điểm, liên minh)
  mine: { color: '#b04ad0', target: [36, 52] as [number, number], name: 'Liên minh của bạn' },
  /** Điểm chiến lược ở Trung tâm: tâm gần đúng; sẽ dịch tới ô trống gần nhất. */
  points: [
    { id: 'sp-hospital', name: 'Bệnh viện Trung tâm', icon: '🏥', at: [27, 27] as [number, number], reward: { medicine: 12, fragEpic: 2 }, gold: 120 },
    { id: 'sp-power', name: 'Nhà máy điện', icon: '⚡', at: [32, 27] as [number, number], reward: { fuel: 15, scrap: 15, fragEpic: 2 }, gold: 120 },
    { id: 'sp-market', name: 'Siêu thị lớn', icon: '🛒', at: [27, 32] as [number, number], reward: { food: 20, cloth: 10, fragEpic: 1 }, gold: 100 },
    { id: 'sp-depot', name: 'Kho quân sự', icon: '🪖', at: [32, 32] as [number, number], reward: { ammo: 20, fragLegend: 1 }, gold: 150 },
  ],
  frameId: 'frame_conqueror', // khung giới hạn: chỉ nhận khi giữ điểm, không bán
} as const;


/* ============================ MUA NĂNG LƯỢNG ⚡ ============================
 * Trần cứng `cap` cao hơn mức tự hồi (BALANCE.energy.max): mua/xem quảng cáo không vượt được trần này.
 * Giới hạn lượt reset 00:00 giờ Việt Nam (theo dayKey).
 */
export const ENERGY_SHOP = {
  cap: 12,
  ad: { amount: 2, dailyLimit: 10, cooldownMs: 5 * 60 * 1000 },
  /** Vàng: giá lượt thứ k (k = số lần đã mua hôm nay) = base + step × k. */
  gold: { amount: 2, dailyLimit: 10, base: 150, step: 100 },
  /** Kim cương: KHÔNG giới hạn lượt/ngày; giá lượt thứ k = price + step × k (chưa nhân gemPriceMult), reset 00:00 giờ VN. */
  gems: { amount: 5, dailyLimit: Infinity, price: 5, step: 2 },
  /** "Hồi đầy máu" bằng kim cương (cùng luật: giới hạn lượt/ngày + giá tăng dần = price + step × k, rồi nhân gemPriceMult). */
  heal: { dailyLimit: 3, price: 2, step: 1 },
};

/** Giới hạn lượt xem quảng cáo mỗi ngày (theo ngày thật VN) cho các thưởng không nằm trong ENERGY_SHOP/IDLE. */
/** Kim cương nhận mỗi lần xem quảng cáo "Nhận Kim cương" (số lượt/ngày: AD_DEFS.gems.dailyLimit). */
export const AD_GEM_REWARD = 3;
export const AD_LIMITS = { chest: 5, doubleLoot: 5, doubleRest: 3 } as const;

/* ============================ TREO (thu hoạch khi vắng mặt) ============================
 * Không mô phỏng từng trận: thưởng = tỉ lệ/giờ × giờ treo (≤ trần). Công thức ở systems/idle.ts.
 * KHÔNG có kim cương trong thưởng treo. Căn cứ không bị tấn công trong lúc vắng mặt.
 */
export const IDLE = {
  baseCapHours: 8, // trần tích lũy mặc định
  capPerStorageLv: 1, // mỗi cấp Kho +1 giờ
  maxCapHours: 12, // trần cứng
  houseBonusPerLv: 0.05, // hệ số thưởng mỗi cấp Nhà ở (từ cấp 2)
  survivorBonus: 0.01, // hệ số thưởng mỗi dân sống sót…
  survivorBonusMax: 0.3, // …tối đa
  popupGapSec: 60, // vắng mặt ≥ ngần này giây thì hiện popup khi quay lại
  claimMinSec: 60, // dưới ngưỡng này (ví dụ khi đổi điểm treo) coi như chưa có gì
  rollsPerHour: 6, // số lần nhặt đồ mỗi giờ ở hiệu suất 100%
  goldPerHour: 60, // vàng/giờ cơ bản × rewardScale × hệ số khu × hệ số loại điểm
  foodPerHour: 1.5, // lương thực/giờ cơ bản (lương)
  xpPerHour: 40, // kinh nghiệm/giờ × (1 + 0.1 × cấp khu)
  fragPerHour: 0.25, // mảnh Sử thi/giờ (từ ngày mở bậc Sử thi); mảnh Huyền thoại bằng một nửa (từ ngày mở bậc đó)
  effMin: 0.35, // hiệu suất tối thiểu (trang bị yếu); tối đa 1
  doubleAdsPerDay: 3, // lượt xem quảng cáo nhân đôi/ngày
  doubleMult: 2,
  /** Điểm treo: chỉ loại này, không tổ quái / điểm chiến lược / điểm người chơi. */
  kinds: ['supermarket', 'store', 'hospital', 'gas', 'factory'] as const,
};
/* ============================ TRẠI: HỘP TIẾP TẾ + THÁM HIỂM HẸN GIỜ ============================
 * Khác Treo: Treo thu thụ động một điểm; thám hiểm là chuyến rời rạc, kết thúc để lại rương đến khi nhận.
 * Thưởng thám hiểm dùng công thức idleReward (systems/idle.ts) × mult của chuyến. Kim cương chỉ có ở rương chuyến dài, trần theo ngày.
 */
export const CAMP = {
  crate: { intervalMs: 2 * 3600_000, max: 3, gold: 45, res: { scrap: 4, wood: 3, food: 2 } as const, fragEpic: 1, doubleAdsPerDay: 3 },
  exp: {
    tiers: [
      { label: '15 phút', ms: 15 * 60_000, energy: 1, mult: 1.3, gems: 0 },
      { label: '1 giờ', ms: 3600_000, energy: 2, mult: 1.8, gems: 1 },
      { label: '4 giờ', ms: 4 * 3600_000, energy: 3, mult: 2.5, gems: 2 },
    ],
    maxConcurrent: 2, // số chuyến đồng thời (gồm rương chưa nhận)
    crewMax: 3, // dân rảnh có thể cử đi
    crewBonus: 0.08, // thưởng mỗi người đi cùng
    gemDailyCap: 4, // trần kim cương miễn phí/ngày từ thám hiểm
    doubleAdsPerDay: 3,
  },
};

/** Cấp kinh nghiệm: lên cấp L → L+1 cần 100 × L KN. */
export const levelOfXp = (xp: number): { level: number; into: number; need: number } => {
  let l = 1, rest = Math.max(0, xp);
  while (rest >= 100 * l) { rest -= 100 * l; l++; }
  return { level: l, into: rest, need: 100 * l };
};

/* ============================ CẤP NGƯỜI CHƠI, NHÂN VẬT, BỘ ĐỒ ============================ */
/** Nguồn KN (ngoài Treo) và thưởng lên cấp. KN cần để lên cấp xem levelOfXp. */
export const PLAYER_XP = {
  kill: 2, // mỗi quái hạ (ngày/đêm)
  expedition: 15, // mỗi chuyến địa điểm hoàn tất
  quest: 20, // mỗi nhiệm vụ ngày nhận thưởng
  trip: 12, // mỗi chuyến đi bản đồ xuất phát
  exploreCell: 0.3, // mỗi ô sương mù được mở
  exploreCap: 10, // trần KN khám phá mỗi lần
  night: 25, // mỗi đêm sống sót
  levelGold: 40, levelGoldPerLv: 10, // thưởng lên cấp L: vàng = levelGold + levelGoldPerLv × L
  levelMat: 4, levelMatPerLv: 1, // + mỗi loại gỗ/phế liệu = levelMat + levelMatPerLv × L
};
/** Cấp tối thiểu để bắt đầu chuyến tới từng khu (theo thứ tự ZONES). Khu đã từng đặt chân vẫn đi được. */
export const ZONE_MIN_LEVEL = [1, 3, 6, 10, 15, 20] as const;
/** Cấp mở tính năng (ngoài nhân vật/khu): hiện ở thông báo lên cấp. */
export const FEATURE_UNLOCKS: { level: number; id: 'idle' | 'outfits'; label: string }[] = [
  { level: 2, id: 'idle', label: '🕰️ Treo nhận thưởng' },
  { level: 4, id: 'outfits', label: '✨ Bộ đồ Sử thi' },
];
export const featureLevel = (id: 'idle' | 'outfits'): number => FEATURE_UNLOCKS.find((f) => f.id === id)!.level;

/** Kỹ năng nhân vật: nhỏ & cân bằng (mỗi người đúng 1-2 điểm mạnh nhỏ). */
export interface CharPerk { xpPct: number; atkPct: number; def: number; regen: number; dodge: number; crit: number; move: number; machineSave: number }
const P0: CharPerk = { xpPct: 0, atkPct: 0, def: 0, regen: 0, dodge: 0, crit: 0, move: 0, machineSave: 0 };
export const CHARACTER_UNLOCK: Record<string, { level: number; perk: CharPerk }> = {
  survivor: { level: 1, perk: { ...P0, xpPct: 0.1, def: 0.01 } },
  soldier: { level: 5, perk: { ...P0, atkPct: 0.06, def: 0.02 } },
  medic: { level: 10, perk: { ...P0, regen: 0.015, dodge: 0.02 } },
  engineer: { level: 15, perk: { ...P0, machineSave: 0.12, def: 0.01 } },
  hunter: { level: 20, perk: { ...P0, crit: 0.05, move: 0.08 } },
};
export const DEFAULT_CHARACTER = 'survivor';

/** Giá Bộ đồ Sử thi (kim cương, trước hệ số gemPriceMult). Chỉ thẩm mỹ. */
export const OUTFIT_PRICE: Record<string, number> = { epic_ember: 150, epic_frost: 150, epic_void: 200, epic_aurum: 250 };
/**
 * Thời trang (bộ đồ) theo bậc, THUẦN THẨM MỸ. Giá bậc k = base × mult^k: bậc Thường/Hiếm bán bằng Vàng, bậc cao bán bằng Kim cương
 * (giá gốc, nhân gemPriceMult). minLevel = cấp người chơi tối thiểu để mua. Bộ cũ (OUTFIT_PRICE) giữ giá cũ.
 */
export const OUTFIT_TIERS = {
  mult: 3,
  gold: { basic: 400, intermediate: 400 * 3 } as Partial<Record<WeaponTier, number>>,
  gems: { advanced: 50, rare: 50 * 3, mythic: 50 * 9 } as Partial<Record<WeaponTier, number>>,
  minLevel: { basic: 1, intermediate: 3, advanced: 8, rare: 15, mythic: 22 } as Record<WeaponTier, number>,
};

/** Đổi tên: lần đầu miễn phí, từ lần 2 trừ kim cương. */
export const RENAME_GEM_COST = 50;
export const NAME_RULES = {
  min: 2,
  max: 16,
  /** Tên giả mạo: khớp nguyên cả tên hoặc nguyên một từ (đã bỏ dấu, viết thường). */
  reserved: ['admin', 'administrator', 'gm', 'gamemaster', 'mod', 'moderator', 'system', 'staff', 'support', 'bot', 'hethong', 'quantri', 'apocalypseempire', 'apocalypse', 'empire'],
  /** Từ cấm: chỉ cần chứa (đã bỏ dấu, bỏ khoảng trắng/gạch dưới). Giữ từ đủ dài để tránh chặn nhầm. */
  banned: ['fuck', 'shit', 'bitch', 'asshole', 'dumme', 'ditme', 'ditcon', 'concac', 'dcm', 'dkm', 'vcl', 'cailon', 'buoi', 'lonma', 'dmm', 'caidit'],
};

/* ============================ CHẾ ĐỘ TIÊU DIỆT ZOMBIE (Canvas nhìn từ trên xuống) ============================ */
/** Mọi số liệu của RaidScene. Đơn vị: tile (ô), giây. Muốn chỉnh độ khó/phần thưởng chỉ cần sửa ở đây. */
export const RAID = {
  energy: 1, // năng lượng mỗi lần vào công trình
  maxAlive: 14, // trần zombie cùng lúc trên màn hình (phần còn lại xếp hàng, sinh dần)
  maxBullets: 32, maxFx: 60, // kích thước pool đạn / hạt hiệu ứng
  playerSpeed: 4.2, speedMult: 1.45, playerRadius: 0.38, // ô/giây: tốc độ gốc × hệ số nhanh × (1 + tốc độ trang bị)
  melee: { range: 1.7, cd: 0.7 }, // đòn chém: tầm (ô), hồi chiêu gốc (giây, chia cho speed vũ khí)
  ranged: { base: 4.5, perRange: 0.8, cd: 0.5, bulletSpeed: 16 },
  noAmmoMult: 0.15, // hết đạn: đập báng súng (cùng luật combat cũ)
  zombie: { contactCd: 0.9, dmgMult: 0.5, reach: 0.85, spawnGap: 0.6, speedBase: 1.7 }, // dmgMult: nhiều zombie cùng đánh nên giảm sát thương mỗi cú
  /** Loài quái: hệ số so với zombie gốc. r = bán kính (ô), def = giảm sát thương (riot giáp dày). */
  species: {
    walker: { hp: 1, dmg: 1, spd: 1, r: 0.4, def: 0 },
    crawler: { hp: 0.9, dmg: 0.8, spd: 0.65, r: 0.36, def: 0 },
    runner: { hp: 0.75, dmg: 0.85, spd: 1.85, r: 0.38, def: 0 },
    brute: { hp: 2.4, dmg: 1.6, spd: 0.85, r: 0.58, def: 0.1 },
    spitter: { hp: 0.85, dmg: 0.9, spd: 0.9, r: 0.4, def: 0 },
    riot: { hp: 1.8, dmg: 1.1, spd: 0.9, r: 0.45, def: 0.45 },
  },
  /** Cấp bậc quái tăng dần theo ải: Thường → Tinh nhuệ → Đột biến (viền màu + to hơn). */
  tiers: {
    normal: { name: 'Thường', hp: 1, dmg: 1, size: 1, gold: 1, ring: '' },
    elite: { name: 'Tinh nhuệ', hp: 1.7, dmg: 1.3, size: 1.15, gold: 2, ring: '#4aa8ff' },
    mutant: { name: 'Đột biến', hp: 2.6, dmg: 1.6, size: 1.3, gold: 4, ring: '#ff3aa8' },
  },
  brute: { windup: 0.55, dashSpd: 8.5, dashSec: 0.5, cd: 4.2, dmg: 1.9 }, // húc: báo hiệu → lao thẳng
  spitter: { keep: 4.5, cd: 2.4, boltSpd: 7, dmg: 1.0 }, // giữ khoảng cách, phun axit
  explosive: { hp: 2, radius: 2.7, dmgMult: 4, selfPct: 0.14, chain: 0.9 }, // thùng nổ: 2 phát; sát thương = max(ATK×dmgMult, máu zombie×0.7)
  /** Trùm cuối: máu = máu zombie × hpMult; từng đòn có thời gian báo hiệu để né. */
  boss: { hpMult: 18, warnSec: 2.6, cd: 2.4, enrageAt: 0.5, r: 1.1, spd: 1.35, charge: { windup: 0.9, dash: 0.6, spd: 9.5, dmg: 2.6 }, slam: { windup: 1.0, radius: 3.0, dmg: 3.2 }, spit: { n: 5, spread: 0.9, dmg: 1.2 }, summon: { n: 3 } },
  gift: { healPct: 0.25, lootMult: 1 }, // quà vượt ải: hồi máu + thưởng đã cất ngay (không mất khi thua)
  eliteChance: 0.08, // xác suất lên một bậc so với bậc của ải
  openSec: { shelf: 1.4, crate: 2.0, cabinet: 1.7 }, // thời gian đứng gần để mở
  exitSec: 1.0, // đứng ở điểm thoát để cất đồ
  deathLossPct: 0.5, // thua: mất phần trăm đồ đang cầm (chưa cất)
  fragChance: 0.18, // mỗi tủ có thể có mảnh đồ (Sử thi)
  grenade: { radius: 2.4, cd: 0.6 }, bandageCd: 0.8,
  bossTickMs: 700, // màn Thám hiểm cũ: boss chạy tự động theo lượt, mỗi nhịp một lượt
  bossAutoHealBelow: 0.3, // tự uống thuốc khi máu dưới ngưỡng
  maxItems: 3,
};

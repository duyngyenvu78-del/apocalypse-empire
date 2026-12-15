import type { ResourceId, WeaponTier } from './types';

/**
 * Mọi con số cân bằng game nằm ở đây. Muốn chỉnh độ khó/kinh tế chỉ cần sửa file này.
 * Chạy `npm run balance` để in bảng đối chiếu vũ khí ↔ quái theo ngày.
 */
export const BALANCE = {
  start: { gold: 100, gems: 10, food: 12, medicine: 2, ammo: 30, scrap: 8, wood: 5 }, // scrap/wood: đủ đặt Tháp súng đầu tiên
  energyPerDay: 3, // năng lượng khi bắt đầu / khi sang ngày sinh tồn mới (tối thiểu)
  energy: { max: 5, regenSec: 75 }, // tự hồi 1 điểm mỗi regenSec giây (chỉ khi game mở), tối đa max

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
    repairGoldPerHp: 0.5, // sửa tay bằng xu
    minAfterBreach: 0.15, // rào bị phá: còn lại % máu tối đa (hỏng nặng)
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
    breachFoodPct: 0.25, breachGoldPct: 0.15, // thua: mất % lương/xu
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
  goldPerGem: 20, // quy đổi giá vàng → giá kim cương cho vũ khí Hiếm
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
    secPerCell: 1.7, // giây đi bộ mỗi ô (≈57% so với bản cũ 3s/ô)
    minSec: 5,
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
    towerGold: [120, 320, 800] as readonly number[], // giá nâng Tháp quan sát lên cấp 1..3 (xu)
    towerRadius: 2, // mỗi cấp tháp: +bấy nhiêu ô cho bán kính nhà và tín hiệu
    scoutEnergy: 2, // năng lượng mỗi lần Trinh sát
    scoutStep: 7, // Trinh sát: tâm vùng mở cách rìa đã khám phá bấy nhiêu ô theo hướng chọn
    scoutRadius: 4, // bán kính vùng Trinh sát mở (khám phá đủ)
    stockBase: 2, // số lần khai thác = stockBase + cấp điểm
    respawnBase: 240, // giây hồi điểm cạn = respawnBase + respawnPerLevel × cấp
    respawnPerLevel: 90,
    levelReward: 0.25, // +25% thưởng mỗi cấp điểm
    nestContrib: 5, // điểm đóng góp liên minh khi dọn tổ = nestContrib × cấp khu
    nestGold: 1, // nhân xu thưởng tổ theo cấp khu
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
  power: { perAtk: 10, perDef: 4, perGuard: 25, perSurvivor: 8, perDay: 12 },

  /** Máy móc tự động */
  machines: {
    slotsInitial: 3,
    slotsMax: 12, // 4 cạnh × 3 ô
    sideSlots: 3,
    slotCost: [200, 350, 600, 1000, 1500, 2200, 3000, 4000, 5200], // xu mở ô thứ 4, 5, ... (3 ô đầu miễn phí)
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
export const fenceMaxOf = (day: number): number => BALANCE.fence.maxBase + BALANCE.fence.maxPerDay * (day - 1);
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
export const TIER_ORDER: WeaponTier[] = ['basic', 'intermediate', 'advanced', 'rare'];

export const TIERS: Record<
  WeaponTier,
  {
    label: string;
    color: string;
    atkMult: number; // nhân vào ATK gốc của loại vũ khí
    critBonus: number;
    pricePremium: number; // phụ phí giá theo cấp (phải tăng dần)
    drop: { minDay: number; weight: number }; // rớt từ bản đồ (weight 0 = không rớt)
    chestWeight: number; // tỉ lệ ở Rương sinh tồn miễn phí
  }
> = {
  basic: { label: 'Thường', color: '#9aa39a', atkMult: 1, critBonus: 0, pricePremium: 1, drop: { minDay: 1, weight: 100 }, chestWeight: 55 },
  intermediate: { label: 'Hiếm', color: '#4d8fd6', atkMult: 1.9, critBonus: 0.03, pricePremium: 1.25, drop: { minDay: 5, weight: 35 }, chestWeight: 32 },
  advanced: { label: 'Sử thi', color: '#b569e0', atkMult: 3.2, critBonus: 0.06, pricePremium: 1.6, drop: { minDay: 15, weight: 12 }, chestWeight: 11 },
  rare: { label: 'Huyền thoại', color: '#e0a526', atkMult: 5.2, critBonus: 0.1, pricePremium: 2.2, drop: { minDay: 30, weight: 2 }, chestWeight: 2 },
};

/** Mảnh ghép: gom đủ mảnh thì ghép thành vũ khí cấp đó (chọn loại tùy ý). */
export const FRAGMENTS: Partial<Record<WeaponTier, { resource: ResourceId; assembleCost: number; gemPrice: number; gemBundle: number }>> = {
  advanced: { resource: 'fragEpic', assembleCost: 10, gemPrice: 3, gemBundle: 1 },
  rare: { resource: 'fragLegend', assembleCost: 20, gemPrice: 4, gemBundle: 1 },
};
/** Mảnh rớt khi đi bản đồ: xác suất mỗi phòng & số mảnh. Cấp nào rớt từ ngày TIERS[cấp].drop.minDay. */
export const FRAGMENT_DROP = {
  chance: { normal: 0.1, elite: 0.3, boss: 0.8 },
  amount: { normal: 1, elite: 2, boss: 3 },
  legendMult: 0.5, // mảnh Huyền thoại hiếm bằng nửa
  chestEpic: 1, // mỗi Rương miễn phí tặng thêm mảnh Sử thi
};

/* ============================ NHIỆM VỤ HẰNG NGÀY ============================ */
export type QuestMetric = 'kills' | 'expeditions' | 'harvest' | 'days';
export interface QuestDef {
  id: string;
  title: string;
  icon: string;
  metric: QuestMetric;
  target: number;
  reward: { gold?: number; gems?: number; resources?: Partial<Record<ResourceId, number>> };
}
export const QUESTS: QuestDef[] = [
  { id: 'q_kills', title: 'Hạ gục 15 zombie', icon: '🧟', metric: 'kills', target: 15, reward: { gold: 120 } },
  { id: 'q_expeditions', title: 'Hoàn thành 2 chuyến đi', icon: '🗺️', metric: 'expeditions', target: 2, reward: { gold: 80, resources: { fragEpic: 2 } } },
  { id: 'q_harvest', title: 'Thu hoạch 2 ô đất', icon: '🌾', metric: 'harvest', target: 2, reward: { gems: 2 } },
  { id: 'q_survive', title: 'Sống sót thêm 1 ngày', icon: '🌙', metric: 'days', target: 1, reward: { resources: { fragLegend: 1, medicine: 1 } } },
];

/* ============================ TRANG TRÍ (Kim cương, thuần thẩm mỹ) ============================ */
export const COSMETIC_PRICE: Record<string, number> = {
  char_hunter: 60, char_cyber: 90, char_medic: 60,
  base_bunker: 80, base_forest: 80, base_neon: 120,
  frame_fire: 50, frame_diamond: 100, frame_veteran: 70,
};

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
  weekEpoch: 4 * 24 * 3600 * 1000, // thứ Hai 00:00 UTC đầu tiên (05/01/1970)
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

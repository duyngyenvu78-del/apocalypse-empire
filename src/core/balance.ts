/**
 * Mọi con số cân bằng game nằm ở đây. Muốn chỉnh độ khó/kinh tế chỉ cần sửa file này.
 * Chạy `npm run balance` để in bảng đối chiếu vũ khí ↔ quái theo ngày.
 */
export const BALANCE = {
  start: { gold: 100, gems: 10, food: 12, medicine: 2, ammo: 0 },
  energyPerDay: 3,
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
} as const;

/** Hệ số tăng theo ngày – quái càng về sau càng trâu và đánh đau. */
export const hpScale = (day: number): number => 1 + 0.12 * (day - 1) + 0.002 * (day - 1) ** 2;
export const atkScale = (day: number): number => 1 + 0.06 * (day - 1);
export const rewardScale = (day: number): number => 1 + 0.06 * (day - 1);
export const eliteChance = (day: number): number => Math.min(0.35, 0.05 + 0.01 * day);

export const maxHpOf = (day: number): number => BALANCE.playerBaseHp + BALANCE.playerHpPerDay * (day - 1);
export const foodNeedOf = (day: number): number => 2 + Math.floor((day - 1) / 7);
export const isBossDay = (day: number): boolean => day % BALANCE.bossEveryDays === 0;

import { BALANCE, maxHpOf } from './balance';
import type { GameState, Resources, ResourceId } from './types';
import { STARTER_WEAPON_ID } from '@/data/weapons';
import { RESOURCE_IDS } from '@/data/resources';

export const SAVE_VERSION = 1;

export const DEFAULT_FREE_CHEST = { date: '', count: 0, readyAt: 0 };

export const emptyResources = (): Resources =>
  Object.fromEntries(RESOURCE_IDS.map((id) => [id, 0])) as Resources;

export function createInitialState(): GameState {
  const s = BALANCE.start;
  return {
    version: SAVE_VERSION,
    profile: { playerId: crypto.randomUUID(), name: 'Người sống sót' },
    day: 1,
    bestDay: 1,
    energy: BALANCE.energyPerDay,
    hp: maxHpOf(1),
    gold: s.gold,
    gems: s.gems,
    resources: { ...emptyResources(), food: s.food, medicine: s.medicine, ammo: s.ammo },
    weapons: { [STARTER_WEAPON_ID]: 1 },
    equipped: STARTER_WEAPON_ID,
    plots: Array.from({ length: BALANCE.plots.initial }, () => ({ cropId: null, plantedDay: 0 })),
    adsToday: {},
    freeChest: { ...DEFAULT_FREE_CHEST },
    stats: { kills: 0, expeditions: 0, deaths: 0 },
    run: null,
  };
}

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

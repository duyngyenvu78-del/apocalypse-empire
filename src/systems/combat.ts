import { GEAR, atkScale, eliteChance, hpScale, rewardScale } from '@/core/balance';
import { chance, type Rng, weightedPick } from '@/core/rng';
import type { Enemy, WeaponDef } from '@/core/types';
import { BOSSES, MONSTERS, SPECIAL_INFO } from '@/data/monsters';

/** Quái xuất hiện được ở ngày `day`. */
export const monstersForDay = (day: number) => MONSTERS.filter((m) => m.minDay <= day);

export function spawnEnemy(day: number, danger: number, opts: { boss?: boolean }, rng: Rng): Enemy {
  const boss = !!opts.boss;
  const def = boss
    ? BOSSES[(Math.max(0, Math.floor(day / 10) - 1) + BOSSES.length * 100) % BOSSES.length]
    : weightedPick(rng, monstersForDay(day), (m) => m.weight);
  const elite = !boss && chance(rng, eliteChance(day));
  const info = def.special ? SPECIAL_INFO[def.special] : undefined;

  const hp = Math.round(def.hp * hpScale(day) * danger * (elite ? 1.5 : 1));
  const atk = Math.max(1, Math.round(def.atk * atkScale(day) * (1 + (danger - 1) * 0.5) * (elite ? 1.25 : 1)));
  return {
    defId: def.id,
    name: def.name,
    icon: def.icon,
    hp,
    maxHp: hp,
    atk,
    defense: info?.defense ?? 0,
    dodge: info?.dodge ?? 0,
    special: def.special,
    elite,
    boss,
    goldDrop: Math.round(def.gold * rewardScale(day) * (elite ? 2 : 1)),
    stunned: false,
  };
}

export interface PlayerHit {
  damage: number;
  crit: boolean;
  miss: boolean;
  stun: boolean;
  /** Đánh nhanh (thêm một đòn), gây cháy, gây chảy máu. */
  fast: boolean;
  fire: boolean;
  bleed: boolean;
  ammoUsed: number;
  noAmmo: boolean;
}

/** Tính một đòn đánh của người chơi. Thuần túy, không đổi state. */
export function computePlayerHit(weapon: WeaponDef, enemy: Enemy, ammo: number, rng: Rng): PlayerHit {
  let atk = weapon.atk;
  let ammoUsed = 0;
  let noAmmo = false;
  let pierce = weapon.armorPierce;

  if (weapon.usesAmmo) {
    if (ammo > 0) ammoUsed = 1;
    else {
      // Hết đạn: đập báng súng
      noAmmo = true;
      atk = Math.max(2, Math.round(weapon.atk * 0.15));
      pierce = 0;
    }
  }

  if (chance(rng, enemy.dodge)) {
    return { damage: 0, crit: false, miss: true, stun: false, fast: false, fire: false, bleed: false, ammoUsed, noAmmo };
  }

  const crit = chance(rng, weapon.critRate);
  const X = GEAR.speedExtra, fast = !noAmmo && chance(rng, Math.min(X.cap, Math.max(0, weapon.speed - 1) * X.perSpeed));
  let dmg = atk * (0.9 + rng() * 0.2) * (crit ? 1.75 : 1) * (fast ? 1 + X.mult : 1);
  dmg *= 1 - enemy.defense * (1 - pierce);
  return {
    damage: Math.max(1, Math.round(dmg)),
    crit,
    miss: false,
    stun: chance(rng, weapon.stunRate),
    fast,
    fire: !noAmmo && chance(rng, weapon.fire),
    bleed: !noAmmo && chance(rng, weapon.bleed),
    ammoUsed,
    noAmmo,
  };
}

export const enemyDamageRoll = (enemy: Enemy, rng: Rng): number =>
  Math.max(1, Math.round(enemy.atk * (0.85 + rng() * 0.3)));

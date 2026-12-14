import { BALANCE, foodNeedOf, maxHpOf } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { clampHp } from '@/core/stateUtils';
import type { GameState } from '@/core/types';

export interface NightReport {
  newDay: number;
  lines: string[];
  starved: boolean;
}

/** Kết thúc ngày: ăn uống, nghỉ ngơi, cây trồng lớn (tính theo `day`), sang ngày mới. */
export function endDay(s: GameState): { state: GameState; report: NightReport } | { error: string } {
  if (s.run) return { error: 'Hãy kết thúc chuyến đi trước.' };
  const need = foodNeedOf(s.day);
  const lines: string[] = [];
  let hp = s.hp;
  let food = s.resources.food;
  let starved = false;

  if (food >= need) {
    food -= need;
    lines.push(`🥫 Bạn ăn ${need} thực phẩm.`);
    const heal = Math.round(maxHpOf(s.day) * BALANCE.nightRestHealPct);
    hp += heal;
    lines.push(`😴 Nghỉ ngơi hồi ${heal} máu.`);
  } else {
    starved = true;
    const loss = Math.round(maxHpOf(s.day) * BALANCE.starvationDamagePct);
    hp = Math.max(1, hp - loss);
    lines.push(`⚠️ Không đủ thực phẩm (cần ${need})! Bạn đói và mất ${loss} máu.`);
    food = 0;
  }

  const day = s.day + 1;
  const next: GameState = {
    ...s,
    day,
    bestDay: Math.max(s.bestDay, day),
    energy: BALANCE.energyPerDay,
    resources: { ...s.resources, food },
    adsToday: {},
  };
  next.hp = clampHp(next, hp);

  const ready = next.plots.filter((p) => p.cropId).length;
  if (ready) lines.push(`🌱 Cây trồng tiếp tục lớn.`);
  lines.push(`☀️ Ngày ${day} bắt đầu. Quái vật mạnh lên...`);
  return { state: next, report: { newDay: day, lines, starved } };
}

export function useMedicineAtBase(s: GameState): Result {
  if (s.run) return fail('Đang trong chuyến đi.');
  if (s.resources.medicine < 1) return fail('Hết thuốc!');
  const max = maxHpOf(s.day);
  if (s.hp >= max) return fail('Máu đã đầy.');
  const heal = Math.round(max * BALANCE.medicineHealPct);
  return ok(
    { ...s, hp: clampHp(s, s.hp + heal), resources: { ...s.resources, medicine: s.resources.medicine - 1 } },
    `💊 Hồi +${heal} máu.`,
  );
}

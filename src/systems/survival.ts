import { BALANCE, maxHpOf } from '@/core/balance';
import { fail, ok, type Result } from '@/core/result';
import { clampHp } from '@/core/stateUtils';
import type { GameState } from '@/core/types';
import { adsLeft, countAd } from './ads';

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

/** Nhân đôi lượng máu hồi khi nghỉ đêm (sau quảng cáo). */
export function doubleRest(s: GameState, restHeal: number): Result {
  if (restHeal <= 0) return fail('Không có gì để nhân đôi.');
  if (adsLeft(s, 'doubleRest') <= 0) return fail('Hết lượt nhân đôi hồi phục hôm nay.');
  return ok({ ...countAd(s, 'doubleRest'), hp: clampHp(s, s.hp + restHeal) }, `✨ Hồi thêm ${restHeal} máu!`);
}

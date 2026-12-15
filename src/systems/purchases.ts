import { DEV_PURCHASES } from '@/core/flags';
import { fail, ok, type Result } from '@/core/result';
import { addResources } from '@/core/stateUtils';
import type { GameState } from '@/core/types';
import { STARTER_PACK, productOf } from '@/data/topup';
import type { PurchaseResult } from '@/services/payments/PaymentService';

/**
 * Cộng hàng sau một giao dịch THÀNH CÔNG. Lớp thanh toán chỉ trả `success` khi cổng/server đã xác nhận;
 * biên lai thử (test) bị từ chối nếu không phải bản DEV → không có đường nhận kim cương miễn phí ở production.
 * Sau này nên chuyển bước này sang server (xác thực biên lai, chống dùng lại, rồi mới cộng).
 */
export function applyPurchase(s: GameState, r: Extract<PurchaseResult, { status: 'success' }>): Result {
  if (r.test && !DEV_PURCHASES) return fail('Giao dịch thử không hợp lệ.');
  const p = productOf(r.productId);
  if (!p) return fail('Gói không tồn tại.');
  const tag = r.test ? ' [TEST]' : '';
  if (p.id === STARTER_PACK.id) {
    if (s.iap.starter) return fail('Gói khởi đầu chỉ mua được một lần.');
    const sp = STARTER_PACK;
    return ok({ ...s, gems: s.gems + sp.gems, gold: s.gold + sp.gold, resources: addResources(s.resources, sp.items), iap: { ...s.iap, starter: true } }, `🎁 ${sp.name}: +${sp.gems} 💎 +${sp.gold} 🪙${tag}`);
  }
  const base = 'gems' in p && 'bonus' in p ? p.gems + p.bonus : 0;
  // Lần mua đầu tiên của mỗi gói kim cương: nhận thưởng gấp đôi.
  const first = !(s.iap.firstBuy ?? []).includes(p.id);
  const g = first ? base * 2 : base;
  return ok({ ...s, gems: s.gems + g, iap: { ...s.iap, firstBuy: first ? [...(s.iap.firstBuy ?? []), p.id] : s.iap.firstBuy } }, `+${g} 💎${first ? ' (×2 lần đầu!)' : ''}${tag}`);
}

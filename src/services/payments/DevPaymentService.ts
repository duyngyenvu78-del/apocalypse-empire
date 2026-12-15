import type { PaymentService, PurchaseResult } from './PaymentService';

/** CHỈ để thử luồng nạp khi phát triển (cờ DEV_PURCHASES). Biên lai luôn đánh dấu test = true. */
export class DevPaymentService implements PaymentService {
  readonly available = true;
  readonly test = true;
  async purchase(productId: string): Promise<PurchaseResult> {
    return { status: 'success', productId, receipt: `TEST-${Date.now().toString(36)}`, test: true };
  }
}

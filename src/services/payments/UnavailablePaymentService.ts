import type { PaymentService, PurchaseResult } from './PaymentService';

/** Bản production hiện tại: chưa có thanh toán thật → không bao giờ trả `success`. */
export class UnavailablePaymentService implements PaymentService {
  readonly available = false;
  readonly test = false;
  async purchase(): Promise<PurchaseResult> {
    return { status: 'unavailable' };
  }
}

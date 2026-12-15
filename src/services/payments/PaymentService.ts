/**
 * Cổng thanh toán. Mọi lần nạp đi qua `purchase()`; UI/logic game không biết nhà cung cấp nào đứng sau.
 * Sau này: viết RealPaymentService (Google Play Billing / App Store / Stripe…) gọi server xác thực biên lai,
 * chỉ trả `success` KHI server đã xác nhận, rồi đổi dòng khởi tạo ở services/index.ts. Server nên là bên cộng kim cương.
 */
export type PurchaseResult =
  | { status: 'success'; productId: string; /** Mã biên lai (server cấp). */ receipt: string; /** true = giao dịch thử (chỉ DEV). */ test: boolean }
  | { status: 'unavailable' }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

export interface PaymentService {
  /** Thanh toán thật có sẵn không (false → UI hiện "Sắp ra mắt"). */
  readonly available: boolean;
  /** Giao dịch thử (chỉ DEV) → UI gắn nhãn TEST. */
  readonly test: boolean;
  purchase(productId: string): Promise<PurchaseResult>;
}

/**
 * Composition root: nơi DUY NHẤT quyết định dùng cài đặt nào của mỗi dịch vụ.
 * Khi gắn Supabase: thay LocalLeaderboardService / OfflineAllianceService / localStorageAdapter bằng bản Supabase.
 */
import { DEV_PURCHASES } from '@/core/flags';
import type { AdPlacement } from '@/core/types';
import { DevPaymentService } from './payments/DevPaymentService';
import type { PaymentService } from './payments/PaymentService';
import { UnavailablePaymentService } from './payments/UnavailablePaymentService';
import { MockAdService } from './ads/MockAdService';
import { LocalLeaderboardService } from './remote/LocalLeaderboardService';
import { OfflineChatService } from './remote/OfflineChatService';
import { OfflineAllianceService } from './remote/OfflineAllianceService';
import { OfflineTerritoryService } from './remote/OfflineTerritoryService';
import { OfflineWorldMapService } from './remote/OfflineWorldMapService';
import type { AllianceService, ChatService, LeaderboardService, TerritoryService, WorldMapService } from './remote/types';
import { saveStorage as saveStorageImpl } from './storage/localStorageAdapter';

export const adService = new MockAdService(3);

/**
 * ĐIỂM DUY NHẤT hiển thị quảng cáo có thưởng. Resolve true chỉ khi xem đủ thời lượng.
 * Thay thân hàm bằng AdMob/Unity Ads SDK; không phải sửa chỗ nào khác.
 */
export async function showRewardedAd(placement: AdPlacement): Promise<boolean> {
  return (await adService.show(placement)).completed;
}
/** Thanh toán: bản production = chưa có ("Sắp ra mắt"); chỉ bản DEV mới có giao dịch thử. Thay bằng cổng thật + xác thực server sau. */
export const paymentService: PaymentService = DEV_PURCHASES ? new DevPaymentService() : new UnavailablePaymentService();
export const leaderboardService: LeaderboardService = new LocalLeaderboardService();
export const allianceService: AllianceService = new OfflineAllianceService();
export const worldMapService: WorldMapService = new OfflineWorldMapService();
export const territoryService: TerritoryService = new OfflineTerritoryService();
export const chatService: ChatService = new OfflineChatService();
export const saveStorage = saveStorageImpl;

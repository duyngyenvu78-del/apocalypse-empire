/**
 * Composition root: nơi DUY NHẤT quyết định dùng cài đặt nào của mỗi dịch vụ.
 * Khi gắn Supabase: thay LocalLeaderboardService / OfflineAllianceService / localStorageAdapter bằng bản Supabase.
 */
import type { AdPlacement } from '@/core/types';
import { MockAdService } from './ads/MockAdService';
import { LocalLeaderboardService } from './remote/LocalLeaderboardService';
import { OfflineChatService } from './remote/OfflineChatService';
import { OfflineAllianceService } from './remote/OfflineAllianceService';
import { OfflineTerritoryService } from './remote/OfflineTerritoryService';
import { OfflineWorldMapService } from './remote/OfflineWorldMapService';
import type { AllianceService, ChatService, LeaderboardService, TerritoryService, WorldMapService } from './remote/types';
import { localStorageAdapter } from './storage/localStorageAdapter';

export const adService = new MockAdService(3);

/**
 * ĐIỂM DUY NHẤT hiển thị quảng cáo có thưởng. Resolve true chỉ khi xem đủ thời lượng.
 * Thay thân hàm bằng AdMob/Unity Ads SDK; không phải sửa chỗ nào khác.
 */
export async function showRewardedAd(placement: AdPlacement): Promise<boolean> {
  return (await adService.show(placement)).completed;
}
export const leaderboardService: LeaderboardService = new LocalLeaderboardService();
export const allianceService: AllianceService = new OfflineAllianceService();
export const worldMapService: WorldMapService = new OfflineWorldMapService();
export const territoryService: TerritoryService = new OfflineTerritoryService();
export const chatService: ChatService = new OfflineChatService();
export const saveStorage = localStorageAdapter;

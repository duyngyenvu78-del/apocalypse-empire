/**
 * Composition root: nơi DUY NHẤT quyết định dùng cài đặt nào của mỗi dịch vụ.
 * Khi gắn Supabase: thay LocalLeaderboardService / OfflineAllianceService / localStorageAdapter bằng bản Supabase.
 */
import { MockAdService } from './ads/MockAdService';
import { LocalLeaderboardService } from './remote/LocalLeaderboardService';
import { OfflineAllianceService } from './remote/OfflineAllianceService';
import type { AllianceService, LeaderboardService } from './remote/types';
import { localStorageAdapter } from './storage/localStorageAdapter';

export const adService = new MockAdService(3);
export const leaderboardService: LeaderboardService = new LocalLeaderboardService();
export const allianceService: AllianceService = new OfflineAllianceService();
export const saveStorage = localStorageAdapter;

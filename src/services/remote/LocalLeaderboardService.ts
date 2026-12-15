import { MOCK } from '@/core/balance';
import { mockHoursElapsed } from './mockClock';
import type { LeaderboardEntry, LeaderboardService } from './types';

const KEY = 'apocalypse-empire.leaderboard';

/** Người chơi bot: điểm tăng dần theo thời gian thực kể từ lần chơi đầu. */
const botEntries = (): LeaderboardEntry[] => {
  const h = mockHoursElapsed();
  const now = Date.now();
  return MOCK.bots.map((b) => {
    const bestDay = Math.floor(b.baseDay + b.dayPerHour * h);
    return { playerId: b.id, name: b.name, bestDay, kills: bestDay * b.killsPerDay, power: Math.round(b.basePower + b.powerPerHour * h), updatedAt: now, frameId: b.frame, characterId: b.character, baseId: b.base };
  });
};

/**
 * Bảng xếp hạng offline: người chơi thật (lưu cục bộ) + bot mock.
 * Khi gắn Supabase chỉ cần viết lớp khác implements LeaderboardService.
 */
export class LocalLeaderboardService implements LeaderboardService {
  async submitScore(entry: LeaderboardEntry): Promise<void> {
    const all = this.read().filter((e) => e.playerId !== entry.playerId);
    all.push(entry);
    try {
      localStorage.setItem(KEY, JSON.stringify(all));
    } catch {
      /* ignore */
    }
  }

  async getTop(limit: number): Promise<LeaderboardEntry[]> {
    return [...this.read(), ...botEntries()].sort((a, b) => (b.power ?? 0) - (a.power ?? 0) || b.bestDay - a.bestDay).slice(0, limit);
  }

  private read(): LeaderboardEntry[] {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? '[]') as LeaderboardEntry[];
    } catch {
      return [];
    }
  }
}

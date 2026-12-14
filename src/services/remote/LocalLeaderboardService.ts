import type { LeaderboardEntry, LeaderboardService } from './types';

const KEY = 'apocalypse-empire.leaderboard';

/** Bảng xếp hạng cục bộ (chỉ chứa chính người chơi) – placeholder cho Supabase. */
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
    return this.read().sort((a, b) => b.bestDay - a.bestDay).slice(0, limit);
  }

  private read(): LeaderboardEntry[] {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? '[]') as LeaderboardEntry[];
    } catch {
      return [];
    }
  }
}

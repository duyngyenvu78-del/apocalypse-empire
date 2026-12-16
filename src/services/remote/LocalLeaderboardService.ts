import { MOCK } from '@/core/balance';
import { mockHoursElapsed } from './mockClock';
import type { LeaderboardEntry, LeaderboardService } from './types';

const KEY = 'apocalypse-empire.leaderboard';

/** Người chơi bot: điểm tăng dần theo thời gian thực kể từ lần chơi đầu. */
const botEntries = (): LeaderboardEntry[] => {
  const h = mockHoursElapsed();
  const now = Date.now();
  type Bot = { id: string; name: string; baseDay: number; dayPerHour: number; killsPerDay: number; frame: string; character: string; base: string; basePower: number; powerPerHour: number };
  const mk = (b: Bot): LeaderboardEntry => {
    const bestDay = Math.floor(b.baseDay + b.dayPerHour * h);
    return { playerId: b.id, name: b.name, bestDay, kills: bestDay * b.killsPerDay, power: Math.round(b.basePower + b.powerPerHour * h), level: Math.max(1, Math.round(bestDay * 1.1)), updatedAt: now, frameId: b.frame, characterId: b.character, baseId: b.base };
  };
  // Bot phụ sinh theo công thức để BXH đủ Top 50 (xác định, không ngẫu nhiên).
  const NAMES = ['Sói Đơn Độc', 'Bóng Đêm', 'Thợ Săn Zombie', 'Mũi Tên Đỏ', 'Pháo Đài', 'Lính Đánh Thuê', 'Cú Đêm', 'Rắn Độc', 'Đại Bàng', 'Sắt Vụn', 'Hỏa Long', 'Gấu Xám', 'Kỳ Lân', 'Báo Đen'];
  const extra = Array.from({ length: 44 }, (_, i): Bot => ({
    id: `bx${i}`, name: `${NAMES[i % NAMES.length]} ${10 + ((i * 7) % 89)}`, baseDay: 3 + ((43 - i) * 0.5), dayPerHour: 0.03 + (43 - i) * 0.002, killsPerDay: 10 + (i % 9),
    frame: 'frame_none', character: i % 3 === 0 ? 'char_hunter' : i % 3 === 1 ? 'char_medic' : 'char_default', base: 'base_bunker', basePower: 120 + (43 - i) * 22, powerPerHour: 1 + (43 - i) * 0.15,
  }));
  return [...(MOCK.bots as readonly Bot[]), ...extra].map(mk);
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

  /** Người chơi lân cận: ưu tiên người chơi thật khác (lưu cục bộ), bổ sung bot ở giữa BXH; kết quả ổn định giữa các lần mở. */
  async getNeighbors(playerId: string, limit: number): Promise<LeaderboardEntry[]> {
    const top = (await this.getTop(50)).filter((e) => e.playerId !== playerId);
    const real = top.filter((e) => !e.playerId.startsWith('bx') && !e.playerId.startsWith('bot'));
    const mid = top.filter((e) => !real.includes(e)).slice(2, 2 + Math.max(limit, 3));
    return [...real, ...mid].slice(0, limit);
  }

  private read(): LeaderboardEntry[] {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? '[]') as LeaderboardEntry[];
    } catch {
      return [];
    }
  }
}

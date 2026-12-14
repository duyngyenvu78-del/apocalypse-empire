import { MOCK } from '@/core/balance';
import { mockHoursElapsed } from './mockClock';
import type { Alliance, AllianceService } from './types';

const KEY = 'apocalypse-empire.alliance';
interface Store { custom: { id: string; name: string; owner: string; createdH: number }[]; member: Record<string, string> }

const read = (): Store => {
  try {
    return { custom: [], member: {}, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Store>) };
  } catch {
    return { custom: [], member: {} };
  }
};
const write = (s: Store) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
};

/**
 * Liên minh offline (mock): liên minh bot có điểm tăng dần + liên minh người chơi tự lập, lưu cục bộ.
 * Cùng interface AllianceService nên sau này thay bằng bản Supabase mà UI không đổi.
 */
export class OfflineAllianceService implements AllianceService {
  readonly available = true;

  private all(): Alliance[] {
    const h = mockHoursElapsed();
    const st = read();
    const count = (id: string, base: number) => base + Object.values(st.member).filter((a) => a === id).length;
    const bots = MOCK.alliances.map((a) => ({ id: a.id, name: a.name, memberCount: count(a.id, a.members), score: Math.floor(a.baseScore + a.scorePerHour * h) }));
    const mine = st.custom.map((c) => ({
      id: c.id, name: c.name, memberCount: count(c.id, 0),
      score: Math.floor(((h - c.createdH) / 24) * MOCK.playerAllianceScorePerDay * count(c.id, 0)),
    }));
    return [...bots, ...mine].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }

  async list(): Promise<Alliance[]> {
    return this.all();
  }
  async current(playerId: string): Promise<Alliance | null> {
    const id = read().member[playerId];
    return this.all().find((a) => a.id === id) ?? null;
  }
  async create(playerId: string, name: string): Promise<Alliance> {
    const n = name.trim().slice(0, 24);
    if (n.length < 3) throw new Error('Tên liên minh cần ít nhất 3 ký tự.');
    if (this.all().some((a) => a.name.toLowerCase() === n.toLowerCase())) throw new Error('Tên liên minh đã tồn tại.');
    const st = read();
    const id = `me_${Date.now().toString(36)}`;
    st.custom.push({ id, name: n, owner: playerId, createdH: mockHoursElapsed() });
    st.member[playerId] = id;
    write(st);
    return this.all().find((a) => a.id === id)!;
  }
  async join(playerId: string, allianceId: string): Promise<void> {
    if (!this.all().some((a) => a.id === allianceId)) throw new Error('Liên minh không tồn tại.');
    const st = read();
    st.member[playerId] = allianceId;
    write(st);
  }
  async leave(playerId: string): Promise<void> {
    const st = read();
    delete st.member[playerId];
    write(st);
  }
}

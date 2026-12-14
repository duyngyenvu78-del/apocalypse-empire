/**
 * Hợp đồng cho các tính năng online (Liên minh, Bảng xếp hạng).
 * MVP dùng bản Local/Offline; khi gắn Supabase chỉ cần viết lớp mới implements các interface này.
 *
 * Gợi ý bảng Supabase:
 *   leaderboard(player_id uuid pk, name text, best_day int, kills int, updated_at timestamptz)
 *   alliances(id uuid pk, name text unique, owner_id uuid, created_at)
 *   alliance_members(alliance_id fk, player_id fk, role text, joined_at)
 */
export interface LeaderboardEntry {
  playerId: string;
  name: string;
  bestDay: number;
  kills: number;
  updatedAt: number;
  /** Trang trí đang mặc (để hiển thị khung avatar/skin ở BXH). Cột Supabase: frame_id, character_id, base_id. */
  frameId?: string;
  characterId?: string;
  baseId?: string;
}

export interface LeaderboardService {
  submitScore(entry: LeaderboardEntry): Promise<void>;
  getTop(limit: number): Promise<LeaderboardEntry[]>;
}

/** Điểm trên bản đồ thế giới. Khi gắn Supabase: bảng world_pois(id, kind, name, x, y, owner_id, alliance_id). */
export interface WorldMapService {
  getPois(): Promise<readonly import('@/data/worldMap').Poi[]>;
}

export interface Alliance {
  id: string;
  name: string;
  memberCount: number;
  /** Điểm liên minh (mock: tăng dần theo thời gian). */
  score?: number;
}

export interface AllianceService {
  readonly available: boolean;
  list(): Promise<Alliance[]>;
  current(playerId: string): Promise<Alliance | null>;
  create(playerId: string, name: string): Promise<Alliance>;
  join(playerId: string, allianceId: string): Promise<void>;
  leave(playerId: string): Promise<void>;
}

export interface BotScore { id: string; name: string; score: number }

/**
 * Điểm các liên minh bot cho từng điểm chiến lược trong một tuần (pointId → danh sách).
 * Khi gắn Supabase: bảng territory_contrib(week_id, point_id, alliance_id, score) cộng dồn từ mọi người chơi.
 */
export interface TerritoryService {
  board(weekId: number, now?: number): Promise<Record<string, BotScore[]>>;
}

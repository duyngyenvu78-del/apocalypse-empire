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
  /** Sức mạnh (xếp hạng). */
  power?: number;
  /** Cấp người chơi. */
  level?: number;
  updatedAt: number;
  /** Trang trí đang mặc (để hiển thị khung avatar/skin ở BXH). Cột Supabase: frame_id, character_id, base_id. */
  frameId?: string;
  characterId?: string;
  baseId?: string;
  /** Ảnh đại diện (chỉ URL https ngắn; ảnh data: giữ cục bộ, không đẩy lên BXH). */
  avatarUrl?: string;
}

export interface LeaderboardService {
  submitScore(entry: LeaderboardEntry): Promise<void>;
  getTop(limit: number): Promise<LeaderboardEntry[]>;
  /** Người chơi lân cận (không gồm chính mình) để hiện nhà của họ trên bản đồ. Supabase: lấy theo hạng gần nhất. */
  getNeighbors(playerId: string, limit: number): Promise<LeaderboardEntry[]>;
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

/* ============================ CHAT / XÃ HỘI ============================ */
export type ChatChannel = 'world' | 'alliance' | 'friend';

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  /** Phòng chat: 'world' | allianceId | friendId. Cột Supabase: thread_id. */
  threadId: string;
  senderId: string;
  senderName: string;
  frameId?: string;
  characterId?: string;
  /** Cấp hiển thị = ngày sinh tồn tốt nhất. */
  level?: number;
  /** Chức vụ trong liên minh (kênh Liên minh). */
  role?: string;
  text: string;
  ts: number;
  /** Thông báo hệ thống (dọn tổ quái, đóng góp điểm...). */
  system?: boolean;
}

/** Danh tính người gửi (lấy từ hồ sơ người chơi). */
export interface ChatIdentity {
  playerId: string;
  name: string;
  frameId?: string;
  characterId?: string;
  level: number;
  /** Chức vụ trong liên minh hiện tại (nếu có). */
  role?: string;
}

export interface Friend {
  id: string;
  name: string;
  frameId?: string;
  characterId?: string;
  level: number;
  online: boolean;
}

/**
 * Chat theo phòng. MVP: OfflineChatService (bot + localStorage).
 * Gắn Supabase: history = select từ bảng messages; send = insert (RLS + giới hạn tốc độ phía server);
 * subscribe = supabase.channel(threadId).on('postgres_changes', INSERT, ...) (Realtime).
 *   messages(id uuid pk, channel text, thread_id text, sender_id uuid, text text, system bool, created_at timestamptz)
 *   friendships(player_id, friend_id, status)
 */
export interface ChatService {
  history(channel: ChatChannel, threadId: string, limit?: number): Promise<ChatMessage[]>;
  /** Ném Error (tiếng Việt) nếu rỗng, quá dài, lặp lại hoặc gửi quá nhanh (cooldown). */
  send(me: ChatIdentity, channel: ChatChannel, threadId: string, text: string): Promise<ChatMessage>;
  /** Nhận tin mới theo thời gian thực của một phòng; trả về hàm hủy đăng ký. */
  subscribe(channel: ChatChannel, threadId: string, onMessage: (m: ChatMessage) => void): () => void;
  /** Đăng thông báo hệ thống vào phòng (liên minh). */
  postSystem(channel: ChatChannel, threadId: string, text: string): void;
  friends(): Promise<Friend[]>;
  /** Thành viên (bot) của một liên minh, kèm trạng thái online. */
  allianceRoster(allianceId: string): Promise<Friend[]>;
  /** Thời gian chờ còn lại (ms) trước khi gửi tiếp được. */
  cooldownLeft(playerId: string): number;
}

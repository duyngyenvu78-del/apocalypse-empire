import { CHAT, MOCK } from '@/core/balance';
import { mockHoursElapsed } from './mockClock';
import type { ChatChannel, ChatIdentity, ChatMessage, ChatService, Friend } from './types';

const KEY = 'apocalypse-empire.chat';
type Store = Record<string, ChatMessage[]>; // `${channel}:${threadId}` → tin nhắn

const room = (c: ChatChannel, t: string) => `${c}:${t}`;
const read = (): Store => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Store; } catch { return {}; }
};
const write = (s: Store) => {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
let seq = 0;
const newId = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

const WORLD_LINES = [
  'Ai có thuốc dư không, mình đổi phế liệu!', 'Đêm qua rào mình suýt vỡ, may có tháp súng 😅', 'Tổ quái khu y tế khó thật đấy',
  'Tìm liên minh hoạt động, ai nhận mình với?', 'Mới lên Ngày mới, quái mạnh hẳn ra', 'Có ai thấy rương ở khu công nghiệp chưa?',
  'Nhớ tiếp tế điểm chiến lược trước khi hết tuần nhé', 'Khung lửa nhìn đẹp quá, đáng mua!', 'Chúc cả server sống sót qua đêm nay 🌙',
  'Hết đạn rồi, ai chỉ chỗ farm với', 'Bệnh viện Trung tâm đang bị Hội Tro Tàn dẫn điểm', 'Trồng ngô lời hơn khoai, thử đi mọi người',
  'Mình vừa dọn xong tổ quái cấp 3 😎', 'Nhiên liệu cho máy phát điện tốn ghê', 'Chào buổi tối cả nhà!',
];
const ALLIANCE_LINES = [
  'Mọi người nhớ góp điểm cho điểm chiến lược nhé', 'Đêm nay mình canh hướng Bắc', 'Ai còn dư thuốc thì tiếp tế giúp với',
  'Tuần này mình phải giữ được Nhà máy điện!', 'Cảm ơn các bạn đã dọn tổ hôm qua 👍', 'Sắp hết tuần, cố lên cả đội!',
  'Mình đang đi dọn tổ khu dân cư', 'Có ai đổi khung ở chợ liên minh chưa?',
];
const FRIEND_REPLIES = [
  'Ok bạn nhé!', 'Haha được đó 😄', 'Để mình xem rồi báo lại', 'Hôm nay mình vừa sống sót qua đêm khó lắm', 'Cùng cố gắng nha!',
  'Đang bận đi dọn tổ, lát nói chuyện tiếp', 'Cảm ơn bạn!', 'Mình cũng đang nghĩ vậy 👍',
];

const INVITE_REPLIES = [
  'Mình nhận kèo! Đợi mình chuẩn bị đạn 🔫', 'Ok đi cùng, cho mình 1 phút nhé', 'Được đó, chia đồ công bằng nha 😎',
  'Mình đang rảnh, xuất phát luôn!', 'Để mình mang thêm thuốc, đi thôi 💊', 'Nghe hấp dẫn đấy, tính mình một suất',
];
interface Sender { id: string; name: string; frameId: string; characterId: string; level: number }
const bots = (): Sender[] => {
  const h = mockHoursElapsed();
  return MOCK.bots.map((b) => ({ id: b.id, name: b.name, frameId: b.frame, characterId: b.character, level: Math.floor(b.baseDay + b.dayPerHour * h) }));
};

/** Thành viên bot của một liên minh: lấy 4 bot xoay vòng theo id; người đầu = Chỉ huy, kế = Phó chỉ huy. */
const allianceMembers = (allianceId: string): (Sender & { role: string })[] => {
  const all = bots();
  let hash = 0;
  for (const ch of allianceId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return Array.from({ length: 4 }, (_, i) => {
    const b = all[(hash + i) % all.length]!;
    return { ...b, role: CHAT.allianceRoles[Math.min(i, 2)]! };
  });
};

const friendList = (): Friend[] => {
  const slot = Math.floor(Date.now() / 600_000); // trạng thái online đổi mỗi 10 phút, ổn định trong lúc xem
  return bots().map((b, i) => ({ id: b.id, name: b.name, frameId: b.frameId, characterId: b.characterId, level: b.level, online: (slot * 7 + i * 5) % 10 < 6 }));
};

/**
 * Chat offline: bot tự nhắn khi có người đang nghe (subscribe), bạn bè trả lời 1-1, lưu cục bộ trong localStorage.
 * Cùng interface ChatService nên sau này thay bằng bản Supabase Realtime mà UI không đổi.
 */
export class OfflineChatService implements ChatService {
  private subs = new Map<string, Set<(m: ChatMessage) => void>>();
  private lastSent = new Map<string, { at: number; text: string }>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  private append(m: ChatMessage): void {
    const st = read(), k = room(m.channel, m.threadId);
    st[k] = [...(st[k] ?? []), m].slice(-CHAT.keep);
    write(st);
    this.subs.get(k)?.forEach((cb) => cb(m));
  }

  async history(channel: ChatChannel, threadId: string, limit = 50): Promise<ChatMessage[]> {
    const k = room(channel, threadId);
    let msgs = read()[k] ?? [];
    if (msgs.length === 0 && channel !== 'friend') {
      // Lần đầu: gieo vài tin cũ để phòng không trống.
      const now = Date.now();
      msgs = Array.from({ length: 5 }, (_, i) => this.botMessage(channel, threadId, now - (5 - i) * 90_000)).filter((m): m is ChatMessage => !!m);
      const st = read(); st[k] = msgs; write(st);
    }
    return msgs.slice(-limit);
  }

  cooldownLeft(playerId: string): number {
    const l = this.lastSent.get(playerId);
    return l ? Math.max(0, CHAT.cooldownMs - (Date.now() - l.at)) : 0;
  }

  async send(me: ChatIdentity, channel: ChatChannel, threadId: string, raw: string): Promise<ChatMessage> {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text) throw new Error('Tin nhắn trống.');
    if (text.length > CHAT.maxLen) throw new Error(`Tối đa ${CHAT.maxLen} ký tự.`);
    const wait = this.cooldownLeft(me.playerId);
    if (wait > 0) throw new Error(`Gửi chậm lại: chờ ${Math.ceil(wait / 1000)} giây.`);
    if (this.lastSent.get(me.playerId)?.text === text) throw new Error('Đừng gửi lặp lại tin nhắn.');
    this.lastSent.set(me.playerId, { at: Date.now(), text });
    const m: ChatMessage = {
      id: newId(), channel, threadId, senderId: me.playerId, senderName: me.name, frameId: me.frameId, characterId: me.characterId,
      level: me.level, role: channel === 'alliance' ? me.role ?? 'Thành viên' : undefined, text, ts: Date.now(),
    };
    this.append(m);
    if (channel === 'alliance' && text.startsWith(CHAT.invitePrefix)) {
      // Thành viên bot nhận kèo sau vài giây.
      const crew = allianceMembers(threadId).slice(0, 1 + Math.floor(Math.random() * 3));
      crew.forEach((b, i) => setTimeout(() => this.append({
        id: newId(), channel, threadId, senderId: b.id, senderName: b.name, frameId: b.frameId, characterId: b.characterId,
        level: b.level, role: b.role, text: pick(INVITE_REPLIES), ts: Date.now(),
      }), rnd(2000, 4000) + i * 1800));
    }
    if (channel === 'friend') {
      const f = friendList().find((x) => x.id === threadId);
      if (f?.online) {
        setTimeout(() => this.append({ id: newId(), channel, threadId, senderId: f.id, senderName: f.name, frameId: f.frameId, characterId: f.characterId, level: f.level, text: pick(FRIEND_REPLIES), ts: Date.now() }), rnd(...CHAT.replyMs));
      }
    }
    return m;
  }

  postSystem(channel: ChatChannel, threadId: string, text: string): void {
    this.append({ id: newId(), channel, threadId, senderId: 'system', senderName: 'Hệ thống', text, ts: Date.now(), system: true });
  }

  subscribe(channel: ChatChannel, threadId: string, onMessage: (m: ChatMessage) => void): () => void {
    const k = room(channel, threadId);
    if (!this.subs.has(k)) this.subs.set(k, new Set());
    this.subs.get(k)!.add(onMessage);
    this.schedule();
    return () => {
      const set = this.subs.get(k);
      set?.delete(onMessage);
      if (set && set.size === 0) this.subs.delete(k);
      if (this.subs.size === 0 && this.timer) { clearTimeout(this.timer); this.timer = null; }
    };
  }

  async allianceRoster(allianceId: string): Promise<Friend[]> {
    const slot = Math.floor(Date.now() / 600_000);
    return allianceMembers(allianceId).map((m, i) => ({ id: m.id, name: m.name, frameId: m.frameId, characterId: m.characterId, level: m.level, online: (slot * 7 + i * 5 + 3) % 10 < 7 }));
  }

  async friends(): Promise<Friend[]> {
    return friendList();
  }

  /** Bot tự nhắn: chỉ vào phòng thế giới/liên minh đang có người nghe (bạn bè chỉ trả lời khi được nhắn). */
  private botMessage(channel: ChatChannel, threadId: string, ts = Date.now()): ChatMessage | null {
    if (channel === 'world') {
      const b = pick(bots());
      return { id: newId(), channel, threadId, senderId: b.id, senderName: b.name, frameId: b.frameId, characterId: b.characterId, level: b.level, text: pick(WORLD_LINES), ts };
    }
    if (channel === 'alliance') {
      const m = pick(allianceMembers(threadId));
      if (Math.random() < 0.3) {
        const pts = 5 * (1 + Math.floor(Math.random() * 4));
        const text = Math.random() < 0.5 ? `🚩 ${m.name} vừa dọn tổ quái, +${pts} điểm đóng góp` : `🏛️ ${m.name} tiếp tế điểm chiến lược, +${pts * 2} điểm`;
        return { id: newId(), channel, threadId, senderId: 'system', senderName: 'Hệ thống', text, ts, system: true };
      }
      return { id: newId(), channel, threadId, senderId: m.id, senderName: m.name, frameId: m.frameId, characterId: m.characterId, level: m.level, role: m.role, text: pick(ALLIANCE_LINES), ts };
    }
    return null;
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const keys = [...this.subs.keys()].filter((k) => !k.startsWith('friend:'));
      if (keys.length) {
        const k = pick(keys), i = k.indexOf(':');
        const m = this.botMessage(k.slice(0, i) as ChatChannel, k.slice(i + 1));
        if (m) this.append(m);
      }
      if (this.subs.size) this.schedule();
    }, rnd(...CHAT.botEveryMs));
  }
}

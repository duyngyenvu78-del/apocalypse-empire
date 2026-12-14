import { useCallback, useEffect, useRef, useState } from 'react';
import { CHAT } from '@/core/balance';
import { chatService } from '@/services';
import type { ChatChannel, ChatIdentity, ChatMessage, Friend } from '@/services/remote/types';
import { useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { Avatar } from './Avatar';

const hhmm = (ts: number) => new Date(ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/** Tải lịch sử + nhận tin mới của một phòng chat. */
function useRoom(channel: ChatChannel, threadId: string | null): ChatMessage[] {
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  useEffect(() => {
    setMsgs([]);
    if (!threadId) return;
    let alive = true;
    const add = (m: ChatMessage) => setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m].slice(-CHAT.keep)));
    // Đăng ký trước khi tải lịch sử để không lọt tin; add() tự khử trùng.
    const off = chatService.subscribe(channel, threadId, (m) => alive && add(m));
    void chatService.history(channel, threadId).then((h) => alive && setMsgs((cur) => {
      const ids = new Set(h.map((x) => x.id));
      return [...h, ...cur.filter((x) => !ids.has(x.id))].sort((a, b) => a.ts - b.ts);
    }));
    return () => { alive = false; off(); };
  }, [channel, threadId]);
  return msgs;
}

function MessageList({ msgs, meId }: { msgs: ChatMessage[]; meId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }, [msgs.length]);
  return (
    <div className="chat-list" ref={ref}>
      {msgs.length === 0 && <p className="muted" style={{ textAlign: 'center' }}>Chưa có tin nhắn.</p>}
      {msgs.map((m) =>
        m.system ? (
          <div className="chat-sys" key={m.id}>{m.text} <span>{hhmm(m.ts)}</span></div>
        ) : (
          <div className={`chat-msg ${m.senderId === meId ? 'mine' : ''}`} key={m.id}>
            <Avatar frameId={m.frameId} characterId={m.characterId} size={32} />
            <div className="chat-body">
              <div className="chat-head">
                <b>{m.senderName}</b>
                {m.role && <span className="badge" style={{ color: m.role === 'Chỉ huy' ? 'var(--gold)' : 'var(--accent)' }}>{m.role}</span>}
                {m.level != null && <span className="muted">Ngày {m.level}</span>}
                <span className="muted chat-time">{hhmm(m.ts)}</span>
              </div>
              <div className="chat-text">{m.text}</div>
            </div>
          </div>
        ))}
    </div>
  );
}

function Composer({ channel, threadId, me }: { channel: ChatChannel; threadId: string; me: ChatIdentity }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [cool, setCool] = useState(0);
  useEffect(() => {
    if (cool <= 0) return;
    const t = setTimeout(() => setCool(chatService.cooldownLeft(me.playerId)), 250);
    return () => clearTimeout(t);
  }, [cool, me.playerId]);
  const send = () => {
    if (!text.trim() || cool > 0) return;
    chatService.send(me, channel, threadId, text)
      .then(() => { setText(''); setErr(''); setCool(chatService.cooldownLeft(me.playerId)); })
      .catch((e: Error) => setErr(e.message));
  };
  return (
    <div className="chat-compose">
      {err && <div className="small" style={{ color: '#ffb0a6' }}>{err}</div>}
      <div className="row">
        <input className="input" placeholder="Nhập tin nhắn…" maxLength={CHAT.maxLen} value={text}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
        <button className="btn primary sm" disabled={!text.trim() || cool > 0} onClick={send}>
          {cool > 0 ? `${Math.ceil(cool / 1000)}s` : 'Gửi'}
        </button>
      </div>
    </div>
  );
}

function FriendChat({ me }: { me: ChatIdentity }) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [sel, setSel] = useState<Friend | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () => void chatService.friends().then((f) => alive && setFriends(f));
    load();
    const t = setInterval(load, 30_000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const msgs = useRoom('friend', sel?.id ?? null);
  if (!sel) {
    const sorted = [...friends].sort((a, b) => Number(b.online) - Number(a.online));
    return (
      <div className="chat-list">
        {sorted.map((f) => (
          <button className="chat-friend" key={f.id} onClick={() => setSel(f)}>
            <Avatar frameId={f.frameId} characterId={f.characterId} size={36} />
            <span className="grow" style={{ textAlign: 'left' }}><b>{f.name}</b><span className="muted"> · Ngày {f.level}</span></span>
            <span className={`dot-status ${f.online ? 'on' : ''}`} />
            <span className="muted">{f.online ? 'Online' : 'Offline'}</span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <>
      <div className="chat-sub">
        <button className="btn ghost sm" onClick={() => setSel(null)}>←</button>
        <b>{sel.name}</b><span className={`dot-status ${sel.online ? 'on' : ''}`} />
        <span className="muted">{sel.online ? 'Online' : 'Offline – sẽ trả lời khi online'}</span>
      </div>
      <MessageList msgs={msgs} meId={me.playerId} />
      <Composer channel="friend" threadId={sel.id} me={me} />
    </>
  );
}

/** Khung chat 3 kênh. `compact` = bản nổi gọn ở góc màn hình. */
export function ChatPanel({ compact = false }: { compact?: boolean }) {
  const [ch, setCh] = useState<ChatChannel>('world');
  const target = useUiStore((s) => s.chatTarget);
  useEffect(() => { if (target.n > 0) setCh(target.channel); }, [target]);
  const playerId = useGame((g) => g.profile.playerId);
  const name = useGame((g) => g.profile.name);
  const frame = useGame((g) => g.cosmetics.equipped.frame);
  const character = useGame((g) => g.cosmetics.equipped.character);
  const level = useGame((g) => g.bestDay);
  const allianceId = useGame((g) => g.territory.allianceId);
  const me: ChatIdentity = { playerId, name, frameId: frame, characterId: character, level, role: allianceId?.startsWith('me_') ? 'Chỉ huy' : 'Thành viên' };
  const thread = ch === 'world' ? 'world' : ch === 'alliance' ? allianceId : null;
  const msgs = useRoom(ch === 'friend' ? 'world' : ch, ch === 'friend' ? null : thread);
  const pick = useCallback((c: ChatChannel) => setCh(c), []);
  return (
    <div className={`chat ${compact ? 'compact' : ''}`}>
      <div className="seg" style={{ marginBottom: 6 }}>
        <button className={ch === 'world' ? 'on' : ''} onClick={() => pick('world')}>🌍 Thế giới</button>
        <button className={ch === 'alliance' ? 'on' : ''} onClick={() => pick('alliance')}>🏴 Liên minh</button>
        <button className={ch === 'friend' ? 'on' : ''} onClick={() => pick('friend')}>👥 Bạn bè</button>
      </div>
      {ch === 'friend' ? (
        <FriendChat me={me} />
      ) : !thread ? (
        <p className="muted" style={{ textAlign: 'center', padding: 16 }}>Bạn chưa có liên minh. Vào tab Xã hội → Liên minh để lập hoặc gia nhập.</p>
      ) : (
        <>
          <MessageList msgs={msgs} meId={playerId} />
          <Composer channel={ch} threadId={thread} me={me} />
        </>
      )}
    </div>
  );
}

/** Nút chat nổi + khung gọn ở góc màn hình. */
export function ChatFab({ open, setOpen }: { open: boolean; setOpen: (o: boolean) => void }) {
  return (
    <>
      {open && (
        <div className="chat-float card">
          <div className="row between" style={{ marginBottom: 6 }}>
            <b>💬 Chat</b>
            <button className="btn ghost sm" aria-label="Đóng chat" onClick={() => setOpen(false)}>✕</button>
          </div>
          <ChatPanel compact />
        </div>
      )}
      {!open && <button className="chat-fab" aria-label="Mở chat" onClick={() => setOpen(true)}>💬</button>}
    </>
  );
}

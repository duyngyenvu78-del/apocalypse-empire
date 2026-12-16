import { useCallback, useEffect, useState } from 'react';
import { levelOfXp } from '@/core/balance';
import { leaderboardEntryOf, powerOf } from '@/systems/survivors';
import { allianceService, leaderboardService } from '@/services';
import type { Alliance, LeaderboardEntry } from '@/services/remote/types';
import { useGame, useGameStore } from '@/store/gameStore';
import { AllianceMarket } from '../components/AllianceMarket';
import { Avatar } from '../components/Avatar';
import { ChatPanel } from '../components/ChatPanel';
import { fmt } from '../format';

function Leaderboard() {
  const me = useGame((g) => g.profile.playerId);
  const [rows, setRows] = useState<LeaderboardEntry[]>([]);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      // Đẩy điểm hiện tại lên trước để hồ sơ/khung/skin luôn mới nhất.
      await leaderboardService.submitScore(leaderboardEntryOf(useGameStore.getState().game));
      const top = await leaderboardService.getTop(50);
      if (alive) setRows(top);
    };
    void load();
    const t = setInterval(() => void load(), 30_000);
    return () => { alive = false; clearInterval(t); };
  }, []);
  const g = useGame((s) => s);
  const myIdx = rows.findIndex((e) => e.playerId === me);
  const podium = [rows[1], rows[0], rows[2]]; // Bạc – Vàng – Đồng (Top 1 ở giữa)
  const place = [2, 1, 3];
  const medal = ['🥈', '🥇', '🥉'];
  /** Người chơi thật: ảnh tài khoản + trang phục đang mặc; người khác/bot: ảnh (nếu có) hoặc chân dung nhân vật. */
  const ava = (e: LeaderboardEntry, size: number) => e.playerId === me
    ? <Avatar frameId={g.cosmetics.equipped.frame} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} imageUrl={g.profile.avatarUrl} female={g.profile.gender === 'female'} own size={size} />
    : <Avatar frameId={e.frameId} characterId={e.characterId} imageUrl={e.avatarUrl} size={size} />;
  const lvOf = (e: LeaderboardEntry) => e.level ?? Math.max(1, Math.round(e.bestDay * 1.1));
  return (
    <>
      <div className="podium">
        {podium.map((e, i) => e && (
          <div key={e.playerId} className={`pod p${place[i]} ${e.playerId === me ? 'me' : ''}`}>
            <span className="pod-medal">{medal[i]}</span>
            {ava(e, place[i] === 1 ? 72 : 56)}
            <b className="pod-name">{e.name}</b>
            <span className="muted">⭐ Cấp {lvOf(e)}</span>
            <span className="power">💪 {fmt(e.power ?? 0)}</span>
            <span className="muted">📅 {e.bestDay} ngày</span>
            <div className="pod-base">{place[i]}</div>
          </div>
        ))}
      </div>
      <div className="card" style={{ padding: '4px 12px' }}>
        {rows.slice(3).map((e, i) => (
          <div className={`item rank-row ${e.playerId === me ? 'me' : ''}`} key={e.playerId}>
            <span className="rank-no">{i + 4}</span>
            {ava(e, 42)}
            <div className="grow">
              <b>{e.name}</b>{e.playerId === me && <span className="muted"> · bạn</span>}
              <div className="muted">⭐ Cấp {lvOf(e)} · <span className="power">💪 {fmt(e.power ?? 0)}</span></div>
            </div>
            <b style={{ color: 'var(--accent)' }}>Ngày {e.bestDay}</b>
          </div>
        ))}
        {rows.length === 0 && <div className="empty">Đang tải bảng xếp hạng…</div>}
      </div>
      {rows.length > 0 && (
        <div className="rank-pin">
          <span className="rank-no">{myIdx >= 0 ? `#${myIdx + 1}` : '50+'}</span>
          <Avatar frameId={g.cosmetics.equipped.frame} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} imageUrl={g.profile.avatarUrl} female={g.profile.gender === 'female'} own size={38} />
          <div className="grow"><b>{g.profile.name}</b> <span className="muted">· Bạn</span><div className="muted">⭐ Cấp {levelOfXp(g.xp).level} · 💪 {fmt(powerOf(g))}</div></div>
          <b style={{ color: 'var(--accent)' }}>Ngày {g.bestDay}</b>
        </div>
      )}
    </>
  );
}

function Alliances() {
  const g = useGame((s) => s);
  const playerId = g.profile.playerId;
  const [list, setList] = useState<Alliance[]>([]);
  const [mine, setMine] = useState<Alliance | null>(null);
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const refresh = useCallback(async () => {
    setList(await allianceService.list());
    setMine(await allianceService.current(playerId));
  }, [playerId]);
  useEffect(() => {
    void refresh();
    const t = setInterval(() => void refresh(), 20_000);
    return () => clearInterval(t);
  }, [refresh]);
  const run = (fn: () => Promise<unknown>) => fn().then(() => setErr('')).catch((e: Error) => setErr(e.message)).finally(() => void refresh());

  return (
    <>
      <div className="card">
        <div className="who">
          <Avatar frameId={g.cosmetics.equipped.frame} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} imageUrl={g.profile.avatarUrl} female={g.profile.gender === 'female'} own size={48} />
          <div className="grow">
            <b>{g.profile.name}</b>
            <div className="muted">{mine ? `Liên minh: ${mine.name}` : 'Chưa có liên minh'}</div>
          </div>
          {mine && <button className="btn sm ghost" onClick={() => void run(() => allianceService.leave(playerId))}>Rời</button>}
        </div>
        {!mine && (
          <div className="row" style={{ marginTop: 10 }}>
            <input className="input" placeholder="Tên liên minh mới" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn primary sm" onClick={() => void run(async () => { await allianceService.create(playerId, name); setName(''); })}>Lập</button>
          </div>
        )}
        {err && <div className="small" style={{ color: '#ffb0a6', marginTop: 6 }}>{err}</div>}
      </div>
      <h2 className="section">Bảng xếp hạng liên minh</h2>
      <div className="card" style={{ padding: '4px 12px' }}>
        {list.map((a, i) => (
          <div className={`item rank-row ${mine?.id === a.id ? 'me' : ''}`} key={a.id}>
            <span className="rank-no">{i + 1}</span>
            <div className="icon-lg">🏴</div>
            <div className="grow">
              <b>{a.name}</b>
              <div className="muted">👥 {a.memberCount} thành viên · ⭐ {fmt(a.score ?? 0)}</div>
            </div>
            {mine?.id !== a.id && !mine && <button className="btn sm primary" onClick={() => void run(() => allianceService.join(playerId, a.id))}>Gia nhập</button>}
            {mine?.id === a.id && <span className="badge" style={{ color: 'var(--accent)' }}>Của bạn</span>}
          </div>
        ))}
      </div>
    </>
  );
}

export function SocialScreen() {
  const [tab, setTab] = useState<'rank' | 'alliance' | 'chat' | 'market'>('rank');
  return (
    <>
      <div className="seg">
        <button className={tab === 'rank' ? 'on' : ''} onClick={() => setTab('rank')}>🏆 Cá nhân</button>
        <button className={tab === 'alliance' ? 'on' : ''} onClick={() => setTab('alliance')}>🏴 Liên minh</button>
        <button className={tab === 'chat' ? 'on' : ''} onClick={() => setTab('chat')}>💬 Chat</button>
        <button className={tab === 'market' ? 'on' : ''} onClick={() => setTab('market')}>🛍️ Chợ</button>
      </div>
      <p className="muted" style={{ marginTop: -4 }}>Dữ liệu mô phỏng offline (bot tăng điểm theo thời gian); sau này nối máy chủ Supabase.</p>
      {tab === 'rank' && <Leaderboard />}
      {tab === 'alliance' && <Alliances />}
      {tab === 'chat' && <ChatPanel />}
      {tab === 'market' && <AllianceMarket />}
    </>
  );
}

import { useEffect, useState, useSyncExternalStore } from 'react';
import { isMuted, setMuted, subscribeMuted } from '@/audio/audio';
import { GAME_TIMEZONE, secToNextDay, zonedParts } from '@/systems/clock';
import { myAllianceName } from '@/systems/territory';
import { getCosmetic } from '@/data/cosmetics';
import { useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { cloudEnabled, currentUser, isGuest, linkEmail, linkGoogle, signOutKeepSave } from '@/services/cloud';
import type { User } from '@supabase/supabase-js';
import { Avatar } from './Avatar';
import { Modal } from './Modal';
import { fmt } from '../format';

const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
/** Đăng xuất: hộp xác nhận (khách bị cảnh báo mất tiến độ + nút Liên kết). Save được lưu/đồng bộ lần cuối và KHÔNG bị xóa. */
function LogoutRow({ guest, onLink }: { guest: boolean; onLink: () => void }) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const doLogout = async () => {
    setBusy(true);
    try { await signOutKeepSave(); } catch { /* vẫn đăng xuất cục bộ */ }
    useUiStore.getState().endSession();
  };
  return (
    <>
      <div className="item">
        <div className="grow muted">Tài khoản</div>
        <button className="btn sm danger" onClick={() => setAsk(true)}>Đăng xuất</button>
      </div>
      {ask && (
        <div className="overlay" style={{ zIndex: 60 }} onClick={(e) => { e.stopPropagation(); setAsk(false); }}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Đăng xuất?</h3>
            {guest && <p style={{ color: '#ffb0a6' }}>Tài khoản khách không thể khôi phục sau khi đăng xuất — hãy liên kết email/Google trước.</p>}
            <p className="muted">Tiến độ sẽ được lưu lại trước khi thoát.</p>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {guest && <button className="btn primary grow" disabled={busy} onClick={() => { setAsk(false); onLink(); }}>Liên kết</button>}
              <button className="btn danger grow" disabled={busy} onClick={() => void doLogout()}>{busy ? '...' : 'Đăng xuất'}</button>
              <button className="btn grow" disabled={busy} onClick={() => setAsk(false)}>Hủy</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Tài khoản đám mây: hiện email, cho khách liên kết email/Google; luôn có nút Đăng xuất. */
function AccountRow() {
  const [user, setUser] = useState<User | null>(null);
  const [form, setForm] = useState(false);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { void currentUser().then(setUser); }, []);
  if (!cloudEnabled || !user) return <LogoutRow guest={false} onLink={() => {}} />;
  const guest = isGuest(user);
  const run = async (fn: () => Promise<void>, ok?: string) => { try { await fn(); setMsg(ok ?? ''); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div className="card" style={{ marginTop: 10 }}>
      <div className="grow"><span className="muted">Tài khoản</span><br /><b>{guest ? '👤 Khách (chưa liên kết)' : user.email ?? 'Google'}</b></div>
      <LogoutRow guest={guest} onLink={() => setForm(true)} />
      {guest && !form && (
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <button className="btn sm grow" onClick={() => setForm(true)}>Liên kết email</button>
          <button className="btn sm grow" onClick={() => void run(linkGoogle)}>Liên kết Google</button>
        </div>
      )}
      {guest && form && (
        <form style={{ display: 'grid', gap: 6, marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); void run(() => linkEmail(email, pw), 'Đã gửi email xác nhận – bấm link trong email để hoàn tất liên kết.'); }}>
          <input className="input" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input" type="password" required minLength={6} placeholder="Mật khẩu (≥ 6 ký tự)" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="btn sm primary" type="submit">Liên kết</button>
        </form>
      )}
      {msg && <div className="muted" style={{ marginTop: 6 }}>{msg}</div>}
    </div>
  );
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** Bảng hồ sơ nhanh (bấm avatar): thông tin tài khoản + đồng hồ giờ VN + đếm ngược làm mới ngày. */
export function ProfileModal({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s);
  const muted = useSyncExternalStore(subscribeMuted, isMuted);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const z = zonedParts(now), left = secToNextDay(now);
  const start = zonedParts(g.profile.createdAt);
  const rows: [string, string][] = [
    ['ID', g.profile.playerId.slice(0, 8).toUpperCase()],
    ['Ngày sinh tồn', `Ngày ${g.day} (kỷ lục ${g.bestDay})`],
    ['Bắt đầu chơi', `${p2(start.d)}/${p2(start.mo)}/${start.y}`],
    ['Khung avatar', getCosmetic(g.cosmetics.equipped.frame)?.name ?? '—'],
    ['Liên minh', myAllianceName(g.territory)],
    ['Quái đã hạ', fmt(g.stats.kills)],
  ];
  return (
    <Modal onClose={onClose}>
      <div className="who" style={{ marginBottom: 10 }}>
        <Avatar frameId={g.cosmetics.equipped.frame} characterId={g.cosmetics.equipped.character} size={64} />
        <div className="grow"><b style={{ fontSize: 18 }}>{g.profile.name}</b></div>
      </div>
      <div className="card" style={{ textAlign: 'center', marginBottom: 10 }}>
        <div style={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{p2(z.h)}:{p2(z.mi)}:{p2(z.s)}</div>
        <div className="muted">{DOW[z.dow]}, {p2(z.d)}/{p2(z.mo)}/{z.y} · {GAME_TIMEZONE === 'Asia/Ho_Chi_Minh' ? 'Giờ Việt Nam' : GAME_TIMEZONE}</div>
        <div style={{ marginTop: 6 }}>⏳ Làm mới ngày sau <b style={{ fontVariantNumeric: 'tabular-nums' }}>{p2(Math.floor(left / 3600))}:{p2(Math.floor(left / 60) % 60)}:{p2(left % 60)}</b></div>
      </div>
      {rows.map(([k, v]) => (
        <div className="item" key={k}><div className="grow muted">{k}</div><b>{v}</b></div>
      ))}
      <div className="item">
        <div className="grow muted">Âm thanh</div>
        <button className="btn sm" onClick={() => setMuted(!muted)}>{muted ? '🔇 Tắt' : '🔊 Bật'}</button>
      </div>
      <div className="item">
        <div className="grow muted">Đoạn mở đầu</div>
        <button className="btn sm" onClick={() => { useUiStore.getState().setIntroOpen(true); onClose(); }}>▶ Xem lại</button>
      </div>
      <div className="item">
        <div className="grow muted">Cốt truyện</div>
        <button className="btn sm" onClick={() => { useUiStore.getState().setStoryOpen(true); onClose(); }}>📖 Xem lại cốt truyện</button>
      </div>
      <div className="item">
        <div className="grow muted">Hướng dẫn</div>
        <button className="btn sm" onClick={() => { onClose(); useUiStore.getState().setTutorialOpen(true); }}>🧭 Xem lại hướng dẫn</button>
      </div>
      <AccountRow />
      <div className="row" style={{ marginTop: 10, gap: 8 }}>
        <button className="btn grow" onClick={() => { useUiStore.getState().setTab('profile'); onClose(); }}>Trang phục & đổi tên</button>
        <button className="btn primary" onClick={onClose}>Đóng</button>
      </div>
    </Modal>
  );
}

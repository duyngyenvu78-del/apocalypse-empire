import { useEffect, useState, useSyncExternalStore } from 'react';
import { isMuted, setMuted, subscribeMuted } from '@/audio/audio';
import { GAME_TIMEZONE, secToNextDay, zonedParts } from '@/systems/clock';
import { myAllianceName } from '@/systems/territory';
import { getCosmetic } from '@/data/cosmetics';
import { useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { Avatar } from './Avatar';
import { Modal } from './Modal';
import { fmt } from '../format';

const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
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
      <div className="row" style={{ marginTop: 10, gap: 8 }}>
        <button className="btn grow" onClick={() => { useUiStore.getState().setTab('profile'); onClose(); }}>Trang phục & đổi tên</button>
        <button className="btn primary" onClick={onClose}>Đóng</button>
      </div>
    </Modal>
  );
}

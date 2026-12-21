import { IDLE } from '@/core/balance';
import { RESOURCES } from '@/data/resources';
import type { ResourceId } from '@/core/types';
import { useActions, useGame } from '@/store/gameStore';
import { idleDoubleLeft, idlePending, idlePoiOf } from '@/systems/idle';
import { fmtDur } from '../format';
import { Modal } from './Modal';

/**
 * Popup "Chào mừng trở lại!": hiện khi save có phần thưởng chờ nhận (idle.welcome). Không đóng được bằng cách bấm ra ngoài:
 * phần thưởng chỉ biến mất khi bấm Nhận (tải lại trang vẫn còn).
 */
export function IdlePopup() {
  const g = useGame((s) => s);
  const act = useActions();
  const pending = idlePending(g), poi = g.idle && idlePoiOf(g.idle.poiId), welcome = g.idle?.welcome;
  if (!welcome || !g.idle || !pending || !poi) return null;
  const left = idleDoubleLeft(g);
  const items: { key: string; icon: string; label: string; n: number }[] = [
    ...(pending.gold ? [{ key: 'gold', icon: '🪙', label: 'Vàng', n: pending.gold }] : []),
    ...Object.entries(pending.res).map(([id, n]) => ({ key: id, icon: RESOURCES[id as ResourceId].icon, label: RESOURCES[id as ResourceId].name, n: n ?? 0 })),
    ...(pending.xp ? [{ key: 'xp', icon: '⭐', label: 'Kinh nghiệm', n: pending.xp }] : []),
  ];
  return (
    <Modal title="🏕️ Chào mừng trở lại!">
      <p className="muted small">Bạn đã vắng mặt <b>{fmtDur(welcome.awayMs)}</b>. Đội của bạn treo ở <b>{poi.name}</b> và mang về:</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 8, marginTop: 8 }}>
        {items.map((it) => (
          <div key={it.key} className="chip" title={it.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 8 }}>
            <span style={{ fontSize: 24 }}>{it.icon}</span><b>x{it.n}</b>
          </div>
        ))}
      </div>
      <div className="col" style={{ gap: 8, marginTop: 12 }}>
        <button className="btn primary block" onClick={() => void act.claimIdle(false)}>🎁 Nhận thưởng</button>
        <button className="btn ad block" disabled={left <= 0} onClick={() => void act.claimIdle(true)}>
          📺 Xem quảng cáo nhân đôi ×{IDLE.doubleMult} · còn {left}/{IDLE.doubleAdsPerDay} lượt hôm nay
        </button>
      </div>
    </Modal>
  );
}

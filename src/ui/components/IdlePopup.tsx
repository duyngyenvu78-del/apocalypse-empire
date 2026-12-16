import { IDLE } from '@/core/balance';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { idleDoubleLeft, idlePending, idlePoiOf } from '@/systems/idle';
import { fmtDur } from '../format';
import { IdleRewardChips } from './IdleReward';
import { Modal } from './Modal';

/** Popup "Thu hoạch khi vắng mặt": hiện khi quay lại sau khi treo. Bấm ra ngoài = để dành (không mất). */
export function IdlePopup() {
  const open = useUiStore((s) => s.idlePopup);
  const close = useUiStore((s) => s.setIdlePopup);
  const g = useGame((s) => s);
  const act = useActions();
  const pending = idlePending(g), poi = g.idle && idlePoiOf(g.idle.poiId);
  if (!open || !g.idle || !pending || !poi) return null;
  const left = idleDoubleLeft(g);
  return (
    <Modal title="🏕️ Mừng bạn trở lại trại!" onClose={() => close(false)}>
      <p className="muted small">Trong lúc vắng mặt, đội của bạn đã treo ở <b>{poi.name}</b> {fmtDur(g.idle.banked)}. Căn cứ không bị tấn công khi bạn vắng mặt.</p>
      <IdleRewardChips r={pending} />
      <div className="col" style={{ gap: 8, marginTop: 12 }}>
        <button className="btn primary block" onClick={() => void act.claimIdle(false)}>🎁 Nhận</button>
        <button className="btn ad block" disabled={left <= 0} onClick={() => void act.claimIdle(true)}>
          📺 Xem quảng cáo nhân đôi ×{IDLE.doubleMult} · còn {left}/{IDLE.doubleAdsPerDay} lượt hôm nay
        </button>
        <button className="btn ghost block" onClick={() => close(false)}>Để sau</button>
      </div>
    </Modal>
  );
}
